// Complex guidance registry; same transaction as the package. No workout credit.
import {timerStoreTransition} from './durable-guidance-timer-store.fixture.mjs';
import {viewTimer} from './durable-guidance-timer.fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
const keys=['tenant','subject','device','epoch'];
function target(p,i){const s=p?.packets.find(x=>x.sessionId===i.session);return s?.sequence.some(x=>x.lineId===i.line&&x.bout===i.bout)?s:null;}
function available(e,i,now){
 const p=e?.package,s=target(p,i);
 if(!s||p.packageId!==i.packet||p.sealed||p.conflict||e.dayPaused||e.clockHeld||e.lastObservedAt>p.downloadedAt+86400000||p.paused.includes(s.sessionId)||now<p.downloadedAt||now>p.downloadedAt+86400000)return false;
 const c=p.entries.map(x=>x.command).filter(x=>x.sessionId===i.session);
 return (s.wasStarted||c.some(x=>x.type==='start'))&&!c.some(x=>x.type==='close'||x.type==='record'&&x.lineId===i.line&&x.bout===i.bout);
}
export function reconcileComplexTimers(scope,registry,e,now){
 if(!Number.isSafeInteger(now)||now<0)throw Error('clock');
 if(registry===null)return [];
 if(!Array.isArray(registry)||registry.length>100)throw Error('registry');
 const seen=new Set(),next=copy(registry);
 for(const r of next){
  const i=r.timer?.identity;
  if(!i||!keys.every(k=>i[k]===scope[k])||!id(i.timer)||seen.has(i.timer)||typeof r.blocked!=='boolean'||i.packet!==e?.package?.packageId||!target(e.package,i))throw Error('timer identity');
  seen.add(i.timer);timerStoreTransition(i,r.timer,{type:'read'});
  const blocked=!available(e,i,now);
  if(blocked&&!r.blocked){
   if(!Number.isSafeInteger(r.timer.revision+1))throw Error('revision');
   r.timer={...r.timer,revision:r.timer.revision+1,...(r.timer.status==='running'?{status:'clock-review',anchor:null}:{})};
  }
  // An observed anomalous active clock must also be explicitly reviewed.
  if(!blocked&&r.timer.status==='running'&&viewTimer(r.timer,now).status==='clock-review'){
   r.timer=timerStoreTransition(i,r.timer,{type:'hold',revision:r.timer.revision,now});
  }
  r.blocked=blocked;
 }
 return next;
}
export function complexTimerAction(scope,registry,e,a,now){
 const next=reconcileComplexTimers(scope,registry,e,now),p=e?.package;
 if(!p||a.packageId!==p.packageId||!id(a.timerId))throw Error('stale package or timer');
 const r=next.find(x=>x.timer.identity.timer===a.timerId);
 if(a.type==='read')return {registry:next,result:r??null};
 if(a.type==='create'){
  if(r||next.length>=100)throw Error('timer exists or capacity');
  const identity={...scope,packet:p.packageId,session:a.sessionId,line:a.lineId,bout:a.bout,timer:a.timerId};
  if(!available(e,identity,now))throw Error('workout unavailable');
  const entry={timer:timerStoreTransition(identity,null,{type:'create',phases:a.phases}),blocked:false};
  next.push(entry);return {registry:next,result:copy(entry)};
 }
 if(!r||r.blocked)throw Error('timer unavailable');
 // No delete/recreate ABA; reset remains available. One running timer per package.
 if(!['start','pause','resume','reset','hold','review','next','finish'].includes(a.type))throw Error('timer action');
 if(['start','resume'].includes(a.type)&&next.some(x=>x!==r&&x.timer.status==='running'&&!x.blocked))throw Error('Pause other timer first');
 r.timer=timerStoreTransition(r.timer.identity,r.timer,{type:a.type,revision:a.revision,now});
 return {registry:next,result:copy(r)};
}
