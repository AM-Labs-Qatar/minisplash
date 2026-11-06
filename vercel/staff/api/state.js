const {staffAccess}=require('../lib/auth.cjs');
const {today,freshState,bookingQuote,dataView,validDetails,availability,inventory,canRestore}=require('../lib/domain.cjs');
const filename='minisplash-state.json';
const customer='https://minisplash-customer.vercel.app';
const staff='https://minisplash-staff.vercel.app';
const knownDate=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const failure=(status,message)=>Object.assign(new Error(message),{status});
const publicState=state=>({...state,bookings:state.bookings.filter(b=>b.status!=='Cancelled').map(({date,items})=>({date,items}))});
const blockedDay=(state,date)=>({closed:state.blocks.some(item=>item.date===date),packages:state.daily[date]?.packages||[],items:state.daily[date]?.items||[]});

async function load(blob){
  const result=await blob.get(filename,{access:'private',useCache:false});
  return result?{state:await new Response(result.stream).json(),etag:result.blob.etag}:{state:freshState(),etag:null};
}

function order(state,input){
  const {id,packageId,date,draft,total}=input;
  if(typeof id!=='string'||!/^MS-[A-F0-9]{10}$/.test(id)||!knownDate(date)||!draft||typeof draft!=='object'||Array.isArray(draft)||
     !Object.values(draft).every(v=>Array.isArray(v)&&v.length<=20&&v.every(s=>typeof s==='string'&&s.length<=600))) throw failure(400,'Invalid booking request.');
  const duplicate=state.bookings.find(b=>b.id===id);
  if(duplicate) return {id:duplicate.id,packageName:duplicate.packageName,date:duplicate.date,quote:duplicate.quote,payment:duplicate.payment};
  const pkg=state.packages.find(p=>p.id===packageId);
  if(!pkg||availability(state,date)!=='Available') throw failure(409,'That date or package is no longer available.');
  const issue=validDetails(dataView(draft));
  const result=bookingQuote(pkg,state,draft,date);
  if(issue||result.errors.length) throw failure(409,issue||result.errors.join(' '));
  if(total!==result.total) throw failure(409,'The total changed. Go back to review your booking.');
  const fields=Object.fromEntries(['name','tel','email','location','notes'].map(key=>[key,String(draft[key]?.[0]||'').trim()]));
  const receipt={id,packageName:pkg.name,date,quote:result.total,payment:'Simulated'};
  state.bookings.push({...receipt,packageId,status:'Requested',lines:result.lines,chosen:result.chosen,items:result.items,...fields});
  return receipt;
}

function changeAvailability(state,input){
  if(!Array.isArray(input.changes)||!input.changes.length||input.changes.length>90) throw failure(400,'No valid availability changes.');
  const items=new Set(inventory(state).map(item=>item.id));
  const packages=new Set(state.packages.map(item=>item.id));
  for(const {date,before,after} of input.changes){
    if(!knownDate(date)||date<today()||typeof after?.closed!=='boolean'||!Array.isArray(after.items)||!after.items.every(id=>items.has(id))||
      !Array.isArray(after.packages)||!after.packages.every(id=>packages.has(id))) throw failure(400,'Invalid availability changes.');
    if(JSON.stringify(blockedDay(state,date))!==JSON.stringify(before)) throw failure(409,'Another staff member changed this date. Refresh and review before saving.');
    state.blocks=state.blocks.filter(b=>b.date!==date);
    if(after.closed) state.blocks.push({date});
    if(after.items.length||after.packages.length) state.daily[date]={items:[...new Set(after.items)],packages:[...new Set(after.packages)]};
    else delete state.daily[date];
  }
}

function changeAdmin(state,input,etag){
  if(input.etag!==etag) throw failure(409,'The dashboard changed. Refresh before saving again.');
  const updated=input.state;
  if(!updated||!Array.isArray(updated.packages)||!updated.custom||!Array.isArray(updated.bookings)) throw failure(400,'Invalid dashboard update.');
  for(const booking of state.bookings){
    const next=updated.bookings.find(b=>b.id===booking.id)?.status;
    if(!['Requested','Confirmed','Completed','Cancelled'].includes(next)) throw failure(400,'Invalid booking status.');
    if(booking.status==='Cancelled'&&next!=='Cancelled'&&!canRestore(state,booking)) throw failure(409,'The items for that booking are no longer available.');
    booking.status=next;
  }
  state.packages=updated.packages;
  state.custom=updated.custom;
}

module.exports=async function stateHandler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vary','Origin');
  const origin=req.headers.origin;
  const mode=req.query?.mode;
  if(origin===customer){
    res.setHeader('Access-Control-Allow-Origin',customer);
    res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
  }
  if(req.method==='OPTIONS'){res.statusCode=origin===customer?204:403;return res.end();}
  const admin=mode==='staff';
  if(admin&&!staffAccess(req,res)) return;
  try {
    if(!['GET','POST'].includes(req.method)) throw failure(405,'Unsupported request.');
    if(req.method==='POST'&&((admin?origin!==staff:origin!==customer)||!/^application\/json\b/i.test(req.headers['content-type']||''))) throw failure(403,'This request is not allowed.');
    if(!process.env.BLOB_READ_WRITE_TOKEN) throw failure(503,'Shared storage is unavailable.');
    const blob=await import('@vercel/blob');
    if(req.method==='GET'){
      const {state,etag}=await load(blob);
      return res.json({state:admin?state:publicState(state),etag:admin?etag:undefined});
    }
    const input=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!input||JSON.stringify(input).length>300000) throw failure(400,'Invalid request body.');
    for(let retry=0;retry<4;retry++){
      const {state,etag}=await load(blob);
      let receipt;
      if(!admin) receipt=order(state,input);
      else if(input.action==='availability') changeAvailability(state,input);
      else if(input.action==='admin') changeAdmin(state,input,etag);
      else throw failure(400,'Unknown update.');
      try {
        const saved=await blob.put(filename,JSON.stringify(state),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:Boolean(etag),...(etag?{ifMatch:etag}:{})});
        return res.json({state:admin?state:publicState(state),etag:admin?saved.etag:undefined,receipt});
      } catch(error){
        if(error.name!=='BlobPreconditionFailedError'&&!( !etag && /already exists/i.test(error.message))) throw error;
      }
    }
    throw failure(409,'The calendar changed. Try again.');
  } catch(error){
    res.statusCode=error.status||503;
    return res.json({error:error.status?error.message:'The shared service is temporarily unavailable. Please try again.'});
  }
};
