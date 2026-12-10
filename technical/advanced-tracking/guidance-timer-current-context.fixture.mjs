// Synthetic, pure guard. Caller must supply a fresh batch inside the same ownership
// transaction before adoption. No network, persistence, training credit or clearance.
import {bindDownloadedTimer} from './guidance-timer-workout-binding.fixture.mjs';
import {timerStoreTransition} from './durable-guidance-timer-store.fixture.mjs';
import {viewTimer} from './durable-guidance-timer.fixture.mjs';
const identityKeys=['tenant','subject','device','epoch','packet','session','line','bout','timer'];
const same=(a,b)=>identityKeys.every(k=>a?.[k]===b?.[k]);
export function currentTimerContext({scope,batch,timer,now}){
 try {
  const i=timer?.identity;
  const validated=timerStoreTransition(i,timer,{type:'read'});
  if(!validated)throw Error('missing timer');
  const bound=bindDownloadedTimer({scope,batch,sessionId:i.session,lineId:i.line,bout:i.bout,timerId:i.timer,phases:validated.phases,now});
  if(!same(bound.identity,i))throw Error('packet changed');
  return {status:'available',view:viewTimer(validated,now)};
 } catch {return {status:'blocked',view:null};}
}
export function applyCurrentTimer({scope,batch,timer,action}){
 if(!action||!['start','pause','resume','reset','hold','review','next','finish'].includes(action.type))throw Error('unsupported action');
 if(currentTimerContext({scope,batch,timer,now:action.now}).status!=='available')throw Error('workout context unavailable');
 return timerStoreTransition(timer.identity,timer,action);
}
// Invoke during the blocking batch transition, atomically with that transition.
// Do not guess active time after a safety interruption or packet loss.
export function suspendBlockedTimer({scope,batch,timer,now,revision}){
 if(!['tenant','subject','device','epoch'].every(k=>scope?.[k]===timer?.identity?.[k]))throw Error('scope mismatch');
 if(!Number.isSafeInteger(now)||now<0)throw Error('clock');
 const t=timerStoreTransition(timer.identity,timer,{type:'read'});
 if(t.revision!==revision||!Number.isSafeInteger(t.revision+1))throw Error('stale timer');
 if(currentTimerContext({scope,batch,timer:t,now}).status!=='blocked')throw Error('context still available');
 if(t.status!=='running')throw Error('no running timer');
 return {...t,status:'clock-review',anchor:null,revision:t.revision+1};
}
