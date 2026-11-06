let wizardStep=0;
let gateway=false;
let paymentTotal=0;
let pendingOrderId;
const availabilityChanges=new Map();
let wizardMessage='';
let staffMonth;
let adminDate='';
let adminSearch='';
function resetWizard(preferred){
  draft={};currentPackage=preferred;selectedDate=null;visibleMonth=null;
  wizardStep=0;gateway=false;pendingOrderId=undefined;wizardMessage='';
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
  if(!packageAvailable(pkg,state.custom,stock)) return '<p class="notice warn">Choose another package or date.</p>';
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
  return `<p class="muted"></p>
    ${picks.length?`<h3 class="wizard-subtitle">Recommended add-ons</h3><div class="addon-grid">${picks.map(addonCard).join('')}</div>`:options.length?'':'<p class="notice">No additional items are available for this date.</p>'}
    ${pkg.id==='custom'?`<fieldset class="choices"><legend>Games bundle · ${currency(state.custom.games)}</legend><label class="choice"><input type="checkbox" name="games" ${games&&canGames?'checked':''} ${canGames?'':'disabled'}> ${canGames?'Add the games bundle':'Fewer than five games available on this date'}</label>
      <div id="games-choices" ${games&&canGames?'':'hidden'}>${optionGroup({id:'games',name:'Games',min:5,max:9,options:GAMES},stock)}</div></fieldset>
      ${optionGroup({id:'seating',name:'Tables and chairs',min:0,max:1,options:state.custom.seating},stock)}
      <label class="field addon-field">Extra chairs · ${currency(state.custom.chair)} each<input type="number" name="chairs" min="0" max="100" step="1" value="${clean(draft.chairs?.[0]||0)}" ${openItem(stock,'Chair Only')?'':'disabled'}></label>`:
      seating.length?`<label class="field addon-field">Tables &amp; chairs set<select name="addon-seating-set"><option value="">No extra seating set</option>${seating.map(item=>`<option value="${clean(item.name)}" ${draft['addon-seating-set']?.[0]===item.name?'selected':''}>${clean(item.name)} · ${currency(item.price)}</option>`).join('')}</select></label>`:''}
    ${other.length?`<details class="all-addons" ${other.some(item=>Number(draft[optionValue(item.name)]?.[0]))?'open':''}><summary>All available add-ons (${other.length})</summary><div class="addon-grid">${other.map(addonCard).join('')}</div></details>`:''}`;
}
function detailStep(state){
  const detail=(label,name,type='text',required=true)=>`<label class="field">${label}<input name="${name}" type="${type}" maxlength="${name==='location'?180:100}" value="${clean(draft[name]?.[0]||'')}" ${required?'required':''} ${['name','tel','email'].includes(name)?'autocomplete="'+name+'"':''}></label>`;
  const areas=Object.entries(DELIVERY_AREAS).map(([zone,names])=>`<optgroup label="${deliveryZoneLabel(zone)} · ${currency(state.custom[zone])}">${names.map(name=>`<option ${draft.area?.[0]===name?'selected':''}>${clean(name)}</option>`).join('')}</optgroup>`).join('');
  return `<div class="field-grid">
    ${detail('Full name','name')}${detail('Phone number','tel','tel')}${detail('Email (optional)','email','email',false)}
    <label class="field">Delivery area<select name="area" required><option value="">Choose an area</option>${areas}</select></label>
    <div class="full">${detail('Venue or street address','location')}</div>
    <fieldset class="pin-fields full"><legend>Delivery pin</legend>
      <div class="pin-actions"><button type="button" class="button small light" data-pin-map>${icon('pin')} Open map</button><button type="button" class="button small light" data-pin-gps>Use my location</button></div>
      <div class="pin-map" data-map-canvas hidden aria-label="Map for choosing the party location"></div>
      <p class="muted pin-status" data-pin-status role="status">${readLocationPin(draft.pin?.[0])?'Delivery pin saved.':'Tap the map where the party will take place.'}</p>
      <label class="field">Coordinates <input name="pin" maxlength="64" placeholder="25.2854, 51.5310" value="${clean(draft.pin?.[0]||'')}" autocomplete="off"></label>
    </fieldset>
    <label class="field full">Party notes (optional)<textarea name="notes" maxlength="600">${clean(draft.notes?.[0]||'')}</textarea></label></div>`;
}
let mapLibrary;
let deliveryMap;
function loadMapLibrary(){
  if(window.L) return Promise.resolve(window.L);
  if(mapLibrary) return mapLibrary;
  mapLibrary=Promise.all([
    ['link',{rel:'stylesheet',href:'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',integrity:'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='}],
    ['script',{src:'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',integrity:'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='}]
  ].map(([tag,attrs])=>new Promise((resolve,reject)=>{
    const node=Object.assign(document.createElement(tag),attrs,{crossOrigin:'anonymous',onload:resolve,onerror:reject});
    document.head.append(node);
  }))).then(()=>window.L).catch(()=>{mapLibrary=null;return null;});
  return mapLibrary;
}
function clearDeliveryMap(){
  deliveryMap?.map.remove();
  deliveryMap=undefined;
}
function syncDeliveryPin(form,center=false){
  const pin=readLocationPin(form.elements.pin.value);
  const status=form.querySelector('[data-pin-status]');
  status.textContent=pin?'Delivery pin saved.':form.elements.pin.value?'Enter latitude and longitude in Qatar.':'Tap the map where the party will take place.';
  if(deliveryMap?.form!==form) return;
  const {map,marker}=deliveryMap;
  if(!pin){marker.remove();return;}
  marker.setLatLng(pin).addTo(map);
  if(center) map.setView(pin,Math.max(16,map.getZoom()));
}
function setDeliveryPin(form,lat,lng,center=false){
  if(!form.isConnected) return;
  const value=lat.toFixed(6)+', '+lng.toFixed(6);
  if(!readLocationPin(value)){
    form.querySelector('[data-pin-status]').textContent='Choose a delivery point in Qatar.';
    return;
  }
  form.elements.pin.value=value;
  saveWizardFields(form);
  syncDeliveryPin(form,center);
}
async function openDeliveryMap(button){
  const form=button.form;
  const canvas=form.querySelector('[data-map-canvas]');
  const status=form.querySelector('[data-pin-status]');
  if(deliveryMap?.form===form){canvas.focus();return;}
  button.disabled=true;
  status.textContent='Loading map…';
  const L=await loadMapLibrary();
  if(!form.isConnected) return;
  button.disabled=false;
  if(!L){status.textContent='Map unavailable. Use your location or paste coordinates below.';return;}
  const pin=readLocationPin(form.elements.pin.value);
  canvas.hidden=false;
  const map=L.map(canvas,{scrollWheelZoom:false}).setView(pin||[25.32,51.38],pin?16:10);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  const marker=L.circleMarker([0,0],{radius:9,color:'#fff',weight:3,fillColor:'#c72f68',fillOpacity:1,interactive:false});
  deliveryMap={form,map,marker};
  map.on('click',({latlng})=>setDeliveryPin(form,latlng.lat,latlng.lng));
  syncDeliveryPin(form);
  canvas.focus();
}
function locateDelivery(button){
  const form=button.form;
  const status=form.querySelector('[data-pin-status]');
  const unavailable=()=>{button.disabled=false;status.textContent='Location unavailable. Tap the map or enter coordinates.';};
  if(!navigator.geolocation) return unavailable();
  button.disabled=true;
  status.textContent='Finding your location…';
  navigator.geolocation.getCurrentPosition(({coords})=>{
    button.disabled=false;
    setDeliveryPin(form,coords.latitude,coords.longitude,true);
  },unavailable,{enableHighAccuracy:true,timeout:12000});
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
  return `<p class="muted"></p><div class="review-details">
    <b>${clean(data.get('name'))}</b><span>${clean(data.get('tel'))}</span><span>${clean(data.get('location'))} · ${clean(data.get('area'))}</span></div>
    ${suggested.length?`<div class="last-extras"><h3>Optional add-ons</h3><div class="quick-extras">${suggested.map(item=>`<button class="quick-addon" type="button" data-quick-addon="${clean(item.name)}">${addonImage(item)}<strong>${clean(item.name)}</strong><span>${currency(item.price)}${item.name==='Face Painting'?' · 2 hours':item.unit?' · '+clean(item.unit):''}</span><small>Add to booking ${icon('plus')}</small></button>`).join('')}</div></div>`:''}
    <p class="notice">Demo checkout · No charge</p>`;
}
function paymentPage(state,pkg){
  const result=bookingQuote(pkg,state,draft,selectedDate);
  return frame(`<main id="main-content" tabindex="-1" class="booking wrap"><div class="gateway panel">
    <div class="gateway-top"><div><b class="gateway-wordmark">SADAD</b><span>PAYMENT PORTAL DEMO</span></div><span class="badge">TEST MODE</span></div>
    <h1>Pay Mini Splash</h1><p>${clean(pkg.name)} · ${prettyDate(selectedDate)}</p>
    <div class="gateway-amount"><span>Total in Qatari riyals</span><strong>${currency(result.total)}</strong></div>
    <div class="gateway-method">${icon('card')}<div><strong>Sample card</strong><br><small>Demo method · •••• 4242</small></div></div>
    <p class="muted">Demo only. No payment will be collected.</p>
    <p id="booking-error" class="error" role="alert">${clean(wizardMessage)}</p>
    <button class="button dark wide" type="button" data-demo-payment="approve">Simulate payment · ${currency(result.total)}</button>
    <div class="gateway-actions"><button class="link-button" type="button" data-booking-back>Back to checkout</button><button class="link-button" type="button" data-demo-payment="decline">Simulate decline</button></div>
  </div></main>`);
}
function bookingPage(state,pkg){
  if(!visibleMonth){const d=today().split('-').map(Number);visibleMonth=[d[0],d[1]-1];}
  const stock=dailyStock(state,selectedDate);
  if(gateway&&pkg) return paymentPage(state,pkg);
  const labels=['Choose a date','Choose your items','Add-ons','Party details','Review booking'];
  let content='';
  if(wizardStep===0){
    content=`<div id="calendar" class="calendar">${calendar(state)}</div>`;
  } else if(wizardStep===1){
    content=`<div class="package-picker">${state.packages.filter(item=>!item.hidden).map(item=>{
      const open=packageAvailable(item,state.custom,stock);
      return `<button type="button" data-wizard-package="${item.id}" aria-pressed="${pkg?.id===item.id}" ${open?'':'disabled'}><small>${packageLabel(item.id)}</small><b>${clean(item.name)}</b><span>${open?(item.id==='custom'?'Build your own':currency(item.price)):'Unavailable on this date'}</span></button>`;
    }).join('')}</div>${itemStep(state,pkg,stock)}`;
  } else if(wizardStep===2) content=addonStep(state,pkg,stock);
  else if(wizardStep===3) content=detailStep(state);
  else content=checkoutStep(state,pkg,stock);
  const cta=['See available packages','Continue to add-ons','Continue to details','Review booking','Open Sadad demo'][wizardStep];
  return frame(`<main id="main-content" tabindex="-1" class="booking"><div class="wrap">
  <a class="crumb" href="#${theme}/packages">${icon('back')} All packages</a><div class="booking-title"><h1 id="wizard-heading" tabindex="-1">${labels[wizardStep]}</h1>${selectedDate&&wizardStep>0?`<p>${prettyDate(selectedDate)} · Qatar time</p>`:''}</div>
  <ol class="wizard-progress" aria-label="Booking steps">${WIZARD_STEPS.map((step,i)=>`<li ${i===wizardStep?'aria-current="step"':''} class="${i<wizardStep?'complete':''}"><span>${i+1}</span>${step}</li>`).join('')}</ol>
  <form id="booking-form" class="booking-grid">
  <section class="panel wizard-panel">${content}<p id="booking-error" class="error" role="alert">${clean(wizardMessage)}</p>
  <div class="wizard-actions">${wizardStep?`<button class="button light" type="button" data-booking-back>${icon('back')} Back</button>`:''}<button class="button dark" type="submit" ${wizardStep===0&&!selectedDate?'disabled':''}>${cta} ${icon('arrow')}</button></div></section>
  <aside class="panel summary" aria-label="Booking summary"><h2>Booking summary</h2><p class="muted">${selectedDate?prettyDate(selectedDate):'Choose a date to start'}</p>
  ${pkg?`<div class="card-picture">${productPhoto(packageCovers[pkg.art])||cardArt(pkg.art)}</div><p><b>${clean(pkg.name)}</b></p>`:''}
  <div id="quote" aria-live="polite"></div></aside></form></div></main>`);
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
    const {errors}=bookingQuote(pkg,state,itemsDraft,selectedDate);
    if(errors.length) return bookingFailure(errors.join(' '));
    const allowed=new Set(availableAddons(pkg,dataView(draft),stock,state.custom).map(item=>optionValue(item.name)));
    for(const key of Object.keys(draft)) if(key.startsWith('addon-')&&!allowed.has(key)) delete draft[key];
    return showWizardStep(2);
  }
  const result=bookingQuote(pkg,state,draft,selectedDate);
  const {errors}=result;
  if(errors.length) return bookingFailure(errors.join(' '));
  if(wizardStep===2) return showWizardStep(3);
  const issue=validDetails(dataView(draft));
  if(issue) return bookingFailure(issue);
  if(wizardStep===3) return showWizardStep(4);
  paymentTotal=result.total;gateway=true;wizardMessage='';render(false);document.querySelector('main')?.focus();window.scrollTo(0,0);
}
async function simulatePayment(outcome){
  if(sharedBusy||!gateway) return;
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
  const id=pendingOrderId??=('MS-'+Array.from(crypto.getRandomValues(new Uint8Array(5)),byte=>byte.toString(16).padStart(2,'0')).join('').toUpperCase());
  if(online){
    sharedBusy=true;
    try {
      const {receipt}=await sharedRequest({id,packageId:pkg.id,date:selectedDate,draft,total:paymentTotal});
      receipts.set(id,receipt);
      gateway=false;location.hash=theme+'/done/'+id;
    } catch(error){bookingFailure(error.message);}
    finally{sharedBusy=false;}
    return;
  }
  const fields=bookingDetails(data,result.delivery);
  state.bookings.push({id,packageId:pkg.id,packageName:pkg.name,date:selectedDate,status:'Requested',payment:'Simulated',quote:result.total,lines:result.lines,chosen:result.chosen,items:result.items,...fields});
  writeState(state);gateway=false;location.hash=theme+'/done/'+id;
}
function done(booking){
  if(!booking) return frame(`<main id="main-content" tabindex="-1" class="booking wrap"><div class="panel success"><h1>Booking unavailable</h1><p>Open the preview in the browser where you made this request.</p><a class="button dark" href="#club">Back to Mini Splash</a></div></main>`);
  return frame(`<main id="main-content" tabindex="-1" class="booking wrap"><div class="panel success">
    <span class="badge">${icon('check')} ${booking.payment?'Demo payment successful':'Request received'}</span><h1>Booking received</h1>
    <p><strong>${clean(booking.packageName)}</strong> · ${prettyDate(booking.date)}</p>
    <p>Booking reference <strong>${clean(booking.id)}</strong> · ${currency(booking.quote)}</p>
    <p class="muted">${booking.payment?'No money was charged. ':''}${siteMode==='customer'?'Mini Splash has received your booking.':'Your booking is visible in the staff preview.'}${storageError?' They will last until this page closes.':''}</p>
    <a class="button dark" href="#club">Back to Mini Splash ${icon('arrow')}</a></div></main>`);
}

function staffCalendar(state,date){
  if(!staffMonth){const [year,month]=date.split('-').map(Number);staffMonth=[year,month-1];}
  const [year,month]=staffMonth;
  const first=new Date(Date.UTC(year,month,1));
  const days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const title=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(first);
  return `<section class="panel staff-calendar"><div class="calendar-head"><button type="button" data-staff-month="-1" aria-label="Previous staff month">${icon('previous')}</button><h2>${title}</h2><button type="button" data-staff-month="1" aria-label="Next staff month">${icon('next')}</button></div>
  <div class="calendar-grid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=>`<span class="day-name">${day}</span>`).join('')}${'<span></span>'.repeat(first.getUTCDay())}
  ${Array.from({length:days},(_,i)=>{
    const value=iso(year,month,i+1);
    const stock=dailyStock(state,value);
    const limited=stock.items.size||stock.packages.size;
    const status=stock.closed?'Closed':stock.bookings.length?stock.bookings.length+' booked':limited?'Limited':'Open';
    return `<button type="button" class="staff-day" data-staff-day="${value}" aria-label="${prettyDate(value)} · ${status}" aria-pressed="${value===date}" data-day-status="${stock.closed?'closed':stock.bookings.length?'booked':limited?'limited':'open'}"><b>${i+1}</b><small>${status}</small></button>`;
  }).join('')}</div><p class="calendar-key"><span>Open</span><span>Limited</span><span>Booked</span><span>Closed</span></p></section>`;
}
function editAvailability(state,date,value){
  state.blocks=state.blocks.filter(block=>block.date!==date);
  if(value.closed) state.blocks.push({date});
  if(value.packages.length||value.items.length) state.daily[date]={packages:value.packages,items:value.items};
  else delete state.daily[date];
}
function availabilityForDate(state,date){
  return {closed:state.blocks.some(block=>block.date===date),packages:state.daily[date]?.packages||[],items:state.daily[date]?.items||[]};
}
function loadBrowserAvailability(){
  try{
    const old=JSON.parse(localStorage.getItem(storeKey)||'null');
    if(!old) return toast('No previous browser availability found.');
    const state=readState();
    const known=new Set(inventory(state).map(item=>item.id));
    const packages=new Set(state.packages.map(pkg=>pkg.id));
    for(const date of [...new Set([...Object.keys(old.daily||{}),...(old.blocks||[]).map(block=>block.date)])]){
      if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<today()||availabilityChanges.has(date)) continue;
      const before=availabilityForDate(state,date);
      const previous=availabilityForDate(old,date);
      const after={closed:before.closed||previous.closed,packages:[...new Set([...before.packages,...previous.packages.filter(id=>packages.has(id))])],items:[...new Set([...before.items,...previous.items.filter(id=>known.has(id))])]};
      if(JSON.stringify(before)!==JSON.stringify(after)) availabilityChanges.set(date,{date,before,after});
    }
    render(false);toast(availabilityChanges.size?'Review the previous changes, then select Save availability.':'No new browser availability to import.');
  } catch{toast('Previous browser availability could not be read.');}
}
function staffAvailability(state){
  for(const [day,{after}] of availabilityChanges) editAvailability(state,day,after);
  const date=adminDate||today();
  const stock=dailyStock(state,date);
  const tracked=[...new Set([...Object.keys(state.daily||{}),...state.blocks.map(b=>b.date)])].sort();
  const rows=inventory(state);
  const block=state.blocks.find(b=>b.date===date);
  const switchButton=(kind,id,name,blocked)=>`<button type="button" class="availability-toggle" ${date<today()?'disabled':''} data-stock-kind="${kind}" data-stock-id="${clean(id)}" aria-label="${blocked?'Allow':'Block'} ${clean(name)} on ${prettyDate(date)}" aria-pressed="${blocked}">${blocked?'Blocked · allow':'Allowing · block'}</button>`;
  const dayControls=`<section class="panel daily-panel staff-day-summary"><h2>${prettyDate(date)}</h2>
  <div class="daily-controls"><label class="field">Manage date<input id="staff-date" type="date" min="${today()}" value="${clean(date)}"></label>
    ${tracked.length?`<label class="field">Jump to an edited date<select id="staff-date-jump"><option value="">Choose a date</option>${tracked.map(day=>`<option value="${clean(day)}" ${date===day?'selected':''}>${prettyDate(day)}</option>`).join('')}</select></label>`:''}
    <button class="button small ${block?'light':'dark'}" type="button" ${date<today()?'disabled':''} data-stock-kind="day" data-stock-id="day">${block?'Reopen this date':'Close date'}</button>
  </div>
  <p class="notice ${stock.closed?'warn':''}">${stock.closed?'Closed to new bookings.':availability(state,date)==='Available'?'Open for bookings.':'No packages available.'} ${stock.bookings.length?stock.bookings.length+' active booking'+(stock.bookings.length===1?'':'s')+' on this date.':''}</p><p>${stock.packages.size} package blocks · ${stock.items.size} item blocks</p>
  <div class="daily-controls"><button class="button small dark" type="button" data-save-availability ${availabilityChanges.size?'':'disabled'}>Save availability${availabilityChanges.size?' ('+availabilityChanges.size+')':''}</button>
  ${availabilityChanges.size?'<button class="button small light" type="button" data-discard-availability>Discard</button>':''}</div>
  ${availabilityChanges.size?'<p class="notice warn">Changes pending</p>':''}${online?'<button class="button small light" type="button" data-import-availability>Import previous browser changes</button>':''}</section>`;
  const packageControls=`<section class="panel daily-panel"><h2>Packages</h2>
      ${state.packages.map(pkg=>`<div class="stock-row"><span><b>${clean(pkg.name)}</b><small>${packageLabel(pkg.id)} · ${packageAvailable(pkg,state.custom,stock)?'Bookable':pkg.hidden?'Hidden from customers':stock.packages.has(pkg.id)?'Manually blocked':'Unavailable'}</small></span>${switchButton('packages',pkg.id,pkg.name,stock.packages.has(pkg.id))}</div>`).join('')}
    </section>`;
  const itemControls=`<section class="panel daily-panel"><h2>Items &amp; add-ons</h2>
    <label class="field stock-search">Find an item<input id="staff-item-search" type="search" placeholder="e.g. Candy Pool" value="${clean(adminSearch)}"></label>
    <div class="stock-list">${rows.map(item=>`<div class="stock-row" data-stock-name="${clean(item.name.toLowerCase())}" ${item.name.toLowerCase().includes(adminSearch.toLowerCase())?'':'hidden'}><span><b>${clean(item.name)}</b><small>${stock.reserved.has(item.id)?'Reserved by a booking':stock.items.has(item.id)?'Manually blocked':stock.closed?'Date closed':'Available'}</small></span>${switchButton('items',item.id,item.name,stock.items.has(item.id))}</div>`).join('')}</div></section>`;
  return `<div class="staff-calendar-layout staff-availability">
    <div class="availability-calendar">${staffCalendar(state,date)}</div>
    <div class="availability-controls">${dayControls}</div>
    <div class="availability-packages">${packageControls}</div>
    <div class="availability-items">${itemControls}</div>
  </div>`;
}
function toggleDaily(kind,id){
  const date=adminDate||today();
  if(date<today()) return toast('Choose today or a future date to edit availability.');
  const state=readState();
  if(sharedBusy) return;
  const staged=availabilityChanges.get(date);
  const before=staged?.before||availabilityForDate(state,date);
  const after=clone(staged?.after||before);
  if(kind==='day') after.closed=!after.closed;
  else {
    const known=kind==='packages'?state.packages:kind==='items'?inventory(state):[];
    if(!known.some(item=>item.id===id)) return;
    after[kind]=after[kind].includes(id)?after[kind].filter(key=>key!==id):[...after[kind],id];
  }
  if(JSON.stringify(before)===JSON.stringify(after)) availabilityChanges.delete(date);
  else availabilityChanges.set(date,{date,before,after});
  const listTop=document.querySelector('.stock-list')?.scrollTop||0;
  render(false);
  const list=document.querySelector('.stock-list');
  if(list) list.scrollTop=listTop;
  [...document.querySelectorAll('[data-stock-kind]')].find(button=>button.dataset.stockKind===kind&&button.dataset.stockId===id)?.focus({preventScroll:true});
}
async function saveAvailability(){
  if(sharedBusy||!availabilityChanges.size) return;
  const changes=[...availabilityChanges.values()];
  sharedBusy=true;
  try {
    if(online) await sharedRequest({action:'availability',changes});
    else{
      const state=readState();
      changes.forEach(({date,after})=>editAvailability(state,date,after));
      writeState(state);
    }
    availabilityChanges.clear();render(false);toast('Availability saved.');
  } catch(error){toast(error.message);}
  finally{sharedBusy=false;}
}
