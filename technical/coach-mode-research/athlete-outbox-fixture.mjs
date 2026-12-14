// Fixture-only single pending command. No auto-send, no identity guessing,
// no cached account token. Same browser origin and reviewed scope required.
async function openScopedOutbox(scope,namespace,validate){
 if(typeof scope!=='string'||!/^[a-f0-9]{64}$/.test(scope)||!navigator.locks)throw Error('storage unavailable');
 const key=namespace+scope;
 let release,granted;
 const ready=new Promise(r=>granted=r),untilClosed=new Promise(r=>release=r);
 navigator.locks.request(key,{ifAvailable:true},async lock=>{granted(!!lock);if(lock)await untilClosed;}).catch(()=>granted(false));
 if(!await ready)throw Error('another tab owns queue');
 const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
 const valid=x=>x===null||exact(x,['scope','command'])&&x.scope===scope&&validate(x.command)&&JSON.stringify(x).length<=262144;
 try{
  let active=true;
  const read=()=>{const x=JSON.parse(localStorage.getItem(key)??'null');if(!valid(x))throw Error('invalid pending command');return x;};
  const write=x=>{if(!active||!valid(x))throw Error('invalid pending command');localStorage.setItem(key,JSON.stringify(x));if(JSON.stringify(read())!==JSON.stringify(x))throw Error('storage verification failed');};
  const pending=read();write(pending);
  window.addEventListener('pagehide',()=>{active=false;release();},{once:true});
  return {key,pending,write};
 }catch(e){release();throw e;}
}

const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
export function openAthleteOutbox(scope){
 return openScopedOutbox(scope,'bfit-fixture-athlete-outbox-v1:',c=>exact(c,['id','base','kind','events'])&&/^fixture-ui-[a-z0-9-]{1,48}$/.test(c.id)&&Number.isSafeInteger(c.base)&&c.base>=0&&['work','correction'].includes(c.kind)&&Array.isArray(c.events)&&c.events.length>0&&c.events.length<=100);
}
export function openPersonalOutbox(scope,epoch){
 const common=['id','epoch','expectedVersion','type'];
 const fields={create:['input','reviewDigest','saveTemplate'],start:['sessionId'],close:['sessionId','completion'],log:['sessionId','actual'],correct:['sessionId','actual']};
 return openScopedOutbox(scope,'bfit-fixture-personal-outbox-v1:',c=>c&&Object.hasOwn(fields,c.type)&&exact(c,[...common,...fields[c.type]])&&typeof c.id==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(c.id)&&c.epoch===epoch&&Number.isSafeInteger(epoch)&&epoch>0&&Number.isSafeInteger(c.expectedVersion)&&c.expectedVersion>=0);
}
