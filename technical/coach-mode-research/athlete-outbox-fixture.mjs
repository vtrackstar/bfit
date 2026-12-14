// Fixture-only single pending command. No auto-send, no identity guessing,
// no cached account token. Same browser origin and reviewed scope required.
export async function openAthleteOutbox(scope){
 if(typeof scope!=='string'||!/^[a-f0-9]{64}$/.test(scope)||!navigator.locks)throw Error('storage unavailable');
 const key='bfit-fixture-athlete-outbox-v1:'+scope;
 let release,granted;
 const ready=new Promise(r=>granted=r),untilClosed=new Promise(r=>release=r);
 navigator.locks.request(key,{ifAvailable:true},async lock=>{granted(!!lock);if(lock)await untilClosed;}).catch(()=>granted(false));
 if(!await ready)throw Error('another tab owns queue');
 const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
 const valid=x=>x===null||exact(x,['scope','command'])&&x.scope===scope&&exact(x.command,['id','base','kind','events'])&&/^fixture-ui-[a-z0-9-]{1,48}$/.test(x.command.id)&&Number.isSafeInteger(x.command.base)&&x.command.base>=0&&['work','correction'].includes(x.command.kind)&&Array.isArray(x.command.events)&&x.command.events.length>0&&x.command.events.length<=100&&JSON.stringify(x).length<=262144;
 try{
  let active=true;
  const read=()=>{const x=JSON.parse(localStorage.getItem(key)??'null');if(!valid(x))throw Error('invalid pending command');return x;};
  const write=x=>{if(!active||!valid(x))throw Error('invalid pending command');localStorage.setItem(key,JSON.stringify(x));if(JSON.stringify(read())!==JSON.stringify(x))throw Error('storage verification failed');};
  const pending=read();write(pending);
  window.addEventListener('pagehide',()=>{active=false;release();},{once:true});
  return {key,pending,write};
 }catch(e){release();throw e;}
}
