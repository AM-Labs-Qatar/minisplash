const GAMES = ['Slide','Shaded Pool','Little Seesaw','Sand & Water Table','Table & 2 Chairs','Roller Coaster','Waterfall Wall','Corner House','Ball Pit'];
const CATALOG = [
  {id:'mini', no:'01', name:'Mini Play', price:900, insurance:250, age:'1½–5',badge:'Little splashers', art:'mini', description:'A little bit of everything for little kids with big energy.', highlight:'12 play activities',
    fixed:['Slide','Shaded Pool','Little Seesaw','Sand & Water Table','Table & 2 Chairs','Corner House','Waterfall Wall','Ball Pit','Roller Coaster','Bubble Machine (1 bottle)','Shark Pool with Sprinkler','Castle Bounce'], groups:[]},
  {id:'lets', no:'02', name:'Let’s Play', price:1400, insurance:250, age:'1½–7',badge:'Mix it up', art:'lets', description:'Sprinklers, giant games and three ways to make it your own.', highlight:'3 customizable choices',
    fixed:['Rainbow Sprinkler','Giant Connect 4','Gorilla Sprinkler','Castle Bounce',...GAMES],
    groups:[
      {id:'pool', item:'Item 4', name:'Pool', min:1,max:1,options:['Garden Pool','Candy Pool','Hoop Pool']},
      {id:'ride', item:'Item 6', name:'Inflatable', min:1,max:1,options:['Turbo Slide','Double Water Slide']},
      {id:'machine', item:'Item 7', name:'Party machine (1 bottle)', min:1,max:1,options:['Bubble Machine','Foam Machine']}
    ]},
  {id:'max', no:'03', name:'Fun to the Max', price:1850, insurance:250, age:'1½–9',badge:'Go big', art:'max', description:'Two big inflatables, a shaded pool, bubbles and foam.', highlight:'Pick 2 of 6 inflatables',
    fixed:['Giant Connect 4','Sunshade Pool','Table & 6 Chairs','Bubble Machine (1 bottle)','Foam Machine (1 bottle)',...GAMES],
    groups:[{id:'inflatables',item:'Item 1',name:'Inflatables',min:2,max:2,options:['Happy Hop','Turbo Slide','FB Sport','Double Water Slide','Small MiniSplash','Infinity Slide']}]},
  {id:'custom', no:'04', name:'Make Your Own', price:null, insurance:250, badge:'Your rules', art:'custom', description:'Build a party from the ground up, from inflatables to seating.', highlight:'Build your own lineup',
    fixed:[], groups:[]}
];
const CUSTOM = {
  basics:[{name:'Happy Hop',price:300},{name:'Turbo Slide',price:300},{name:'FB Sport',price:300},{name:'Double Water Slide',price:300},{name:'Castle Bounce',price:300},{name:'Dodge & Drench',price:300}],
  features:[{name:'Small MiniSplash',price:500},{name:'Big MiniSplash',price:750},{name:'Infinity Slide',price:350}],
  seating:[{name:'10 kids',price:200},{name:'15 kids',price:290},{name:'20 kids',price:380},{name:'25 kids',price:500}],
  service:100, inside:100, outside:150, games:500, chair:25
};

const ADDONS = [
  {name:'Water Guns (5)',price:20,unit:'set of 5',max:20},
  {name:'Monster Knockout',price:30},
  {name:'Space Sprinkler',price:50},
  {name:'Bouncy Pool',price:100},
  {name:'Rainbow Sprinkler',price:100},
  {name:'Giant Connect 4',price:50},
  {name:'Garden Pool',price:90},
  {name:'Candy Pool',price:90},
  {name:'Hoop Pool',price:90},
  {name:'Castle Bounce',price:150},
  {name:'Dodge & Drench',price:250},
  {name:'Turbo Slide',price:350},
  {name:'Double Water Slide',price:400},
  {name:'Happy Hop',price:500},
  {name:'Bubble Machine',price:250,unit:'includes 1 bottle'},
  {name:'Foam Machine',price:250,unit:'includes 1 bottle'},
  {name:'Sunshade Pool',price:90},
  {name:'Dinosaur Sprinkler',price:50},
  {name:'Gorilla Sprinkler',price:50},
  {name:'Face Painting',price:300,unit:'2 hours · +50 QAR per extra hour',max:8},
  ...CUSTOM.seating.map(item=>({...item,label:'Tables & Chairs · '+item.name})),
  {name:'Chair Only',price:25,unit:'per chair',max:100},
  {name:'Table Only',price:50,unit:'per table',max:20},
  {name:'Small MiniSplash',price:500},
  {name:'Big MiniSplash',price:750},
  {name:'Infinity Slide',price:350},
  {name:'Sunglasses Rental',price:5,unit:'per pair',max:100},
  {name:'FB Sport',price:400},
  {name:'Bubble/Foam Liquid',price:50,unit:'per bottle',max:20},
  {name:'Palm Slide',price:400},
  {name:'Water Filter',price:50}
];
const FEATURED = {
  mini:['Water Guns (5)','Face Painting','Water Filter'],
  lets:['Face Painting','Monster Knockout','Water Filter'],
  max:['Bubble/Foam Liquid','Face Painting','Water Filter'],
  custom:['Space Sprinkler','Face Painting','Water Guns (5)']
};

const clone = value => JSON.parse(JSON.stringify(value));
const stampDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).reduce((parts, part) => ({...parts,[part.type]:part.value}),{});
const today = () => { const d = stampDate(); return [d.year,d.month,d.day].join('-'); };
const selection = (data,id) => data.getAll('opt-'+id).filter(Boolean);
const DELIVERY_AREAS = {
  inside: ['Al Bidda','Al Dafna','Al Hilal','Al Mamoura','Al Mansoura','Al Markhiya','Al Mirqab','Al Muntazah','Al Nasr','Al Sadd','Al Salata','Al Thumama','Bin Mahmoud','Bin Omran','Corniche','Duhail','Legtaifiya','Madinat Khalifa','Msheireb','Najma','Nuaija','Old Airport','Onaiza','Rawdat Al Khail','The Pearl','Umm Ghuwailina','West Bay','Other Doha area'],
  outside: ['Abu Hamour','Abu Nakhla','Ain Khaled','Al Aziziyah','Al Gharrafa','Al Kharaitiyat','Al Khor','Al Rayyan','Al Ruwais','Al Sakhama','Al Shahaniya','Al Soudan','Al Waab','Al Wakrah','Al Wukair','Dukhan','Education City','Lusail','Mesaieed','Muaither','Rawdat Al Hamama','Simaisma','Umm Al Amad','Umm Qarn','Umm Salal Ali','Umm Salal Mohammed','Other area outside Doha']
};
const deliveryZoneLabel = zone => zone==='inside'?'Doha':'Outside Doha';
function bookingDelivery(data,settings){
  const area=data.get('area');
  const zone=Object.keys(DELIVERY_AREAS).find(key=>DELIVERY_AREAS[key].includes(area));
  return zone?{area,zone,fee:settings[zone]}:null;
}
function readLocationPin(value){
  if(typeof value!=='string'||!/^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/.test(value)) return null;
  const [lat,lng]=value.split(',').map(Number);
  if(lat<24.4||lat>26.3||lng<50.5||lng>52) return null;
  return {lat:Number(lat.toFixed(6)),lng:Number(lng.toFixed(6))};
}
function bookingDetails(data,delivery){
  const fields=Object.fromEntries(['name','tel','email','location','notes'].map(key=>[key,(data.get(key)||'').trim()]));
  return {...fields,delivery,pin:readLocationPin(data.get('pin'))};
}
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
  } else {
    lines.push({name:pkg.name,amount:pkg.price});
    pkg.groups.forEach(group);
  }
  lines.push({name:pkg.id==='custom'?'Refundable insurance':'Insurance',amount:pkg.insurance});
  const delivery=bookingDelivery(data,settings);
  if(delivery) lines.push({name:'Delivery · '+delivery.area,amount:delivery.fee});
  return {errors,lines,chosen,delivery,total:lines.reduce((sum,line)=>sum+line.amount,0)};
}
const WIZARD_STEPS = ['Date','Items','Add-ons','Details','Checkout'];
const WIZARD_GROUPS = [
  {id:'basics',name:'Party inflatables',min:2,max:Infinity},
  {id:'features',name:'Feature inflatables',min:1,max:Infinity}
];
const STEP_FIELDS = [
  [], ['opt-basics','opt-features','opt-pool','opt-ride','opt-machine','opt-inflatables'],
  ['games','opt-games','opt-seating','chairs'], ['area','name','tel','email','location','pin','notes']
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
  const bookings=state.bookings.filter(b=>b.date===date&&b.status!=='Cancelled'&&(except===undefined||b.id!==except));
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

function validDetails(data){
  if(!data.get('name')?.trim()||!data.get('location')?.trim()) return 'Enter a name and a party location.';
  const tel=data.get('tel')||'';
  if(!/^\+?[\d ().-]+$/.test(tel)||tel.replace(/\D/g,'').length<8||tel.replace(/\D/g,'').length>15) return 'Enter a valid phone number.';
  if(!Object.values(DELIVERY_AREAS).some(areas=>areas.includes(data.get('area')))) return 'Select a delivery area.';
  if(!readLocationPin(data.get('pin'))) return 'Drop a map pin or enter valid coordinates in Qatar.';
  return '';
}

const freshState = () => ({packages:clone(CATALOG),custom:clone(CUSTOM),bookings:[],blocks:[],daily:{}});
if(typeof module!=='undefined') module.exports={today,freshState,bookingQuote,bookingDetails,dataView,validDetails,availability,inventory,canRestore};
