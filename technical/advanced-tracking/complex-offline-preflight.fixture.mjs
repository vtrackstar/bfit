// Read-only fictional multi-session admission preview. Does NOT reserve storage, authorize
// logging, change the single-session allowlist, or generate executable replay commands.
import {makeOfflinePacket,batchTransition} from './offline-workout-batch.fixture.mjs';
const fail=m=>{throw Error(m);};
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
export function previewComplexOfflineDay({scope,report,sessionIds,now}){
 if(!Array.isArray(sessionIds)||sessionIds.length<1||sessionIds.length>8||!sessionIds.every(id)||new Set(sessionIds).size!==sessionIds.length)fail('select distinct sessions');
 const sessions=report?.day?.workout?.sessions;
 if(!Array.isArray(sessions)||sessions.some(s=>!id(s?.id))||new Set(sessions.map(s=>s.id)).size!==sessions.length)fail('ambiguous source identity');
 const selected=new Set(sessionIds),ordered=sessions.filter(s=>selected.has(s.id));
 if(ordered.length!==selected.size)fail('missing session');
 const packets=ordered.map(s=>{
  const packet=makeOfflinePacket(scope,report,s.id,now);
  // Reuse the current batch reducer's validation. Never broaden its eligibility.
  batchTransition(scope,{packet,commands:[],receipts:[],sealed:false,conflict:null,localPaused:false},{type:'read'});
  return packet;
 });
 const rows=packets.map(p=>({
  sessionId:p.sessionId,title:p.title,wasStarted:p.wasStarted,
  bouts:p.sequence.length,
  maxCommands:p.sequence.length+(p.wasStarted?0:1)+1,
  targets:p.sequence.map(t=>({sessionId:p.sessionId,lineId:t.lineId,bout:t.bout,round:t.round,
    fields:p.lines.find(l=>l.id===t.lineId).fields.filter(f=>!(p.lines.find(l=>l.id===t.lineId).omitLastRest&&t.bout===p.lines.find(l=>l.id===t.lineId).bouts&&f.key==='rest')).map(f=>({key:f.key,unit:f.unit,required:f.required}))}))
 }));
 const maximumCommands=rows.reduce((n,r)=>n+r.maxCommands,0);
 if(maximumCommands>100||report.version+maximumCommands>1000)fail('combined command budget');
 const packetBytes=bytes(packets);
 if(packetBytes>250000)fail('combined prescription budget');
 return {format:1,status:'preview-only',date:report.day.date,sourceVersion:report.version,
  preparedAt:now,expiresAt:now+86400000,maximumCommands,packetBytes,rows};
}
