const WIZARD_STEPS = ['Date','Items','Add-ons','Details','Checkout'];
const WIZARD_GROUPS = [
  {id:'basics',name:'Party inflatables',min:2,max:Infinity},
  {id:'features',name:'Feature inflatables',min:1,max:Infinity}
];
const STEP_FIELDS = [
  [], ['opt-basics','opt-features','opt-pool','opt-ride','opt-machine','opt-inflatables'],
  ['games','opt-games','opt-seating','chairs'], ['area','name','tel','email','location','notes']
];
const seatingItem = name => /^\d+ kids$/i.test(name);
function itemKey(name){
  if(seatingItem(name)||name==='Table & 6 Chairs') return 'seating-set';
  if(name==='Chair Only') return 'chair-only';
  return name.toLowerCase().replace(/\s*\(1 bottle\)/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
function inventory(state){
  const names = new Map();
  const add = name => names.set(itemKey(name),seatingItem(name)||name==='Table & 6 Chairs'?'Tables & Chairs Sets':name.replace(/ \(1 bottle\)$/,''));
  for(const pkg of state.packages){
    pkg.fixed.forEach(add);
    pkg.groups.forEach(group=>group.options.forEach(add));
  }
  for(const option of [...state.custom.basics,...state.custom.features,...ADDONS]) add(option.name);
  return [...names].map(([id,name])=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name));
}
function dailyStock(state,date,except){
  const day=state.daily?.[date]||{};
  const bookings=state.bookings.filter(b=>b.date===date&&b.status!=='Cancelled'&&b.id!==except);
  return {
    closed:state.blocks.some(block=>block.date===date),
    packages:new Set(day.packages||[]),
    items:new Set(day.items||[]),
    reserved:new Set(bookings.flatMap(b=>b.items||[])),
    legacyHold:bookings.some(b=>!Array.isArray(b.items)),
    bookings
  };
}
function openItem(stock,name){
  const id=itemKey(name);
  return !stock.items.has(id)&&!stock.reserved.has(id);
}
function packageAvailable(pkg,settings,stock){
  if(pkg.hidden||stock.closed||stock.legacyHold||stock.packages.has(pkg.id)) return false;
  if(pkg.fixed.some(name=>!openItem(stock,name))) return false;
  const groups=pkg.id==='custom'?WIZARD_GROUPS.map(group=>({...group,options:settings[group.id].map(item=>item.name)})):pkg.groups;
  return groups.every(group=>new Set(group.options.filter(name=>openItem(stock,name)).map(itemKey)).size>=group.min);
}
function availability(state,date){
  if(!date||date<today()) return 'Past date';
  const stock=dailyStock(state,date);
  if(stock.closed) return 'Closed';
  return state.packages.some(pkg=>packageAvailable(pkg,state.custom,stock))?'Available':'Unavailable';
}
const dataView = data => ({
  get:name=>data[name]?.[0]??null,
  getAll:name=>data[name]??[],
  has:name=>Object.hasOwn(data,name)
});
const optionValue = name => 'addon-'+itemKey(name);
function bookingItems(pkg,data){
  const names=[...pkg.fixed];
  for(const key of pkg.groups.map(group=>group.id)) names.push(...data.getAll('opt-'+key).filter(Boolean));
  if(pkg.id==='custom'){
    for(const key of ['basics','features']) names.push(...data.getAll('opt-'+key).filter(Boolean));
    if(data.has('games')) names.push(...data.getAll('opt-games').filter(Boolean));
  }
  return names;
}
function availableAddons(pkg,data,stock,settings){
  const included=new Set(bookingItems(pkg,data).map(itemKey));
  return ADDONS.filter(item=>(pkg.id!=='custom'||!seatingItem(item.name)&&item.name!=='Chair Only')&&!included.has(itemKey(item.name))&&openItem(stock,item.name))
    .map(item=>item.name==='Chair Only'?{...item,price:settings.chair}:item);
}
function bookingQuote(pkg,state,draft,date){
  const data=dataView(draft);
  const stock=dailyStock(state,date);
  const result=quote(pkg,state.custom,data);
  const names=bookingItems(pkg,data);
  const errors=[...result.errors];
  if(!packageAvailable(pkg,state.custom,stock)) errors.push('This package is unavailable for your date.');
  if(names.some(name=>!openItem(stock,name))) errors.push('Some of your items are no longer available for this date.');
  const options=availableAddons(pkg,data,stock,state.custom);
  const seating=ADDONS.filter(item=>seatingItem(item.name));
  const seatingChoice=data.get('addon-seating-set');
  const selected=[...ADDONS.filter(item=>!seatingItem(item.name)&&Number(data.get(optionValue(item.name)))>0),
    ...seating.filter(item=>item.name===seatingChoice)];
  if(seatingChoice&&!seating.some(item=>item.name===seatingChoice)) errors.push('Choose a listed seating set.');
  for(const item of selected){
    const available=options.find(option=>option.name===item.name);
    if(!available){errors.push(item.name+' is no longer available as an add-on.');continue;}
    const quantity=seatingItem(item.name)?1:Number(data.get(optionValue(item.name)));
    if(!Number.isInteger(quantity)||quantity<1||quantity>(item.max||1)){
      errors.push('Review the quantity for '+item.name+'.');continue;
    }
    const face=item.name==='Face Painting';
    const label=(available.label||item.name)+(face?' · '+(quantity+1)+' hours':quantity>1?' × '+quantity:'');
    const amount=face?available.price+(quantity-1)*50:available.price*quantity;
    result.lines.push({name:label,amount});
    result.chosen.push('Add-on · '+label);
    names.push(item.name);
  }
  if(pkg.id==='custom'){
    const customExtras=[...data.getAll('opt-seating').filter(Boolean)];
    if(Number(data.get('chairs')||0)>0) customExtras.push('Chair Only');
    if(customExtras.some(name=>!openItem(stock,name))) errors.push('Your selected seating is unavailable for this date.');
    names.push(...customExtras);
  }
  return {...result,errors:[...new Set(errors)],items:[...new Set(names.map(itemKey))],total:result.lines.reduce((sum,line)=>sum+line.amount,0)};
}
function canRestore(state,booking){
  const stock=dailyStock(state,booking.date,booking.id);
  if(stock.closed||stock.legacyHold||stock.packages.has(booking.packageId)) return false;
  return booking.items?booking.items.every(id=>!stock.items.has(id)&&!stock.reserved.has(id)):!stock.bookings.length;
}

let wizardStep=0;
let gateway=false;
let paymentTotal=0;
let wizardMessage='';
let staffMonth;
let adminDate='';
let adminSearch='';
function resetWizard(preferred){
  draft={};currentPackage=preferred;selectedDate=null;visibleMonth=null;
  wizardStep=0;gateway=false;wizardMessage='';
}
function clearSelections(){
  for(const key of Object.keys(draft)) if(key.startsWith('opt-')||key.startsWith('addon-')||['games','chairs'].includes(key)) delete draft[key];
}
function saveWizardFields(form){
  const data=new FormData(form);
  const fields=STEP_FIELDS[wizardStep]||[];
  for(const key of Object.keys(draft)){
    if(fields.includes(key)||(wizardStep===2&&key.startsWith('addon-'))) delete draft[key];
  }
  for(const [key,value] of data) (draft[key]??=[]).push(value);
}
function itemStep(state,pkg,stock){
  if(!pkg) return '';
  if(!packageAvailable(pkg,state.custom,stock)) return '<p class="notice warn">This package is unavailable on this date. Choose another package above or go back to pick a new date.</p>';
  if(pkg.id==='custom') return WIZARD_GROUPS.map(group=>optionGroup({...group,options:state.custom[group.id]},stock)).join('');
  return `<p class="muted">Ages ${pkg.age}. Includes floor mat, artificial grass, fencing, small towels and a female supervisor.</p>
    <div class="line-items product-list">${pkg.fixed.map(item=>{const photo=productPhoto(item);return photo?`<figure>${photo}<figcaption>${clean(item)}</figcaption></figure>`:`<span class="pill">${clean(item)}</span>`;}).join('')}</div>
    ${pkg.groups.map(group=>optionGroup(group,stock)).join('')}`;
}
function featuredAddons(pkg,options){
  const favorites=FEATURED[pkg.id]||[];
  const priority=favorites.map(name=>options.find(item=>item.name===name)).filter(Boolean);
  return [...priority,...options.filter(item=>!favorites.includes(item.name)&&!seatingItem(item.name))].slice(0,3);
}
function addonCard(item){
  const field=optionValue(item.name);
  const value=Number(draft[field]?.[0]||0);
  const image=productPhoto(item.name);
  const label=clean(item.label||item.name);
  const price=currency(item.price);
  const unit=item.unit?`<small>${clean(item.unit)}</small>`:'';
  if(item.name==='Face Painting'){
    return `<label class="addon-card">${image}<b>${label}</b><span>${price}</span>${unit}
      <select name="${field}"><option value="0">Skip face painting</option>${Array.from({length:item.max},(_,i)=>`<option value="${i+1}" ${value===i+1?'selected':''}>${i+2} hours · ${currency(item.price+50*i)}</option>`).join('')}</select></label>`;
  }
  if(item.max) return `<label class="addon-card">${image}<b>${label}</b><span>${price}</span>${unit}
    <span class="addon-select">Quantity <input type="number" name="${field}" value="${value}" min="0" max="${item.max}" step="1"></span></label>`;
  return `<label class="addon-card">${image}<b>${label}</b><span>${price}</span>${unit}
    <span class="addon-select"><input type="checkbox" name="${field}" value="1" ${value?'checked':''}> Add to party</span></label>`;
}
function addonStep(state,pkg,stock){
  const options=availableAddons(pkg,dataView(draft),stock,state.custom);
  const picks=featuredAddons(pkg,options);
  const seating=options.filter(item=>seatingItem(item.name));
  const other=options.filter(item=>!picks.includes(item)&&!seatingItem(item.name));
  const games=Boolean(draft.games);
  const canGames=GAMES.filter(name=>openItem(stock,name)).length>=5;
  return `<p class="muted">Optional extras available on ${prettyDate(selectedDate)}.</p>
    ${picks.length?`<h3 class="wizard-subtitle">Recommended for ${clean(pkg.name)}</h3><div class="addon-grid">${picks.map(addonCard).join('')}</div>`:options.length?'':'<p class="notice">No additional items are available for this date.</p>'}
    ${pkg.id==='custom'?`<fieldset class="choices"><legend>Games bundle · ${currency(state.custom.games)}</legend><label class="choice"><input type="checkbox" name="games" ${games&&canGames?'checked':''} ${canGames?'':'disabled'}> ${canGames?'Add the games bundle':'Fewer than five games available on this date'}</label>
      <div id="games-choices" ${games&&canGames?'':'hidden'}>${optionGroup({id:'games',name:'Games',min:5,max:9,options:GAMES},stock)}</div></fieldset>
      ${optionGroup({id:'seating',name:'Tables and chairs',min:0,max:1,options:state.custom.seating},stock)}
      <label class="field addon-field">Extra chairs · ${currency(state.custom.chair)} each<input type="number" name="chairs" min="0" max="100" step="1" value="${clean(draft.chairs?.[0]||0)}" ${openItem(stock,'Chair Only')?'':'disabled'}></label>`:
      seating.length?`<label class="field addon-field">Tables &amp; chairs set<select name="addon-seating-set"><option value="">No extra seating set</option>${seating.map(item=>`<option value="${clean(item.name)}" ${draft['addon-seating-set']?.[0]===item.name?'selected':''}>${clean(item.name)} · ${currency(item.price)}</option>`).join('')}</select></label>`:''}
    ${other.length?`<details class="all-addons" ${other.some(item=>Number(draft[optionValue(item.name)]?.[0]))?'open':''}><summary>Browse all available add-ons (${other.length})</summary><div class="addon-grid">${other.map(addonCard).join('')}</div></details>`:''}`;
}
function detailStep(pkg,state){
  const detail=(label,name,type='text',required=true)=>`<label class="field">${label}<input name="${name}" type="${type}" maxlength="${name==='location'?180:100}" value="${clean(draft[name]?.[0]||'')}" ${required?'required':''} ${['name','tel','email'].includes(name)?'autocomplete="'+name+'"':''}></label>`;
  return `<p class="muted">Use sample contact and venue details in this demo.</p><div class="field-grid">
    ${detail('Full name','name')}${detail('Phone number','tel','tel')}${detail('Email (optional)','email','email',false)}${detail('Venue or neighbourhood','location')}
    ${pkg.id==='custom'?`<label class="field full">Delivery area<select name="area" required><option value="">Choose an area</option><option value="inside" ${draft.area?.[0]==='inside'?'selected':''}>Inside Doha · ${currency(state.custom.inside)}</option><option value="outside" ${draft.area?.[0]==='outside'?'selected':''}>Outside Doha · ${currency(state.custom.outside)}</option></select></label>`:''}
    <label class="field full">Party notes (optional)<textarea name="notes" maxlength="600">${clean(draft.notes?.[0]||'')}</textarea></label></div>`;
}
function quoteMarkup(result){
  return result.lines.map(line=>`<div class="summary-row"><span>${clean(line.name)}</span><b>${currency(line.amount)}</b></div>`).join('')+
    `<div class="summary-row total"><span>Estimated total</span><span>${currency(result.total)}</span></div>`;
}
function addonImage(item){
  return productPhoto(item.name)||`<svg viewBox="0 0 100 72" aria-label="Water filter illustration" role="img"><rect x="38" y="21" width="24" height="40" rx="9" fill="#b5e8ee" stroke="#075f73" stroke-width="3"/><rect x="34" y="15" width="32" height="9" rx="3" fill="#075f73"/><path d="M30 20H19v21m51-21h11v16" fill="none" stroke="#075f73" stroke-width="4" stroke-linecap="round"/><path d="M50 34q-12 15 0 18 12-3 0-18z" fill="#30acbf"/></svg>`;
}
function checkoutStep(state,pkg,stock){
  const data=dataView(draft);
  const suggested=featuredAddons(pkg,availableAddons(pkg,data,stock,state.custom).filter(item=>!Number(data.get(optionValue(item.name)))&&!seatingItem(item.name)));
  return `<p class="muted">Review your booking before opening the Sadad demo.</p><div class="review-details">
    <b>${clean(data.get('name'))}</b><span>${clean(data.get('tel'))}</span><span>${clean(data.get('location'))}</span></div>
    ${suggested.length?`<div class="last-extras"><h3>One last splash?</h3><p>These add-ons are still available for your date.</p><div class="quick-extras">${suggested.map(item=>`<button class="quick-addon" type="button" data-quick-addon="${clean(item.name)}">${addonImage(item)}<strong>${clean(item.name)}</strong><span>${currency(item.price)}${item.name==='Face Painting'?' · 2 hours':item.unit?' · '+clean(item.unit):''}</span><small>Add to booking ＋</small></button>`).join('')}</div></div>`:''}
    <p class="notice">Sadad demo checkout simulates a payment. Use the provided test method. No money moves.</p>`;
}
function paymentPage(state,pkg){
  const result=bookingQuote(pkg,state,draft,selectedDate);
  return frame(`<main id="main-content" tabindex="-1" class="booking wrap"><div class="gateway panel">
    <div class="gateway-top"><div><b class="gateway-wordmark">SADAD</b><span>PAYMENT PORTAL DEMO</span></div><span class="badge">TEST MODE</span></div>
    <h1>Pay Mini Splash</h1><p>${clean(pkg.name)} · ${prettyDate(selectedDate)}</p>
    <div class="gateway-amount"><span>Total in Qatari riyals</span><strong>${currency(result.total)}</strong></div>
    <div class="gateway-method"><span aria-hidden="true">▰</span><div><strong>Sample card</strong><br><small>Demo method · •••• 4242</small></div></div>
    <p class="muted">This is a Mini Splash simulation of the checkout. It does not connect to Sadad or accept card details.</p>
    <p id="booking-error" class="error" role="alert">${clean(wizardMessage)}</p>
    <button class="button dark wide" type="button" data-demo-payment="approve">Simulate payment · ${currency(result.total)}</button>
    <div class="gateway-actions"><button class="link-button" type="button" data-booking-back>Back to checkout</button><button class="link-button" type="button" data-demo-payment="decline">Simulate decline</button></div>
  </div></main>`);
}
function bookingPage(state,pkg){
  if(!visibleMonth){const d=today().split('-').map(Number);visibleMonth=[d[0],d[1]-1];}
  const stock=dailyStock(state,selectedDate);
  if(gateway&&pkg) return paymentPage(state,pkg);
  const labels=['When’s the party?','Choose your items','Add a little extra','Party details','Review and checkout'];
  let content='';
  if(wizardStep===0){
    content=`<p class="muted">Pick your date to see which packages and items are available.</p><div id="calendar" class="calendar">${calendar(state)}</div>`;
  } else if(wizardStep===1){
    content=`<div class="package-picker">${state.packages.filter(item=>!item.hidden).map(item=>{
      const open=packageAvailable(item,state.custom,stock);
      return `<button type="button" data-wizard-package="${item.id}" aria-pressed="${pkg?.id===item.id}" ${open?'':'disabled'}><small>${packageLabel(item.id)}</small><b>${clean(item.name)}</b><span>${open?(item.id==='custom'?'Build your own':currency(item.price)):'Unavailable on this date'}</span></button>`;
    }).join('')}</div>${itemStep(state,pkg,stock)}`;
  } else if(wizardStep===2) content=addonStep(state,pkg,stock);
  else if(wizardStep===3) content=detailStep(pkg,state);
  else content=checkoutStep(state,pkg,stock);
  const cta=['See available packages','Continue to add-ons','Continue to details','Review booking','Open Sadad demo'][wizardStep];
  return frame(`<main id="main-content" tabindex="-1" class="booking"><div class="wrap">
  <a class="crumb" href="#${theme}/packages">← All packages</a><div class="booking-title"><span class="package-label">Plan a party</span><h1 id="wizard-heading" tabindex="-1">${labels[wizardStep]}</h1>${selectedDate&&wizardStep>0?`<p>${prettyDate(selectedDate)} · Qatar time</p>`:''}</div>
  <ol class="wizard-progress" aria-label="Booking steps">${WIZARD_STEPS.map((step,i)=>`<li ${i===wizardStep?'aria-current="step"':''} class="${i<wizardStep?'complete':''}"><span>${i+1}</span>${step}</li>`).join('')}</ol>
  <form id="booking-form" class="booking-grid">
  <section class="panel wizard-panel">${content}<p id="booking-error" class="error" role="alert">${clean(wizardMessage)}</p>
  <div class="wizard-actions">${wizardStep?`<button class="button light" type="button" data-booking-back>← Back</button>`:''}<button class="button dark" type="submit" ${wizardStep===0&&!selectedDate?'disabled':''}>${cta} ↗</button></div></section>
  <aside class="panel summary" aria-label="Booking summary"><h2>Your splash plan</h2><p class="muted">${selectedDate?prettyDate(selectedDate):'Choose a date to start'}</p>
  ${pkg?`<div class="card-picture">${productPhoto(packageCovers[pkg.art])||cardArt(pkg.art)}</div><p><b>${clean(pkg.name)}</b></p>`:''}
  <div id="quote" aria-live="polite"></div><p class="muted">Preview · sample bookings only</p></aside></form></div></main>`);
}
function bookingSummary(){
  const form=document.querySelector('#booking-form');
  if(!form) return;
  const state=readState();
  const pkg=state.packages.find(p=>p.id===currentPackage);
  if(pkg&&wizardStep>0) document.querySelector('#quote').innerHTML=quoteMarkup(bookingQuote(pkg,state,draft,selectedDate));
  for(const group of form.querySelectorAll('fieldset[data-limit="2"]')){
    const fields=[...group.querySelectorAll('input')];
    const full=fields.filter(input=>input.checked).length>=2;
    fields.forEach(input=>input.disabled=input.dataset.unavailable==='yes'||full&&!input.checked);
  }
}
function bookingFailure(message){
  wizardMessage=message;
  const node=document.querySelector('#booking-error');
  if(!node) return;
  node.textContent=message;
  node.setAttribute('tabindex','-1');
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'nearest'});
}
function showWizardStep(step){
  wizardStep=step;wizardMessage='';render(false);
  document.querySelector('#wizard-heading')?.focus();
  window.scrollTo(0,0);
}
function bookingBack(){
  if(gateway){gateway=false;showWizardStep(4);return;}
  if(wizardStep>0) showWizardStep(wizardStep-1);
}
function validDetails(data){
  if(!data.get('name')?.trim()||!data.get('location')?.trim()) return 'Enter a name and a party location.';
  const tel=data.get('tel')||'';
  if(!/^\+?[\d ().-]+$/.test(tel)||tel.replace(/\D/g,'').length<8||tel.replace(/\D/g,'').length>15) return 'Enter a valid phone number.';
  return '';
}
function handleBooking(form){
  saveWizardFields(form);
  const state=readState();
  const stock=dailyStock(state,selectedDate);
  const pkg=state.packages.find(p=>p.id===currentPackage);
  if(!selectedDate||availability(state,selectedDate)!=='Available') return bookingFailure('Choose another available date.');
  if(wizardStep===0){
    if(!pkg||!packageAvailable(pkg,state.custom,stock)) currentPackage=undefined;
    return showWizardStep(1);
  }
  if(!pkg||!packageAvailable(pkg,state.custom,stock)) return bookingFailure('Choose an available package for this date.');
  if(wizardStep===1){
    const itemsDraft=Object.fromEntries(Object.entries(draft).filter(([key])=>STEP_FIELDS[1].includes(key)));
    const errors=bookingQuote(pkg,state,itemsDraft,selectedDate).errors.filter(error=>error!=='Select a delivery area.');
    if(errors.length) return bookingFailure(errors.join(' '));
    const allowed=new Set(availableAddons(pkg,dataView(draft),stock,state.custom).map(item=>optionValue(item.name)));
    for(const key of Object.keys(draft)) if(key.startsWith('addon-')&&!allowed.has(key)) delete draft[key];
    return showWizardStep(2);
  }
  const result=bookingQuote(pkg,state,draft,selectedDate);
  const errors=result.errors.filter(error=>wizardStep!==2||error!=='Select a delivery area.');
  if(errors.length) return bookingFailure(errors.join(' '));
  if(wizardStep===2) return showWizardStep(3);
  const issue=validDetails(dataView(draft));
  if(issue) return bookingFailure(issue);
  if(wizardStep===3) return showWizardStep(4);
  paymentTotal=result.total;gateway=true;wizardMessage='';render(false);document.querySelector('main')?.focus();window.scrollTo(0,0);
}
function simulatePayment(outcome){
  if(!gateway) return;
  if(outcome==='decline') return bookingFailure('Demo payment declined. No charge was made. Retry with the sample card or go back.');
  const state=readState();
  const pkg=state.packages.find(p=>p.id===currentPackage);
  if(!pkg||availability(state,selectedDate)!=='Available') return bookingFailure('This booking is no longer available. Go back and select a new date.');
  const result=bookingQuote(pkg,state,draft,selectedDate);
  if(result.errors.length) return bookingFailure(result.errors.join(' ')+' Go back to review your choices.');
  if(paymentTotal!==result.total){
    gateway=false;showWizardStep(4);return bookingFailure('The amount changed. Review the updated total before continuing.');
  }
  const data=dataView(draft);
  const issue=validDetails(data);
  if(issue) return bookingFailure(issue);
  const id='MS-'+Array.from(crypto.getRandomValues(new Uint8Array(5)),byte=>byte.toString(16).padStart(2,'0')).join('').toUpperCase();
  const fields=Object.fromEntries(STEP_FIELDS[3].filter(key=>key!=='area').map(key=>[key,String(data.get(key)||'').trim()]));
  state.bookings.push({id,packageId:pkg.id,packageName:pkg.name,date:selectedDate,status:'Requested',payment:'Simulated',quote:result.total,lines:result.lines,chosen:result.chosen,items:result.items,...fields});
  writeState(state);gateway=false;location.hash=theme+'/done/'+id;
}
function done(booking){
  if(!booking) return frame(`<main id="main-content" tabindex="-1" class="booking wrap"><div class="panel success"><h1>Booking unavailable</h1><p>Open the preview in the browser where you made this request.</p><a class="button dark" href="#club">Back to Mini Splash</a></div></main>`);
  return frame(`<main id="main-content" tabindex="-1" class="booking wrap"><div class="panel success">
    <span class="badge">✦ ${booking.payment?'Demo payment successful':'Request received'}</span><h1>Splash on the calendar!</h1>
    <p><strong>${clean(booking.packageName)}</strong> · ${prettyDate(booking.date)}</p>
    <p>Booking reference <strong>${clean(booking.id)}</strong> · ${currency(booking.quote)}</p>
    <p class="muted">${booking.payment?'No money was charged. ':''}${siteMode==='customer'?'Your demo booking is saved in this browser.':'Your request and item reservations are visible in the staff preview.'}${storageError?' They will last until this page closes.':''}</p>
    <a class="button dark" href="#club">Back to Mini Splash ↗</a></div></main>`);
}

function staffCalendar(state,date){
  if(!staffMonth){const [year,month]=date.split('-').map(Number);staffMonth=[year,month-1];}
  const [year,month]=staffMonth;
  const first=new Date(Date.UTC(year,month,1));
  const days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const title=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(first);
  return `<section class="panel staff-calendar"><div class="calendar-head"><button type="button" data-staff-month="-1" aria-label="Previous staff month">‹</button><h2>${title}</h2><button type="button" data-staff-month="1" aria-label="Next staff month">›</button></div>
  <div class="calendar-grid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=>`<span class="day-name">${day}</span>`).join('')}${'<span></span>'.repeat(first.getUTCDay())}
  ${Array.from({length:days},(_,i)=>{
    const value=iso(year,month,i+1);
    const stock=dailyStock(state,value);
    const limited=stock.items.size||stock.packages.size;
    const status=stock.closed?'Closed':stock.bookings.length?stock.bookings.length+' booked':limited?'Limited':'Open';
    return `<button type="button" class="staff-day" data-staff-day="${value}" aria-label="${prettyDate(value)} · ${status}" aria-pressed="${value===date}" data-day-status="${stock.closed?'closed':stock.bookings.length?'booked':limited?'limited':'open'}"><b>${i+1}</b><small>${status}</small></button>`;
  }).join('')}</div><p class="calendar-key"><span>Open</span><span>Limited</span><span>Booked</span><span>Closed</span></p></section>`;
}
function staffAvailability(state){
  const date=adminDate||today();
  const stock=dailyStock(state,date);
  const tracked=[...new Set([...Object.keys(state.daily||{}),...state.blocks.map(b=>b.date)])].sort();
  const rows=inventory(state);
  const block=state.blocks.find(b=>b.date===date);
  const switchButton=(kind,id,name,blocked)=>`<button type="button" class="availability-toggle" ${date<today()?'disabled':''} data-stock-kind="${kind}" data-stock-id="${clean(id)}" aria-label="${blocked?'Allow':'Block'} ${clean(name)} on ${prettyDate(date)}" aria-pressed="${blocked}">${blocked?'Blocked · allow':'Allowing · block'}</button>`;
  return `<div class="staff-calendar-layout">${staffCalendar(state,date)}<section class="panel daily-panel staff-day-summary"><h2>${prettyDate(date)}</h2><p>Pick a date and block an entire package, an individual item, or the whole day.</p>
  <div class="daily-controls"><label class="field">Manage date<input id="staff-date" type="date" min="${today()}" value="${clean(date)}"></label>
    ${tracked.length?`<label class="field">Jump to an edited date<select id="staff-date-jump"><option value="">Choose a date</option>${tracked.map(day=>`<option value="${clean(day)}" ${date===day?'selected':''}>${prettyDate(day)}</option>`).join('')}</select></label>`:''}
    <button class="button small ${block?'light':'dark'}" type="button" ${date<today()?'disabled':''} data-stock-kind="day" data-stock-id="day">${block?'Reopen this date':'Close the entire date'}</button>
  </div>
  <p class="notice ${stock.closed?'warn':''}">${stock.closed?'Closed to new bookings.':availability(state,date)==='Available'?'Open for at least one package.':'No packages can be booked.'} ${stock.bookings.length?stock.bookings.length+' active booking'+(stock.bookings.length===1?'':'s')+' on this date.':''}</p><p>${stock.packages.size} package blocks · ${stock.items.size} item blocks</p></section></div>
  <div class="admin-columns daily-columns">
    <section class="panel daily-panel"><h2>Packages</h2><p>Allow a package here, then check that its required items are available.</p>
      ${state.packages.map(pkg=>`<div class="stock-row"><span><b>${clean(pkg.name)}</b><small>${packageLabel(pkg.id)} · ${packageAvailable(pkg,state.custom,stock)?'Bookable':pkg.hidden?'Hidden from customers':stock.packages.has(pkg.id)?'Manually blocked':'Unavailable'}</small></span>${switchButton('packages',pkg.id,pkg.name,stock.packages.has(pkg.id))}</div>`).join('')}
    </section>
    <section class="panel daily-panel"><h2>Items &amp; add-ons</h2><p>One setting applies wherever an item is listed.</p>
    <label class="field stock-search">Find an item<input id="staff-item-search" type="search" placeholder="e.g. Candy Pool" value="${clean(adminSearch)}"></label>
    <div class="stock-list">${rows.map(item=>`<div class="stock-row" data-stock-name="${clean(item.name.toLowerCase())}" ${item.name.toLowerCase().includes(adminSearch.toLowerCase())?'':'hidden'}><span><b>${clean(item.name)}</b><small>${stock.reserved.has(item.id)?'Reserved by a booking':stock.items.has(item.id)?'Manually blocked':stock.closed?'Date closed':'Available'}</small></span>${switchButton('items',item.id,item.name,stock.items.has(item.id))}</div>`).join('')}</div></section>
  </div>`;
}
function toggleDaily(kind,id){
  const date=adminDate||today();
  if(date<today()) return toast('Choose today or a future date to edit availability.');
  const state=readState();
  if(kind==='day'){
    const block=state.blocks.find(b=>b.date===date);
    state.blocks=block?state.blocks.filter(b=>b.date!==date):[...state.blocks,{date}];
  } else {
    const known=kind==='packages'?state.packages:kind==='items'?inventory(state):[];
    if(!known.some(item=>item.id===id)) return;
    const day=state.daily[date]??={packages:[],items:[]};
    day[kind]=day[kind].includes(id)?day[kind].filter(key=>key!==id):[...day[kind],id];
    if(!day.packages.length&&!day.items.length) delete state.daily[date];
  }
  const listTop=document.querySelector('.stock-list')?.scrollTop||0;
  writeState(state);render(false);
  const list=document.querySelector('.stock-list');
  if(list) list.scrollTop=listTop;
  [...document.querySelectorAll('[data-stock-kind]')].find(button=>button.dataset.stockKind===kind&&button.dataset.stockId===id)?.focus({preventScroll:true});
  toast('Availability updated for '+prettyDate(date)+'.');
}
