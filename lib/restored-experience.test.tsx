import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {addonField,addonMenu,freshState,dataView,validDetails,bookingDetails,today} from './domain';
import {englishDigits,POLICY_VERSION} from './customer-policy';
import {createMemoryStore} from './store/memory-store';
import {checkoutBooking} from './booking/checkout';
import {patchPackage} from './staff/desk';
import {AddonsStep,BookingWizard,productSrc} from '../app/book/[packageId]/wizard';
import {HomeView} from '../app/home';
import {landingModel} from './landing';
import {publicState} from './store/types';
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
const date=()=>{const now=new Date(today()+'T12:00:00Z');now.setUTCDate(now.getUTCDate()+60);return now.toISOString().slice(0,10)};
const details=()=>({name:['Test'],email:['test@example.com'],tel:['٥٥٥٥١٢٣٤'],location:['٨٧'],house:['٨'],zone:['٥٤'],area:['Al Sadd'],pin:['25.2854,51.5310'],termsAccepted:['yes'],policyVersion:[POLICY_VERSION]});
describe('restored customer experience',()=>{
 it('normalizes both Arabic numeral keyboards and stores the complete address for staff',()=>{
  expect(englishDigits('٨٧ ۵۴')).toBe('87 54');
  const view=dataView(details());expect(validDetails(view)).toBe('');
  expect(bookingDetails(view,{area:'Al Sadd',zone:'inside',fee:100})).toMatchObject({tel:'+974 55551234',location:'Building 8 · Zone 54 · Street 87',address:{building:'8',zone:'54',street:'87'},policyAcceptance:{version:POLICY_VERSION,name:'Test'}});
 });
 it('rejects foreign, short and overlong numbers on the server',()=>{
  for(const tel of ['+97155551234','5555123','555512345','15551234']) expect(validDetails(dataView({...details(),tel:[tel]}))).toContain('8-digit Qatar');
 });
 it('applies saved package recommendations, shows four, and removes blocked stock',()=>{
  const state=freshState(),pkg=state.packages[0]!;
  state.packages=patchPackage(state.packages,{id:pkg.id,name:pkg.name,description:pkg.description,price:pkg.price,insurance:pkg.insurance,hidden:false,fixed:pkg.fixed,groups:{},recommendedAddons:['Face Painting','Water Filter','Space Sprinkler','Water Guns (5)']});
  const updated=state.packages[0]!;
  expect(addonMenu(updated,state,{},date()).featured.map(item=>item.name)).toEqual(updated.recommendedAddons);
  state.daily[date()]={items:['space-sprinkler'],packages:[]};
  expect(addonMenu(updated,state,{},date()).featured).toHaveLength(4);
  expect(addonMenu(updated,state,{},date()).featured.map(item=>item.name)).not.toContain('Space Sprinkler');
 });
 it('replaces added recommendations and keeps them removable without checkbox controls',()=>{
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
 it('preserves package switching and shows benefits as a checklist',()=>{
  const state=freshState();const html=renderToStaticMarkup(<BookingWizard pkg={state.packages[0]!} state={state} initialDate={date()}/>);
  expect(html).toContain('Choose a package');for(const pkg of state.packages)expect(html).toContain(pkg.name);
  expect(html).toContain('Floor mat');expect(html).toContain('<ul>');expect(html).not.toContain('panel summary');
 });
 it('includes the date-first entry and the policy and contact footer',()=>{
  const html=renderToStaticMarkup(<HomeView model={landingModel(publicState(freshState()))}/>);
  expect(html).toContain('href="/book"');expect(html).toContain('href="/policy"');expect(html).toContain('https://wa.me/97470070313');expect(html).toContain('minisplash.qa');expect(html).toContain('booking-guide');
 });
 it('rejects booking without acceptance and persists acceptance on a successful demo booking',async()=>{
  const store=createMemoryStore();try{
   const request={id:'MS-A123456789',packageId:'mini',date:date(),total:1250,draft:details()};
   const invalid=await checkoutBooking(store,{...request,draft:{...request.draft,termsAccepted:['']}});expect(invalid.ok).toBe(false);expect((await store.load()).state.bookings).toHaveLength(0);
   expect((await checkoutBooking(store,request)).ok).toBe(true);expect((await store.load()).state.bookings[0]?.policyAcceptance?.version).toBe(POLICY_VERSION);
  }finally{store.close();}
 });
});
