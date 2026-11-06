'use strict';
const app = document.querySelector('#app');
const siteMode = typeof SITE_MODE === 'undefined' ? 'local' : SITE_MODE;
const storeKey = 'mini-splash-preview-v2';
const currency = amount => new Intl.NumberFormat('en-QA').format(amount) + ' QAR';
const clean = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const clone = value => JSON.parse(JSON.stringify(value));
const stampDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).reduce((parts, part) => ({...parts,[part.type]:part.value}),{});
const today = () => { const d = stampDate(); return [d.year,d.month,d.day].join('-'); };
const prettyDate = value => value ? new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(new Date(value+'T12:00:00Z')) : 'Choose a date';
const iso = (y,m,d) => [y,String(m+1).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
let localState;
let storageError = false;
function readState(){
  try {
    const raw=localStorage.getItem(storeKey);
    if(raw) return JSON.parse(raw);
    const previous=localStorage.getItem('mini-splash-preview-v1');
    if(previous){
      const old=JSON.parse(previous);
      const packages=clone(CATALOG);
      for(const pkg of packages){
        const saved=old.packages.find(item=>item.id===pkg.id);
        if(saved) for(const key of ['name','description','price','insurance','hidden']) if(key in saved) pkg[key]=saved[key];
      }
      const custom={...clone(CUSTOM)};
      for(const key of ['basics','features','seating']){
        custom[key]=custom[key].map(item=>old.custom?.[key]?.find(saved=>saved.name===item.name)||item);
      }
      for(const key of ['service','inside','outside','games','chair']) if(Number.isFinite(old.custom?.[key])) custom[key]=old.custom[key];
      return {packages,custom,bookings:old.bookings,blocks:old.blocks,daily:{}};
    }
  } catch {storageError=true;}
  return localState??{packages:clone(CATALOG),custom:clone(CUSTOM),bookings:[],blocks:[],daily:{}};
}
function writeState(state){
  localState = state;
  try {localStorage.setItem(storeKey, JSON.stringify(state));}
  catch {storageError = true;}
}
const customMinimum = settings => [...settings.basics].sort((a,b)=>a.price-b.price).slice(0,2).reduce((a,b)=>a+b.price,0)+Math.min(...settings.features.map(item=>item.price))+settings.service+Math.min(settings.inside,settings.outside);
const selection = (data,id) => data.getAll('opt-'+id).filter(Boolean);
function quote(pkg, settings, data){
  const errors=[], lines=[], chosen=[];
  function group(config){
    const picks=selection(data,config.id);
    const allowed=config.options.map(option=>typeof option==='string'?option:option.name);
    if(new Set(picks).size!==picks.length || picks.some(name=>!allowed.includes(name))) {
      errors.push('Review the available options for '+config.name+'.');
      return [];
    }
    if(picks.length<config.min || picks.length>config.max){
      const count=config.min===config.max ? 'exactly '+config.min : config.max===Infinity ? 'at least '+config.min : 'up to '+config.max;
      errors.push('Choose '+count+' for '+config.name+'.');
    }
    if(picks.length) chosen.push(config.name+': '+picks.join(', '));
    return picks;
  }
  if(pkg.id==='custom'){
    for(const [id,name,min] of [['basics','Party inflatables',2],['features','Feature inflatables',1],['seating','Tables and chairs',0]]){
      const options=settings[id];
      const picks=group({id,name,min,max:id==='seating'?1:Infinity,options});
      for(const pick of picks) lines.push({name:pick,amount:options.find(item=>item.name===pick).price});
    }
    if(data.has('games')){
      const options=GAMES;
      const picks=group({id:'games',name:'Games',min:5,max:9,options});
      if(picks.length) lines.push({name:'Games bundle',amount:settings.games});
    }
    const chairs=Number(data.get('chairs') || 0);
    if(!Number.isInteger(chairs)||chairs<0||chairs>100) errors.push('Enter between 0 and 100 extra chairs.');
    else if(chairs) {lines.push({name:chairs+' extra '+(chairs===1?'chair':'chairs'),amount:chairs*settings.chair});chosen.push('Extra chairs: '+chairs);}
    lines.push({name:'Service and staff',amount:settings.service});
    const area=data.get('area');
    if(!['inside','outside'].includes(area)) errors.push('Select a delivery area.');
    else {
      const label=area==='inside'?'Inside Doha':'Outside Doha';
      lines.push({name:'Delivery · '+label,amount:settings[area]});chosen.push('Delivery: '+label);
    }
  } else {
    lines.push({name:pkg.name,amount:pkg.price});
    pkg.groups.forEach(group);
  }
  lines.push({name:pkg.id==='custom'?'Refundable insurance':'Insurance',amount:pkg.insurance});
  return {errors,lines,chosen,total:lines.reduce((sum,line)=>sum+line.amount,0)};
}
function brand(extra=''){
  return `<a class="brand" href="#club" aria-label="Mini Splash home">${logo()}${extra?`<small>${extra}</small>`:''}</a>`;
}
function waveScene(club){
  const outline=club?'#4c2758':'#195c5e';
  const sky=club?'#ffdf95':'#d4efe7';
  const water=club?'#a4dfdd':'#89d8cf';
  const tower=club?'#c481c3':'#58aca9';
  const slide=club?'#f894a7':'#fb8c6d';
  return `<svg viewBox="0 0 640 485" role="img" aria-label="Illustration of an inflatable water slide and pool">
  <defs><pattern id="speckle" width="21" height="21" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="${outline}" opacity=".21"/></pattern></defs>
  <path fill="${sky}" d="M78 320q-42-116 50-194 112-96 272-49 165 48 171 156 8 134-138 171-264 63-355-84Z"/>
  <path fill="url(#speckle)" d="M78 320q-42-116 50-194 112-96 272-49 165 48 171 156 8 134-138 171-264 63-355-84Z"/>
  <circle cx="416" cy="124" r="55" fill="${club?'#ff9f63':'#f8d66d'}"/>
  <g fill="none" stroke="${outline}" stroke-linecap="round" opacity=".42"><path d="M109 183q18-26 37 0 17-23 34 0M442 208q14-18 30 0 17-18 29 0" stroke-width="3"/><path d="M179 103h30m-15-15v30m324 143h23m-11-11v22M91 278h20m-10-10v20" stroke-width="4"/></g>
  <ellipse cx="326" cy="379" rx="259" ry="50" fill="${club?'#e7a87f':'#a0c6b3'}"/>
  <path d="M111 327q22-25 70-27l330 6q29 1 36 29l13 32q6 19-23 23l-425 11q-45 0-34-25z" fill="${water}" stroke="${outline}" stroke-width="4"/>
  <path d="M88 365q13 15 42 15l400-10q19-1 24-14l4 13q7 19-23 23l-422 11q-40 0-37-18z" fill="${tower}" stroke="${outline}" stroke-width="3"/>
  <path d="M143 339q99-13 202-8 122 4 169-8M147 358q83-6 142-3m95-8q62 5 116-4" fill="none" stroke="#fffef0" stroke-width="4" stroke-linecap="round" opacity=".78"/>
  <g stroke="${outline}" stroke-width="4" stroke-linejoin="round">
  <path d="M183 317v-91l49-27h122l43 30v92l-23 11H191z" fill="${tower}"/>
  <path d="M197 309v-76l47-21h87l34 24v66z" fill="#fcde74"/>
  <path d="M209 305l46-80v-43h63v42l94 79 75 8 15 26-146 3-47-54-51 48z" fill="${slide}"/>
  <path d="M266 240v-65h44v65l107 80 66 1-104 8-75-72-56 59-18-3z" fill="#ffe3a7"/>
  <path d="M246 211v-51q0-29 30-29h32q29 0 29 28v55h-17v-44q0-21-19-21h-19q-19 0-19 20v44z" fill="${slide}"/>
  <path d="M187 235l-20-38 53-70 39 32v57z" fill="#fae07e"/>
  <path d="M168 195l52-68 30 25-45 64z" fill="${club?'#a4ddd9':'#76beb8'}"/>
  <path d="M188 231l15-16v91l-17 14z" fill="${tower}"/>
  </g>
  <path d="M219 128q-8-35 7-46 17 23 46 15-20 22-46 9" fill="${slide}" stroke="${outline}" stroke-width="3"/>
  <path d="M351 169q7-34 19-43 8 22 5 38m12 13q23-28 42-22-7 20-31 29M143 308q-25-26-50-15 14 16 42 23m1-23q-13-31-30-28 0 19 22 36" fill="#79c9d8" stroke="${outline}" stroke-width="2.5" stroke-linecap="round"/>
  <g fill="#fff5d2" stroke="${outline}" stroke-width="2.5"><circle cx="125" cy="230" r="12"/><circle cx="146" cy="208" r="6"/><circle cx="530" cy="288" r="14"/><circle cx="550" cy="267" r="6"/><circle cx="498" cy="229" r="7"/></g>
  <path d="M247 399q28-1 40-9 13 10 38 7m97-6q22-1 32-8 12 7 32 7" fill="none" stroke="#fff9da" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}
function cardArt(id){
  const palettes={mini:['#e6edb3','#ef8d6b','#256860'],lets:['#a9e2d8','#f5cc65','#356660'],max:['#ffd1ad','#ef8292','#8a4857'],custom:['#ddd0ee','#c389cb','#684471']};
  const [bg,ink,edge]=palettes[id]||palettes.mini;
  const art={
    mini:`<path d="M89 105h110l-10 23H99z" fill="#85c9d0"/><path d="M121 105V48h32v23l41 35h-25l-29-23-9 22z" fill="${ink}"/><path d="M121 48q0-11 11-11h10q11 0 11 11z" fill="#f7d573"/><circle cx="111" cy="116" r="4" fill="#fff3c9"/><circle cx="174" cy="116" r="4" fill="#fff3c9"/>`,
    lets:`<path d="M91 112V91a51 51 0 0 1 102 0v21h-16V91a35 35 0 0 0-70 0v21z" fill="#fa9c8e"/><path d="M108 113V91a34 34 0 0 1 68 0v22h-12V91a22 22 0 0 0-44 0v22z" fill="${ink}"/><path d="M76 112h134l-16 13H95z" fill="#8acbd0"/><path d="M89 82l-14-11m17-6-9-16m113 33 14-11m-17-6 9-16" fill="none"/>`,
    max:`<path d="M78 110h125l-9 14H87z" fill="#a2d5d5"/><path d="M95 110V54h14V44h16v10h13v56z" fill="#f5cb69"/><path d="M132 58h24v22l39 30h-26l-26-21-12 21h-23z" fill="${ink}"/><path d="M155 66h18V48h15v62h-13z" fill="#b89fd0"/><path d="M148 43l9-13 9 13z" fill="#fff1c8"/>`,
    custom:`<path d="M109 74h67v48h-67z" fill="${ink}"/><path d="M104 68h77v15h-77z" fill="#ffcb74"/><path d="M137 68h12v54h-12z" fill="#ffd8a1"/><path d="M143 68q-27 0-26-14 0-8 8-8 11 0 18 22zm0 0q27 0 26-14 0-8-8-8-11 0-18 22z" fill="#fa97a8"/>`
  };
  return `<svg viewBox="0 0 285 151" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><path fill="${bg}" d="M0 0h285v151H0z"/><circle cx="149" cy="78" r="60" fill="#fff9d8" opacity=".55"/><g fill="none" stroke="${edge}" stroke-width="2" opacity=".46" stroke-linecap="round"><path d="M53 66h18m-9-9v18m155 31h15m-8-8v16m-3-66h14m-7-7v14m-163 71h8m-4-4v8"/><path d="M32 106q10-8 20 0m187-30q11-10 21 0"/></g><g stroke="${edge}" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round">${art[id]||art.mini}</g></svg>`;
}
const getRoute = () => location.hash.replace(/^#\/?/,'').split('/');
const theme = 'club';
let draft = {};
let currentPackage;
let activeBookingRoute;
let selectedDate;
let visibleMonth;
let adminFilter='all';
let toastTimer;
function toast(message){
  document.querySelector('#toast').textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>document.querySelector('#toast').textContent='',2600);
}
function frame(body,{staff=false}={}){
  return `<div class="shell club ${staff?'admin-shell':'customer-shell'}">
  <header class="top"><div class="wrap top-inner">${brand(staff?'TEAM WORKSPACE':'')}<nav class="navigation" aria-label="Main menu">${staff?
  `${siteMode==='local'?'<a href="#club" class="button light small">Customer site ↗</a>':''}`:
  `<a href="#${theme}/packages">Packages</a><a href="#${theme}/how">How it works</a>${siteMode==='local'?'<a class="staff-link" href="#staff">Staff preview</a>':''}<a class="button small dark" href="#${theme}/book">Plan a party <span aria-hidden="true">↗</span></a>`}</nav></div></header>
  ${body}<footer class="foot"><div class="wrap">${brand()}<p>${staff?'Staff dashboard · Local demo':'Big fun for little people · Qatar'}</p>${siteMode==='local'?`<a href="#${staff?theme:'staff'}">${staff?'Customer preview':'Staff dashboard'} ↗</a>`:''}</div></footer></div>`;
}
const heroProducts=['Turbo Slide','Dodge & Drench','Candy Pool','Castle Bounce','Big MiniSplash'];
const packageCovers={mini:'Castle Bounce',lets:'Rainbow Sprinkler',max:'Double Water Slide',custom:'Big MiniSplash'};
const productKey = name => {
  if (seatingItem(name)||['Chair Only','Table Only'].includes(name)) return 'table-6-chairs';
  return name.toLowerCase().replace(/\s*\([^)]*\)/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
};
function productPhoto(name, className='', eager=false){
  const src=MEDIA[productKey(name)];
  return src?`<img class="${className}" src="${src}" alt="" ${eager?'':'loading="lazy"'} decoding="async">`:'';
}
function logo(){
  return `<img src="${MEDIA['brand-logo']}" alt="" width="350" height="322">`;
}
function heroStage(){
  const products=heroProducts.filter(name=>MEDIA[productKey(name)]);
  const stage=products.length?`<div class="product-stage" aria-live="polite">${products.map((name,i)=>`
  <figure class="hero-product" ${i?'hidden':''} data-hero-slide>${productPhoto(name,'',true)}<figcaption>${clean(name)}</figcaption></figure>`).join('')}</div>`:
  `<div class="product-stage product-illustration">${waveScene(true)}</div>`;
  return `<div class="party-stage">
  <span class="stage-tag"><i></i> THE BACKYARD<br> PARTY CLUB</span>
  <svg class="stage-sun" viewBox="0 0 200 200" aria-hidden="true"><path d="M100 6v26m0 136v26M6 100h26m136 0h26M34 34l19 19m94 94 19 19M34 166l19-19m94-94 19-19" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><circle cx="100" cy="100" r="57" fill="currentColor"/><path d="M74 96q4 9 9 0m34 0q4 9 9 0m-40 13q14 24 28 0" stroke="#55342d" stroke-width="5" fill="none" stroke-linecap="round"/></svg>
  <span class="stage-star" aria-hidden="true">✦</span><span class="stage-drop" aria-hidden="true">✷</span>
  ${stage}
  ${products.length>1?`<div class="stage-nav"><button type="button" data-slide-step="-1" aria-label="Previous product">←</button><span id="stage-count">01 / 0${products.length}</span><button type="button" data-slide-step="1" aria-label="Next product">→</button></div>`:''}
  <button type="button" class="splash-button" data-splash aria-label="Make a splash"><span aria-hidden="true">✦</span> Make a<br>splash!</button>
  </div>`;
}
function packageLabel(id){
  const pkg=CATALOG.find(item=>item.id===id);
  return !pkg || id==='custom' ? 'Custom package' : 'Package '+Number(pkg.no);
}
function landing(state){
  const cards=state.packages.filter(pkg=>!pkg.hidden).map(pkg=>`
  <article class="card party-card party-${pkg.art}">
    <div class="card-picture">${productPhoto(packageCovers[pkg.art])||cardArt(pkg.art)}<span class="package-label">${packageLabel(pkg.id)}</span></div>
    <div class="card-content"><h3>${clean(pkg.name)}</h3><p>${clean(pkg.description)}</p><span class="feature"><span aria-hidden="true">✦</span> ${clean(pkg.highlight)}</span>
    <div class="card-price">${pkg.id==='custom'?'From '+currency(customMinimum(state.custom)):currency(pkg.price)}<small>+ ${currency(pkg.insurance)} insurance</small></div>
    <a href="#club/book/${pkg.id}" class="button">${pkg.id==='custom'?'Build my party':'View & book'}<span aria-hidden="true">↗</span></a></div>
  </article>`).join('');
  return frame(`<main id="main-content" tabindex="-1">
    <section class="hero wrap" aria-labelledby="hero-heading"><div class="hero-layout">
      <div class="hero-copy"><span class="party-kicker"><i></i> BIG FUN FOR LITTLE PEOPLE <span>✷</span></span>
        <h1 id="hero-heading"><span>Small party?</span><strong>BIG <em>SPLASH!</em></strong></h1>
        <p>Inflatable slides, sprinklers and giant games. We bring the backyard party to you in Qatar.</p>
        <div class="hero-actions"><a href="#club/packages" class="button dark">Find my party <span aria-hidden="true">↗</span></a><a href="#club/how" class="party-link">How it works <span aria-hidden="true">↓</span></a></div>
      </div>
      ${heroStage()}
    </div></section>
    <div class="party-ribbon"><div class="wrap"><span><i>✦</i> Ages vary by package</span><span><i>✿</i> Setup included</span><span><i>☀</i> 3 pm to midnight</span><span><i>✷</i> Female supervisor</span></div></div>
    <section class="section wrap" id="packages"><div class="section-head"><div><span class="party-kicker"><i></i> THE PARTY MENU</span><h2>Pick your <em>kind of fun.</em></h2></div><p>Three ready-to-book packages and one you can build yourself.</p></div><div class="cards">${cards||'<p class="muted">Packages are temporarily unavailable.</p>'}</div></section>
    <section class="how wrap" id="how" aria-label="How it works"><div><span class="eyebrow">01 · Date</span><b>Find your party date</b><p>See what’s available on the day you want.</p></div><div><span class="eyebrow">02 · Items</span><b>Build your splash</b><p>Pick your package, items, and optional extras.</p></div><div><span class="eyebrow">03 · Checkout</span><b>Review and check out</b><p>Enter your party details and try the payment demo.</p></div></section>
  </main>`);
}
function optionGroup(config,stock){
  const radio=config.max===1;
  const text=config.min===config.max?'Pick '+config.min:config.max===1?'Optional · Pick one':'Pick at least '+config.min;
  const field='opt-'+config.id;
  const values=draft[field]||[];
  const none=radio&&config.min===0?`<label class="choice"><input type="radio" name="${field}" data-choice="${config.id}" value="" ${!values.some(Boolean)?'checked':''}><span>None</span></label>`:'';
  return `<fieldset class="choices" data-limit="${Number.isFinite(config.max)?config.max:''}"><legend>${config.item?clean(config.item)+' · ':''}${clean(config.name)} <small>· ${text}</small></legend><div class="choice-grid">${none}${config.options.map(option=>{
    const name=typeof option==='string'?option:option.name;
    const photo=productPhoto(name);
    const unavailable=!openItem(stock,name);
    return `<label class="choice ${photo?'photo-choice':''}">${photo}<span class="choice-caption"><input type="${radio?'radio':'checkbox'}" name="${field}" value="${clean(name)}" data-choice="${config.id}" ${!unavailable&&values.includes(name)?'checked':''} ${unavailable?'disabled data-unavailable="yes"':''}><span>${clean(name)}${typeof option==='string'?'':' · '+currency(option.price)}${unavailable?' · Unavailable':''}</span></span></label>`;
  }).join('')}</div></fieldset>`;
}
function calendar(state){
  const [y,m]=visibleMonth;
  const start=new Date(Date.UTC(y,m,1));
  const count=new Date(Date.UTC(y,m+1,0)).getUTCDate();
  const first=today().slice(0,7);
  const canPrev=iso(y,m,1).slice(0,7)>first;
  return `<div class="calendar-head"><button type="button" data-month="-1" aria-label="Previous month" ${canPrev?'':'disabled'}>‹</button>
  <strong>${new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(start)}</strong><button type="button" data-month="1" aria-label="Next month">›</button></div>
  <div class="calendar-grid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=>`<span class="day-name">${day}</span>`).join('')}${'<span></span>'.repeat(start.getUTCDay())}
  ${Array.from({length:count},(_,i)=>{const date=iso(y,m,i+1);const status=availability(state,date);return `<button type="button" data-date="${date}" class="day" aria-label="${prettyDate(date)} · ${status}" aria-pressed="${date===selectedDate}" ${status==='Available'?'':'disabled'}>${i+1}${status==='Available'?'<i class="day-dot" aria-hidden="true"></i>':''}</button>`;}).join('')}</div>
  <p class="muted" style="margin-top:10px">• Available &nbsp; · &nbsp; Crossed out dates are unavailable</p>`;
}
const statuses=['Requested','Confirmed','Completed','Cancelled'];
function staffBookings(state){
  const rows=state.bookings.filter(b=>adminFilter==='all'||adminFilter===b.status).sort((a,b)=>a.date.localeCompare(b.date));
  return `<div class="metrics"><div class="panel"><strong>${state.bookings.filter(b=>b.status==='Requested').length}</strong><small>New requests</small></div><div class="panel"><strong>${state.bookings.filter(b=>b.status==='Confirmed'&&b.date>=today()).length}</strong><small>Upcoming confirmed</small></div><div class="panel"><strong>${state.blocks.filter(b=>b.date>=today()).length}</strong><small>Upcoming blocks</small></div></div>
  <section class="panel staff-bookings"><div class="section-head"><div><h2>Booking requests</h2><p>Review choices, contact details and booking status.</p></div><label class="field">Status filter<select id="booking-filter" class="filter"><option value="all">All statuses</option>${statuses.map(s=>`<option ${adminFilter===s?'selected':''}>${s}</option>`).join('')}</select></label></div>
  ${rows.length?`<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Date &amp; reference</th><th scope="col">Package</th><th scope="col">Customer</th><th scope="col">Quote</th><th scope="col">Status</th></tr></thead><tbody>${rows.map(b=>`<tr>
  <td><b>${prettyDate(b.date)}</b><br><small>${clean(b.id)}</small></td><td><span class="package-label">${packageLabel(b.packageId)}</span><br><b>${clean(b.packageName)}</b><details><summary>Selections &amp; notes</summary><div>${b.chosen.map(item=>`<p>${clean(item)}</p>`).join('')}<p>Venue · ${clean(b.location)}</p>${b.notes?`<p>${clean(b.notes)}</p>`:''}</div></details></td>
  <td><b>${clean(b.name)}</b><br>${clean(b.tel)}${b.email?`<br><small>${clean(b.email)}</small>`:''}</td><td>${currency(b.quote)}${b.payment?'<br><small>Demo payment</small>':''}</td><td><form data-admin="status" data-id="${clean(b.id)}"><select class="filter" name="status" aria-label="Status for ${clean(b.id)}">${statuses.map(s=>`<option ${b.status===s?'selected':''}>${s}</option>`).join('')}</select><button class="button small light">Save</button></form></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">No matching requests. Try a booking from the customer preview.</p>'}</section>`;
}
function staffPackages(state){
  const number=(label,key,value)=>`<label class="field">${clean(label)}<input name="${key}" type="number" min="0" max="100000" step="1" required value="${value}"></label>`;
  return `<div class="admin-columns">${state.packages.map(pkg=>`<form class="panel admin-form" data-admin="package" data-id="${pkg.id}">
    <span class="package-label">${packageLabel(pkg.id)}</span><h2>${clean(pkg.name)}</h2>
    <div class="field-grid"><label class="field full">Package name<input name="name" value="${clean(pkg.name)}" maxlength="45" required></label>
    <label class="field full">Description<textarea name="description" maxlength="160" required>${clean(pkg.description)}</textarea></label>
    ${pkg.id==='custom'?'':number('Base price (QAR)','price',pkg.price)}${number('Insurance (QAR)','insurance',pkg.insurance)}
    ${pkg.id==='custom'?'':`<label class="field full">Included items · one per line<textarea name="fixed" maxlength="1200">${clean(pkg.fixed.join('\n'))}</textarea></label>
      ${pkg.groups.map(group=>`<label class="field full">${clean(group.name)} options · pick ${group.max}<textarea name="group-${group.id}" maxlength="600" required>${clean(group.options.join('\n'))}</textarea></label>`).join('')}`}</div>
    <label class="check"><input name="hidden" type="checkbox" ${pkg.hidden?'checked':''}> Hide from customer site</label>
    <button class="button small dark">Save package</button></form>`).join('')}
    <form class="panel admin-form custom-pricing" data-admin="custom"><h2>Build-your-own pricing</h2><p class="muted">Changes apply to new requests.</p><div class="field-grid">
    ${['basics','features','seating'].flatMap(key=>state.custom[key].map((item,i)=>number(item.name+' (QAR)',key+'-'+i,item.price))).join('')}
    ${[['service','Service & staff'],['inside','Inside Doha'],['outside','Outside Doha'],['games','Games bundle'],['chair','Extra chair']].map(([key,label])=>number(label+' (QAR)',key,state.custom[key])).join('')}
    </div><button class="button small dark">Save build-your-own prices</button></form></div>`;
}
function dashboard(state,page){
  const tab=['packages','availability'].includes(page)?page:'bookings';
  const body={bookings:staffBookings,packages:staffPackages,availability:staffAvailability}[tab];
  return frame(`<main id="main-content" tabindex="-1" class="admin"><div class="wrap">
  <div class="admin-title"><div><span class="eyebrow"><i class="dot"></i>Mini Splash operations</span><h1>Staff dashboard</h1><p>Manage bookings, the calendar and package prices.</p></div><span class="badge">Local demo · use sample data</span></div>
  <nav class="tabs" aria-label="Staff dashboard navigation">${['bookings','packages','availability'].map(key=>`<a class="button small ${tab===key?'dark':'light'}" ${tab===key?'aria-current="page"':''} href="#staff/${key}">${key[0].toUpperCase()+key.slice(1)}</a>`).join('')}</nav>
  ${body(state)}</div></main>`,{staff:true});
}
function handleAdmin(form){
  const state=readState(),data=new FormData(form);
  const price=key=>Number(data.get(key));
  const list=key=>[...new Set(String(data.get(key)||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean))];
  let message;
  switch(form.dataset.admin){
    case 'status': {
      const b=state.bookings.find(item=>item.id===form.dataset.id);
      const status=data.get('status');
      if(!b||!statuses.includes(status)) return;
      if(b.status==='Cancelled'&&status!=='Cancelled'&&!canRestore(state,b)) return toast('That date is unavailable. This booking is still cancelled.');
      b.status=status;message='Booking status saved.';break;
    }
    case 'package': {
      const pkg=state.packages.find(item=>item.id===form.dataset.id);
      if(!pkg) return;
      const name=String(data.get('name')).trim(),description=String(data.get('description')).trim();
      if(!name||!description) return toast('Enter a package name and description.');
      for(const group of pkg.groups){
        const options=list('group-'+group.id);
        if(options.length<group.max) return toast('Add at least '+group.max+' options for '+group.name+'.');
        group.options=options;
      }
      Object.assign(pkg,{name,description,insurance:price('insurance'),hidden:data.has('hidden')});
      if(pkg.id!=='custom') Object.assign(pkg,{price:price('price'),fixed:list('fixed')});
      message='Package saved.';break;
    }
    case 'custom': {
      for(const key of ['basics','features','seating']) state.custom[key].forEach((item,i)=>{item.price=price(key+'-'+i);});
      for(const key of ['service','inside','outside','games','chair']) state.custom[key]=price(key);
      message='Build-your-own prices saved.';break;
    }
    default: return;
  }
  writeState(state);render(false);toast(storageError?message+' Saved for this page session.':message);
}
function render(navigate=true){
  const [requested,section,id]=getRoute();
  const route=siteMode==='staff'?'staff':siteMode==='customer'&&requested==='staff'?'':requested;
  const state=readState();
  const bookingRoute=route===theme&&section==='book'?id||'any':undefined;
  if(bookingRoute!==activeBookingRoute){
    resetWizard(bookingRoute==='any'?undefined:bookingRoute);
    activeBookingRoute=bookingRoute;
  }
  if(route==='staff'){
    app.innerHTML=dashboard(state,section||(siteMode==='staff'?'availability':undefined));
    document.title='Mini Splash · Staff dashboard';
  } else {
    document.title='Mini Splash · Party Club';
    const pkg=state.packages.find(p=>p.id===currentPackage);
    if(bookingRoute){app.innerHTML=bookingPage(state,pkg);bookingSummary();}
    else if(section==='done'){app.innerHTML=done(state.bookings.find(b=>b.id===id));}
    else {app.innerHTML=landing(state);}
  }
  if(navigate){
    const target=['packages','how'].includes(section)&&route!=='staff'?document.getElementById(section):null;
    if(target) target.scrollIntoView();
    else {window.scrollTo(0,0);document.querySelector('main')?.focus({preventScroll:true});}
  }
}
function stepHero(step){
  const slides=[...document.querySelectorAll('[data-hero-slide]')];
  if(slides.length<2) return;
  const current=slides.findIndex(slide=>!slide.hidden);
  const next=(current+step+slides.length)%slides.length;
  slides[current].hidden=true;
  slides[next].hidden=false;
  document.querySelector('#stage-count').textContent=
    String(next+1).padStart(2,'0')+' / '+String(slides.length).padStart(2,'0');
}
function makeSplash(button){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    toast('Splash!');
    return;
  }
  const burst=document.createElement('div');
  burst.className='splash-burst';
  burst.setAttribute('aria-hidden','true');
  const colors=['#ff688e','#ffc514','#04bd65','#08b9d4','#ff6869'];
  for(let i=0;i<14;i++){
    const drop=document.createElement('i');
    const angle=i*Math.PI/7;
    const radius=42+(i%4)*18;
    drop.style.setProperty('--x',Math.cos(angle)*radius+'px');
    drop.style.setProperty('--y',Math.sin(angle)*radius+'px');
    drop.style.setProperty('--drop',colors[i%colors.length]);
    burst.append(drop);
  }
  button.append(burst);
  setTimeout(()=>burst.remove(),650);
}
app.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button) return;
  if(button.hasAttribute('data-splash')){
    makeSplash(button);
    return;
  }
  if(button.dataset.slideStep){
    stepHero(Number(button.dataset.slideStep));
    return;
  }
  if(button.dataset.date){
    const date=button.dataset.date;
    if(availability(readState(),date)!=='Available') return render(false);
    if(selectedDate!==date) clearSelections();
    selectedDate=date;render(false);
    document.querySelector(`[data-date="${date}"]`)?.focus({preventScroll:true});
    return;
  }
  if(button.dataset.month){
    const d=new Date(Date.UTC(visibleMonth[0],visibleMonth[1]+Number(button.dataset.month),1));
    visibleMonth=[d.getUTCFullYear(),d.getUTCMonth()];render(false);
    (document.querySelector(`[data-month="${button.dataset.month}"]:not(:disabled)`)||document.querySelector('[data-month="1"]'))?.focus({preventScroll:true});
    return;
  }
  if(button.dataset.wizardPackage){
    if(currentPackage!==button.dataset.wizardPackage) clearSelections();
    currentPackage=button.dataset.wizardPackage;showWizardStep(1);return;
  }
  if(button.hasAttribute('data-booking-back')) return bookingBack();
  if(button.dataset.demoPayment) return simulatePayment(button.dataset.demoPayment);
  if(button.dataset.quickAddon){
    const state=readState();
    const pkg=state.packages.find(p=>p.id===currentPackage);
    if(!pkg) return;
    const name=button.dataset.quickAddon;
    if(!availableAddons(pkg,dataView(draft),dailyStock(state,selectedDate),state.custom).some(item=>item.name===name)) return bookingFailure('This add-on is no longer available.');
    draft[optionValue(name)]=['1'];render(false);
    document.querySelector('#wizard-heading')?.focus({preventScroll:true});toast(name+' added.');
    return;
  }
  if(button.dataset.staffMonth){
    const d=new Date(Date.UTC(staffMonth[0],staffMonth[1]+Number(button.dataset.staffMonth),1));
    staffMonth=[d.getUTCFullYear(),d.getUTCMonth()];render(false);
    document.querySelector('[data-staff-month="'+button.dataset.staffMonth+'"]')?.focus();
    return;
  }
  if(button.dataset.staffDay){
    adminDate=button.dataset.staffDay;render(false);
    document.querySelector('[data-staff-day="'+adminDate+'"]')?.focus();
    return;
  }
  if(button.dataset.stockKind) return toggleDaily(button.dataset.stockKind,button.dataset.stockId);
});
app.addEventListener('input',event=>{
  if(event.target.id==='staff-item-search'){
    adminSearch=event.target.value;
    for(const row of document.querySelectorAll('[data-stock-name]')) row.hidden=!row.dataset.stockName.includes(adminSearch.toLowerCase());
    return;
  }
  const form=event.target.closest('#booking-form');
  if(!form) return;
  saveWizardFields(form);
  if(event.target.name==='games') document.querySelector('#games-choices').hidden=!event.target.checked;
  wizardMessage='';
  document.querySelector('#booking-error').textContent='';
  bookingSummary();
  if(event.target.dataset.choice && event.target.checked && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) event.target.closest('.choice').animate?.(
    [{transform:'scale(.98)'},{transform:'scale(1.035)'},{transform:'scale(1)'}],
    {duration:260,easing:'ease-out'}
  );
});
app.addEventListener('change',event=>{
  if(event.target.id==='booking-filter'){adminFilter=event.target.value;render(false);document.querySelector('#booking-filter')?.focus();}
  if(['staff-date','staff-date-jump'].includes(event.target.id)&&event.target.value){
    adminDate=event.target.value;staffMonth=null;render(false);document.querySelector('#'+event.target.id)?.focus();
  }
});
app.addEventListener('submit',event=>{
  const form=event.target;
  if(form.id==='booking-form'){event.preventDefault();handleBooking(form);}
  else if(form.dataset.admin){event.preventDefault();handleAdmin(form);}
});
document.querySelector('.skip').addEventListener('click',event=>{
  event.preventDefault();document.querySelector('main')?.focus();document.querySelector('main')?.scrollIntoView();
});
window.addEventListener('hashchange',()=>render());
window.addEventListener('storage',event=>{if(event.key===storeKey) render(false);});
render(Boolean(location.hash));
