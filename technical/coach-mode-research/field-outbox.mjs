// Fictional field station: one immutable pending command per principal/station.
// No cached roster, automatic rebase, or unsupervised replay.
export async function openFieldOutbox(scope){
 if(typeof scope!=='string'||!/^[a-f0-9]{64}$/.test(scope)||!navigator.locks)throw Error('storage unavailable');
 const key='bfit-fixture-field-outbox-v1:'+scope;
 let release,granted;
 const ready=new Promise(resolve=>granted=resolve),untilClosed=new Promise(resolve=>release=resolve);
 navigator.locks.request(key,{ifAvailable:true},async lock=>{granted(!!lock);if(lock)await untilClosed;}).catch(()=>granted(false));
 if(!await ready)throw Error('another tab owns field queue');
 const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const rev=x=>Number.isSafeInteger(x)&&x>=0;
 const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
 function valid(x){
  if(x===null)return true;
  if(!x||x.scope!==scope||!id(x.id)||!x.id.startsWith('fixture-ui-')||!rev(x.queueBase)||Object.hasOwn(x,'generation')&&!rev(x.generation))return false;
  const common=['scope','id','kind','queueBase',...(Object.hasOwn(x,'generation')?['generation']:[])];
  if(x.kind==='record')return exact(x,[...common,'slot','fieldBase','state','value'])&&id(x.slot)&&rev(x.fieldBase)&&['valid','completed','pass','foul','unmeasured'].includes(x.state)&&(x.state==='valid'?typeof x.value==='number'&&Number.isFinite(x.value)&&x.value>=0&&x.value<=1000000:x.value===null);
  if(['call','return'].includes(x.kind))return exact(x,[...common,'slot'])&&id(x.slot);
  if(x.kind==='move')return exact(x,[...common,'slot','before'])&&id(x.slot)&&(x.before===null||id(x.before));
  if(x.kind==='availability')return exact(x,[...common,'athlete','away'])&&id(x.athlete)&&typeof x.away==='boolean';
  return false;
 }
 try{
  let active=true;
  const read=()=>{const x=JSON.parse(localStorage.getItem(key)??'null');if(!valid(x))throw Error('invalid pending action');return x;};
  const write=x=>{if(!active||!valid(x))throw Error('invalid pending action');localStorage.setItem(key,JSON.stringify(x));};
  const pending=read();write(pending);
  window.addEventListener('pagehide',()=>{active=false;release();},{once:true});
  return {key,pending,write};
 }catch(e){release();throw e;}
}
