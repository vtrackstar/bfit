// Pure synthetic multi-session reducer. No IndexedDB, network, UI, account authorization,
// or production allowlist change. Exactly one outer ordered journal across selected sessions.
import {previewComplexOfflineDay} from './complex-offline-preflight.fixture.mjs';
import {makeOfflinePacket,batchTransition} from './offline-workout-batch.fixture.mjs';
const clone=x=>JSON.parse(JSON.stringify(x));
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>=0;
const fail=m=>{throw Error(m);};
const scopeKeys=['tenant','subject','device','epoch'];
const sameScope=(a,b)=>exact(a,scopeKeys)&&scopeKeys.every(k=>a[k]===b[k]);
const serverScope=(a,b)=>exact(a,['tenant','subject','epoch'])&&['tenant','subject','epoch'].every(k=>a[k]===b[k]);
const fresh=p=>({packet:clone(p),commands:[],receipts:[],sealed:false,conflict:null,localPaused:false});
const maxCommands=p=>p.sequence.length+(p.wasStarted?0:1)+1;
function receiptOK(r,c,s){return exact(r,['status','scope','commandId','version'])&&['applied','replayed'].includes(r.status)&&serverScope(r.scope,s)&&r.commandId===c.id&&r.version===c.expectedVersion+1;}
function rejectionOK(r,c,s){return exact(r,['status','scope','commandId'])&&r.status==='rejected'&&serverScope(r.scope,s)&&r.commandId===c.id;}
function inspect(scope,x){
 if(!exact(scope,scopeKeys)||![scope.tenant,scope.subject,scope.device].every(id)||scope.epoch!==1||
 !exact(x,['format','packageId','scope','date','baseVersion','downloadedAt','packets','entries','paused','lastCaptureAt','sealed','receipts','conflict'])||
 x.format!==1||!id(x.packageId)||!sameScope(x.scope,scope)||!time(x.baseVersion)||!time(x.downloadedAt)||!time(x.downloadedAt+86400000)||
 !time(x.lastCaptureAt)||x.lastCaptureAt<x.downloadedAt||x.lastCaptureAt>x.downloadedAt+86400000||
 !Array.isArray(x.packets)||!x.packets.length||x.packets.length>8||!Array.isArray(x.entries)||x.entries.length>100||
 !Array.isArray(x.paused)||new Set(x.paused).size!==x.paused.length||typeof x.sealed!=='boolean'||!Array.isArray(x.receipts)||x.receipts.length>x.entries.length)fail('invalid package');
 const states=new Map();
 for(const p of x.packets){
  if(!sameScope(p.scope,scope)||p.date!==x.date||p.baseVersion!==x.baseVersion||p.downloadedAt!==x.downloadedAt||states.has(p.sessionId))fail('packet identity');
  const initial=fresh(p);batchTransition(scope,initial,{type:'read'});states.set(p.sessionId,initial);
 }
 const maximum=x.packets.reduce((n,p)=>n+maxCommands(p),0);
 if(maximum>100||x.baseVersion+maximum>1000||bytes(x.packets)>250000||x.entries.length>maximum||x.paused.some(s=>!states.has(s)))fail('package budget');
 let last=x.downloadedAt;const seen=new Set();
 for(const [i,e] of x.entries.entries()){
  if(!exact(e,['capturedAt','command'])||!time(e.capturedAt)||e.capturedAt<last||e.capturedAt>x.downloadedAt+86400000)fail('capture time');
  last=e.capturedAt;
  const c=e.command,old=states.get(c?.sessionId);
  if(!old||!id(c.id)||seen.has(c.id)||c.expectedVersion!==x.baseVersion+i||c.date!==x.date||c.epoch!==scope.epoch||bytes(c)>65536)fail('global command identity');
  seen.add(c.id);
  const {id:commandId,epoch,expectedVersion,type,date,sessionId,...fields}=c;
  // Validate the per-session projection using its existing reducer; temporary local
  // versions are NOT transmitted. The original global command is retained unchanged.
  const next=batchTransition(scope,old,{type:'append',kind:type,id:commandId,fields,now:e.capturedAt});
  states.set(sessionId,next);
 }
 if(last!==x.lastCaptureAt)fail('capture watermark');
 if(!x.sealed&&(x.receipts.length||x.conflict!==null))fail('unsealed receipts');
 for(const [i,r] of x.receipts.entries())if(!receiptOK(r,x.entries[i].command,scope))fail('receipt order');
 if(x.conflict!==null&&(!x.entries[x.receipts.length]||!rejectionOK(x.conflict,x.entries[x.receipts.length].command,scope)))fail('conflict identity');
 if(bytes(x)>500000)fail('package byte budget');
 return states;
}
export function prepareComplexPackage({scope,report,sessionIds,now,packageId}){
 if(!id(packageId))fail('package id');
 const preview=previewComplexOfflineDay({scope,report,sessionIds,now});
 const x={format:1,packageId,scope:clone(scope),date:preview.date,baseVersion:preview.sourceVersion,downloadedAt:now,
 packets:preview.rows.map(r=>makeOfflinePacket(scope,report,r.sessionId,now)),entries:[],paused:[],lastCaptureAt:now,sealed:false,receipts:[],conflict:null};
 inspect(scope,x);return x;
}
export function complexTransition(scope,current,action){
 const states=inspect(scope,current),x=clone(current);
 if(action.type==='read')return x;
 if(action.packageId!==x.packageId)fail('stale package');
 if(action.type==='append'){
  const {sessionId,kind,id:commandId,fields,now}=action;
  if(x.sealed||!states.has(sessionId)||!time(now)||now<x.lastCaptureAt||now>x.downloadedAt+86400000||!id(commandId)||x.entries.some(e=>e.command.id===commandId)||!fields||typeof fields!=='object'||Array.isArray(fields)||['id','epoch','expectedVersion','type','date','sessionId'].some(k=>Object.hasOwn(fields,k)))fail('capture denied');
  if(x.paused.includes(sessionId)&&(kind==='start'||kind==='record'&&fields.status!=='skipped'))fail('session paused');
  const command={id:commandId,epoch:scope.epoch,expectedVersion:x.baseVersion+x.entries.length,type:kind,date:x.date,sessionId,...clone(fields)};
  x.entries.push({capturedAt:now,command});x.lastCaptureAt=now;
 }else if(action.type==='pause'||action.type==='resume'){
  if(x.sealed||!states.has(action.sessionId))fail('session unavailable');
  if(action.type==='pause'){if(!x.paused.includes(action.sessionId))x.paused.push(action.sessionId);}
  else{if(action.confirmed!==true||!x.paused.includes(action.sessionId))fail('confirm resume');x.paused=x.paused.filter(s=>s!==action.sessionId);}
 }else if(action.type==='seal'){
  if(!x.entries.length||action.confirmed!==true)fail('confirm sync');x.sealed=true;
 }else if(action.type==='receipt'||action.type==='conflict'){
  const c=x.entries[x.receipts.length]?.command;
  if(!x.sealed||x.conflict!==null||!c)fail('no pending receipt');
  if(action.type==='receipt'){if(!receiptOK(action.receipt,c,scope))fail('receipt order');x.receipts.push(clone(action.receipt));}
  else{if(!rejectionOK(action.receipt,c,scope))fail('conflict order');x.conflict=clone(action.receipt);}
 }else if(action.type==='clear'){
  const r=action.report;
  if(!x.sealed||!x.entries.length||x.conflict!==null||x.receipts.length!==x.entries.length||r?.status!=='fixture-workspace-report'||!serverScope(r.scope,scope)||r.day?.date!==x.date||!time(r.version)||r.version<x.baseVersion+x.entries.length)fail('unverified readback');
  return null;
 }else if(action.type==='discard-empty'){
  if(x.entries.length||x.sealed||action.confirmed!==true)fail('pending work retained');
  return null;
 }else fail('unknown action');
 inspect(scope,x);return x;
}
export function complexSummary(scope,current){
 const states=inspect(scope,current);
 return {packageId:current.packageId,confirmedCommands:current.receipts.length,pendingCommands:current.entries.length-current.receipts.length,conflict:current.conflict!==null,
 sessions:[...states].map(([sessionId,s])=>({sessionId,started:s.packet.wasStarted||s.commands.some(c=>c.type==='start'),closed:s.commands.some(c=>c.type==='close'),paused:current.paused.includes(sessionId),recorded:s.commands.filter(c=>c.type==='record').length,prescribed:s.packet.sequence.length}))};
}
