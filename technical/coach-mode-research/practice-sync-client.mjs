// Scoped snapshot polling; no global station revision, no automatic command replay.
export function watchSnapshot({url,blocked,snapshot,accept,connection,interval=1500}){
 let running=false,stopped=false;
 async function poll(){
  if(stopped||running||document.visibilityState==='hidden'||blocked())return;
  running=true;const before=snapshot();
  try{
   const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(5000)});
   if(!r.ok){if(r.status===409||r.status===403){connection('Access unavailable — refresh or check permissions.');return;}throw Error();}
   const value=await r.json();
   if(!blocked()&&snapshot()===before){accept(value);connection('Connected · '+new Date().toLocaleTimeString());}
  }catch{connection('Disconnected · last confirmed view retained.');}
  finally{running=false;}
 }
 const timer=setInterval(poll,interval);window.addEventListener('online',poll);document.addEventListener('visibilitychange',poll);
 return ()=>{stopped=true;clearInterval(timer);window.removeEventListener('online',poll);document.removeEventListener('visibilitychange',poll);};
}
