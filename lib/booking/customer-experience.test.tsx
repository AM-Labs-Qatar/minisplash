import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {ADDONS} from '../domain/catalog';
import {addonField,addonMenu,freshState,dataView,validDetails,bookingDetails,today,bookingQuote} from '../domain/booking';
import {englishDigits,POLICY_VERSION} from '../domain/customer-policy';
import {createMemoryStore} from '../infrastructure/store/memory-store';
import {checkoutBooking} from './checkout';
import {patchPackage} from '../staff/desk';
import {AddonsStep,BookingWizard,CheckoutStep,DetailsStep,addAddon,productSrc} from '../../components/booking/wizard';
import {HomeView} from '../../components/site/home';
import {landingModel, packageCover} from '../marketing/landing';
import {publicState} from '../infrastructure/store/types';
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
const date=()=>{const now=new Date(today()+'T12:00:00Z');now.setUTCDate(now.getUTCDate()+60);return now.toISOString().slice(0,10)};
const details=()=>({name:['Test'],email:['customer@example.test'],tel:['٥٠٠٠٠٠٠٠'],location:['٨٧'],house:['٨'],zone:['٥٤'],area:['Al Sadd'],pin:['25.29,51.53'],termsAccepted:['yes'],policyVersion:[POLICY_VERSION]});
describe('restored customer experience',()=>{
 it('normalizes both Arabic numeral keyboards and stores the complete address for staff',()=>{
  expect(englishDigits('٨٧ ۵۴')).toBe('87 54');
  const view=dataView(details());expect(validDetails(view)).toBe('');
  expect(bookingDetails(view,{area:'Al Sadd',zone:'inside',fee:100})).toMatchObject({tel:'+974 '+String(50_000_000),location:'Building 8, Zone 54, Street 87',address:{building:'8',zone:'54',street:'87'},policyAcceptance:{version:POLICY_VERSION,name:'Test'}});
 });
 it('rejects foreign, short and overlong numbers on the server',()=>{
  for(const tel of ['+97155551234','5555123','555512345','15551234']) expect(validDetails(dataView({...details(),tel:[tel]}))).toContain('8-digit Qatar');
 });
 it('applies saved package recommendations, shows only staff picks and removes blocked stock',()=>{
  const state=freshState(),pkg=state.packages[0]!;
  state.packages=patchPackage(state.packages,{id:pkg.id,name:pkg.name,description:pkg.description,price:pkg.price,insurance:pkg.insurance,hidden:false,fixed:pkg.fixed,groups:{},recommendedAddons:['Face Painting','Water Filter','Space Sprinkler','Water Guns (5)']});
  const updated=state.packages[0]!;
  expect(addonMenu(updated,state,{},date()).featured.map(item=>item.name)).toEqual(updated.recommendedAddons);
  state.daily[date()]={items:['space-sprinkler'],packages:[]};
  expect(addonMenu(updated,state,{},date()).featured).toHaveLength(3);
  expect(addonMenu(updated,state,{},date()).featured.map(item=>item.name)).not.toContain('Space Sprinkler');
 });
 it('keeps selected recommendations removable without checkbox controls',()=>{
  const state=freshState(),pkg=state.packages[0]!;
  const before=addonMenu(pkg,state,{},date());
  const picked=before.featured[0]!;
  const render=(draft:Record<string,string[]>)=>renderToStaticMarkup(<AddonsStep pkg={pkg} state={state} date={date()} draft={draft} onDraft={()=>{}}/>);
  const html=render({[addonField(picked.name)]:['1']});
  const recommendations=html.split('Added to your party')[0]!;
  expect((recommendations.match(/Add to party/g)||[])).toHaveLength(4);
  expect(recommendations).not.toContain(`>${picked.label||picked.name}</b>`);
  expect(html).toContain(`Remove ${picked.label||picked.name}`);
  expect(html).not.toContain('type="checkbox"');
 });
 it('has an image asset for every recommended add-on',()=>{
  const state=freshState();for(const pkg of state.packages)for(const item of addonMenu(pkg,state,{},date()).featured){const src=productSrc(item.name);expect(src).not.toBeNull();expect(existsSync(join(process.cwd(),'public',src!))).toBe(true);}
 });
 it('keeps Music Pool on the garden-pool photo after the summer rename',()=>{
  expect(productSrc('Music Pool')).toBe('/assets/garden-pool.png');
  expect(existsSync(join(process.cwd(),'public/assets/garden-pool.png'))).toBe(true);
 });
 it('preserves package switching and shows benefits as a checklist',()=>{
  const state=freshState();const html=renderToStaticMarkup(<BookingWizard pkg={state.packages[0]!} state={state} initialDate={date()}/>);
  expect(html).toContain('Choose a package');for(const pkg of state.packages)expect(html).toContain(pkg.name);
  expect(html).toContain('Floor mat');expect(html).toContain('<ul>');expect(html).not.toContain('panel summary');
  expect(html).toContain('Included with your package');
  expect(html).toContain('In this package');
  expect(html).not.toContain('Qatar time');
 });
 it('keeps refundable insurance out of the dock total until checkout',()=>{
  const state=freshState();
  const pkg=state.packages.find(item=>item.id==='lets')??state.packages[1]!;
  const html=renderToStaticMarkup(<BookingWizard pkg={pkg} state={state} initialDate={date()}/>);
  expect(html).toMatch(/booking-running-total[\s\S]*1,400 QAR/);
  expect(html).not.toMatch(/booking-running-total[\s\S]*1,650 QAR/);
  expect(html).not.toContain('insurance at checkout');
  expect(html).not.toContain('Before delivery');
 });
 it('offers Face Painting from 2 hours and steps the hours after it is added',()=>{
  const state=freshState(),pkg=state.packages[0]!;
  const offer=renderToStaticMarkup(<AddonsStep pkg={pkg} state={state} date={date()} draft={{}} onDraft={()=>{}}/>);
  expect(offer).toContain('from 2 hours');
  expect(offer).not.toContain('+50 QAR per extra hour');
  expect(offer).not.toContain('Skip face painting');
  const added=renderToStaticMarkup(<AddonsStep pkg={pkg} state={state} date={date()} draft={{'addon-face-painting':['3']}} onDraft={()=>{}}/>);
  expect(added).toContain('4 hours');
  expect(added).toContain('400 QAR');
  expect(added).toContain('Fewer hours');
  expect(added).toContain('More hours');
  expect(added).not.toContain('Skip face painting');
  expect(added).not.toContain('from 2 hours');
  const floor=renderToStaticMarkup(<AddonsStep pkg={pkg} state={state} date={date()} draft={{'addon-face-painting':['1']}} onDraft={()=>{}}/>);
  expect(floor).toContain('2 hours');
  expect(floor).toContain('300 QAR');
  expect(floor).toMatch(/<button(?=[^>]*disabled)(?=[^>]*aria-label="Fewer hours")[^>]*>/);
  const cap=renderToStaticMarkup(<AddonsStep pkg={pkg} state={state} date={date()} draft={{'addon-face-painting':['8']}} onDraft={()=>{}}/>);
  expect(cap).toContain('9 hours');
  expect(cap).toContain('650 QAR');
  expect(cap).toMatch(/<button(?=[^>]*disabled)(?=[^>]*aria-label="More hours")[^>]*>/);
  const face=ADDONS.find(item=>item.name==='Face Painting');
  if(!face) throw new Error('missing Face Painting');
  expect(addAddon({'addon-face-painting':['3'],termsAccepted:['yes']},face)).toMatchObject({'addon-face-painting':['3'],termsAccepted:[]});
  expect(addAddon({},face)['addon-face-painting']).toEqual(['1']);
 });
 it('steps Water Guns quantity with plus and minus instead of a number input',()=>{
  const state=freshState(),pkg=state.packages[0]!;
  const html=renderToStaticMarkup(<AddonsStep pkg={pkg} state={state} date={date()} draft={{[addonField('Water Guns (5)')]:['2']}} onDraft={()=>{}}/>);
  expect(html).toContain('aria-label="Fewer"');
  expect(html).toContain('aria-label="More"');
  expect(html).toContain('40 QAR');
  expect(html).toContain('set of 5');
  expect(html).not.toContain('type="number"');
  expect(html).not.toContain('>Quantity<');
 });
 it('shows package art at checkout and removes an optional add-on without the demo notice',()=>{
  const state=freshState(),pkg=state.packages[0]!;
  const draft={[addonField('Water Filter')]:['1']};
  const quoted=bookingQuote(pkg,state,draft,date());
  const html=renderToStaticMarkup(<CheckoutStep pkg={pkg} state={state} date={date()} draft={{...draft,name:['Test Customer'],tel:[String(50_000_000)],house:['8'],zone:['54'],location:['87'],area:['Al Sadd']}} lines={quoted.lines} total={quoted.total} onDraft={()=>{}}/>);
  const summary=html.slice(html.indexOf('class="review-package"'), html.indexOf('class="review-date"'));
  expect(summary).toContain(packageCover(pkg.art));
  expect(summary).toContain(pkg.name);
  expect(summary).toContain(pkg.id==='custom'?'Custom package':`Package ${Number(pkg.no)}`);
  expect(html).toContain('Delivery date');
  expect(html).toContain('Customer and delivery details');
  expect(html).toContain('review-customer');
  expect(html).toContain('Test Customer');
  expect(html).toContain('+974 '+String(50_000_000));
  expect(html).not.toContain('class="review-contact"');
  expect(html).toContain('Remove Water Filter');
  expect(html).toContain('Add to booking');
  expect(html).not.toContain('Demo checkout · No charge');
 });
 it('includes the date-first entry and the policy and contact footer',()=>{
  const html=renderToStaticMarkup(<HomeView model={landingModel(publicState(freshState()))} locale="en"/>);
  expect(html).toContain('href="/book"');expect(html).toContain('href="/policy"');expect(html).toContain('https://wa.me/97470070313');expect(html).toContain('minisplash.qa');expect(html).toContain('booking-guide');
  expect(html).toContain('Pick a package');
  expect(html).not.toContain('Pick a package and extras');
  expect(html).not.toContain('Closed dates');
  expect(html).toMatch(/href="https:\/\/wa\.me\/97470070313"[^>]*>\s*<svg/);
  expect(html).toMatch(/href="https:\/\/www\.instagram\.com\/minisplash\.qa\/"[^>]*>\s*<svg/);
 });
 it('splits party details into customer and delivery sections with an in-field dial code',()=>{
  const state=freshState();
  const html=renderToStaticMarkup(<DetailsStep draft={{}} settings={state.custom} onDraft={()=>{}}/>);
  expect(html).toContain('Customer details');
  expect(html).toContain('Delivery details');
  expect(html).toContain('phone-field');
  expect(html).toContain('dial-code');
  expect(html).toContain('+974');
  expect(html).toContain('aria-label="Delivery area"');
  expect(html).toContain('Search or choose an area');
  expect(html).toContain('Search areas');
  expect(html).toContain('class="themed-options is-searchable"');
  expect(html).toContain('inputMode="search"');
  expect(html).not.toContain('type="search"');
  expect(html).toContain('Delivery is 100 QAR. Outside Doha is 150 QAR.');
  expect(html).toContain('Outside Doha');
  expect(html).not.toContain('Other area outside Doha');
  expect(html).not.toContain('(150 QAR');
  expect(html).not.toContain('Choose an option');
  expect(html).toContain('<optgroup label="Doha · 100 QAR delivery">');
  expect(html).toContain('<optgroup label="Outside Doha · 150 QAR delivery">');
  expect(html).toContain('<small>Doha · 100 QAR delivery</small>');
  expect(html).toContain('<small>Outside Doha · 150 QAR delivery</small>');
 });
 it('shows inline red field errors for invalid party details',()=>{
  const state=freshState();
  const html=renderToStaticMarkup(<DetailsStep draft={{}} settings={state.custom} errors={{name:'Enter your full name.',tel:'Enter a valid 8-digit Qatar mobile number.',email:'Enter a valid email address.'}} onDraft={()=>{}}/>);
  expect(html).toContain('field-error');
  expect(html).toContain('Enter your full name.');
  expect(html).toContain('Enter a valid 8-digit Qatar mobile number.');
  expect(html).toContain('Enter a valid email address.');
  expect(html).toContain('Email (optional)');
  expect(html).not.toContain('Party start time');
  expect(validDetails(dataView({ ...details(), email: [] }))).toBe('');
  expect(html).toContain('is-invalid');
  expect(html).toContain('aria-invalid="true"');
 });
 it('rejects booking without acceptance and persists acceptance on a successful demo booking',async()=>{
  const store=createMemoryStore();try{
   const request={id:'MS-A123456789',packageId:'mini',date:date(),total:1250,draft:details()};
   const invalid=await checkoutBooking(store,{...request,draft:{...request.draft,termsAccepted:['']}});expect(invalid.ok).toBe(false);expect((await store.load()).state.bookings).toHaveLength(0);
   expect((await checkoutBooking(store,request)).ok).toBe(true);expect((await store.load()).state.bookings[0]?.policyAcceptance?.version).toBe(POLICY_VERSION);
  }finally{store.close();}
 });
});

it('shows a package offer and applies it to the stored quote without changing delivery', () => {
  const state = freshState();
  const original = state.packages[0]!;
  state.packages = patchPackage(state.packages, {
    ...original, hidden: false, groups: {}, offerPrice: 700,
  });
  const pkg = state.packages[0]!;
  const quote = bookingQuote(pkg, state, details(), date());
  expect(quote.lines).toContainEqual({name:'Package discount', amount:-200});
  expect(quote.total).toBe(1050);
  const html = renderToStaticMarkup(<HomeView model={landingModel(publicState(state))} locale="en" />);
  expect(html).toMatch(/<del[^>]*>900 QAR<\/del>700 QAR/);
  const cleared = patchPackage(state.packages, {...original, hidden:false, groups:{}, offerPrice:null});
  expect(cleared[0]?.offerPrice).toBeUndefined();
});
