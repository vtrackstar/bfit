// Fictional demo: origin-scoped durable storage, single browser writer via Web Locks.
export async function openCaptureOutbox(scope){
 if(typeof scope!=='string'||!/^[a-f0-9]{64}$/.test(scope)||!navigator.locks)throw Error('storage scope unavailable');
 const key='bfit-fixture-runner-outbox-v2:'+scope;
 let release,granted;
 const ready=new Promise(resolve=>granted=resolve),untilClosed=new Promise(resolve=>release=resolve);
 navigator.locks.request(key,{ifAvailable:true},async lock=>{granted(!!lock);if(lock)await untilClosed;}).catch(()=>granted(false));
 if(!await ready)throw Error('another tab owns capture queue');
 const valid=a=>Array.isArray(a)&&a.length<=100&&new Set(a.map(x=>x?.id)).size===a.length&&a.every((x,i)=>x&&x.scope===scope&&/^fixture-ui-[a-z0-9-]{1,48}$/.test(x.id)&&Number.isSafeInteger(x.base)&&x.base>=0&&x.event?.kind==='capture'&&Number.isSafeInteger(x.event.tick)&&x.event.tick>=0&&/^fixture-clock-[a-z0-9-]+$/.test(x.event.epoch)&&typeof x.event.checkpoint==='string'&&(i===0||x.base===a[i-1].base+1&&x.event.epoch===a[i-1].event.epoch&&x.event.tick>=a[i-1].event.tick));
 try{
  // Never guess the scope of legacy unscoped pending data.
  if(JSON.parse(sessionStorage.getItem('bfit-fixture-runner-outbox-v1')??'[]').length)throw Error('legacy captures need review');
  const read=()=>{const a=JSON.parse(localStorage.getItem(key)??'[]');if(!valid(a))throw Error('invalid pending captures');return a;};
  let active=true;
  const write=a=>{if(!active||!valid(a))throw Error('invalid queue');localStorage.setItem(key,JSON.stringify(a));};
  const queue=read();write(queue);
  window.addEventListener('pagehide',()=>{active=false;release();},{once:true});
  return {key,queue,write};
 }catch(e){release();throw e;}
}
