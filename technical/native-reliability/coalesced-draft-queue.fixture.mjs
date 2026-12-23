// Coalesced automatic unfinished-form preservation. No implicit workout, award or safety resolution.
// Timer/snapshot and async persist dependencies are injectable for deterministic tests.
export function createDraftQueue({capture,persist,canSave,onState=()=>{},schedule=(f,ms)=>setTimeout(f,ms),cancel=id=>clearTimeout(id),delay=700}){
 let timer=null,pending=null,inFlight=null,held=false,closed=false;
 const emit=state=>onState(state);
 function clear(){if(timer!==null)cancel(timer);timer=null;}
 function arm(){clear();if(!held&&!closed&&pending!==null&&!inFlight)timer=schedule(()=>{timer=null;void flush();},delay);}
 function changed(){if(held||closed)return;pending=structuredClone(capture());emit("unsaved");arm();}
 async function flush(){
  clear();if(held||closed)return false;if(inFlight){await inFlight;return !held&&pending===null;}
  if(pending===null)return true;
  if(!canSave()){held=true;emit("review");return false;}
  const next=pending;pending=null;emit("saving");
  const job=(async()=>{try{if(await persist(next)!==true)throw Error("Draft not confirmed");if(!held&&!closed)emit(pending===null?"saved":"unsaved");return !held&&!closed;}catch{held=true;pending=pending??next;emit("review");return false;}})();
  inFlight=job;try{return await job;}finally{inFlight=null;arm();}
 }
 // Explicit final submit: drain pending entries first, block if no confirmation. Do not replay a failed save.
 async function drain(){clear();if(inFlight)await inFlight;while(!held&&pending!==null){if(!await flush())return false;}return !held&&!closed;}
 function stop(){clear();held=true;emit("review");} // Safety or conflict; retain last unsaved capture for review.
 function dispose(){clear();closed=true;} // Closing before acknowledgement is not a guarantee of persistence.
 return Object.freeze({changed,flush,drain,stop,dispose,inspect:()=>({held,closed,pending:pending!==null,saving:inFlight!==null})});
}
