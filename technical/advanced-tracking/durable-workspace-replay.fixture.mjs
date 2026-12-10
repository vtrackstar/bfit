// Deterministic full-domain replay of explicitly saved fictional workspace actions. No client-supplied state or scope authority.
import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
import {createPerformance} from "./reviewed-performance.fixture.mjs";
export function replayWorkspace({scope,history,command=null,readDate=null}={},factories={author:createAuthor,execution:createFixtureExecution,performance:createPerformance}){
 const deny=reason=>({status:"review",reason}),copy=x=>JSON.parse(JSON.stringify(x));
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
 const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const keys={setup:["plan"],"save-day":["date","raw"],"copy-days":["dates","offset"],"review-day":["date","resolutions"],"assign-day":["date","rows","confirmed"],"revise-day":["date","priorRevision","raw","resolutions","rows","confirmed"],start:["date","sessionId"],record:["date","sessionId","lineId","bout","status","values","correctionId"],"save-result-draft":["date","sessionId","lineId","bout","status","values","correctionId"],"discard-result-draft":["date","sessionId","lineId","bout"],adjust:["date","sessionId","lineId","bout","reason","raw","reviewRow","confirmed"],close:["date","sessionId","completion"],benchmark:["attemptId","conditions","confirmed"],recovery:["date","values"],pause:["date"],resume:["date","confirmed"]};
 if(!exact(scope,["tenant","subject","epoch"])||!id(scope.tenant)||!id(scope.subject)||scope.epoch!==1||!Array.isArray(history)||history.length>1000||command!==null&&history.length>=1000)return deny("Invalid workspace journal.");
 try{
  const grant={...scope,actor:scope.subject,active:true,scope:"fixture-self-log"},author=factories.author(),engine=factories.execution(author,grant),perf=factories.performance(engine,{tenant:scope.tenant,subject:scope.subject});
  const recovery=new Map(),paused=new Set(),drafts=new Map(),seen=new Set();let version=0;
  const activeDate=date=>iso(date)&&!!author.preview(date).ok;
  const assigned=date=>!!engine.view(date).sessions?.length;
  const session=(date,id)=>engine.view(date).sessions?.find(s=>s.id===id);
  const draftKey=c=>JSON.stringify([c.sessionId,c.lineId,c.bout]);
  const applied=r=>r?.status==="fixture-applied";
  const fieldCheck=c=>{
   const s=session(c.date,c.sessionId),l=s?.lines.find(l=>l.id===c.lineId);
   if(!l||!Number.isSafeInteger(c.bout)||c.bout<1||c.bout>l.bouts||!["completed","partial","skipped","invalid"].includes(c.status)||!c.values||typeof c.values!=="object"||Array.isArray(c.values))return false;
   const fields=l.loggingFields.filter(f=>!(l.context.kind==="endurance"&&l.context.finalRecovery===false&&c.bout===l.bouts&&f.key==="rest"));
   return Object.keys(c.values).every(k=>fields.some(f=>f.key===k))&&(l.attempts.find(a=>a.bout===c.bout)?.id??null)===c.correctionId;
  };
  function apply(c){
   if(!c||!Object.hasOwn(keys,c.type)||!exact(c,["id","epoch","expectedVersion","type",...keys[c.type]])||!id(c.id)||seen.has(c.id)||c.epoch!==scope.epoch||c.expectedVersion!==version)return false;
   if(Object.hasOwn(c,"date")&&!activeDate(c.date))return false;
   let ok=false;
   switch(c.type){
    case "setup":ok=author.setup(c.plan).ok;break;
    case "save-day":ok=!assigned(c.date)&&author.save({localDate:c.date,raw:c.raw,expectedVersion:author.view().version}).ok;break;
    case "copy-days":ok=author.copyDays({sourceDates:c.dates,offsetDays:c.offset,expectedVersion:author.view().version}).ok;break;
    case "review-day":{const p=author.preview(c.date);ok=!assigned(c.date)&&author.review({localDate:c.date,expectedVersion:p.version,dayRevision:p.dayRevision,raw:p.raw,confirmed:true,resolutions:c.resolutions}).ok;break;}
    case "assign-day":{if(c.confirmed!==true||paused.has(c.date))break;const p=engine.prepare({date:c.date,reviewRows:c.rows});ok=p.status==="fixture-executable-preview"&&engine.admit({date:c.date,token:p.token,confirmed:true}).status==="fixture-assigned";break;}
    case "revise-day":{
     const old=author.preview(c.date),existing=engine.view(c.date).sessions;
     if(c.confirmed!==true||paused.has(c.date)||!existing?.length||old.dayRevision!==c.priorRevision||existing.some(s=>s.status.lifecycle!=="scheduled")||[...drafts.values()].some(d=>d.date===c.date)||c.raw===old.raw)break;
     // Replay is ephemeral; a rejected semantic action cannot commit intermediate author or ledger changes.
     if(!author.save({localDate:c.date,raw:c.raw,expectedVersion:author.view().version}).ok)break;
     const p=author.preview(c.date);
     if(!author.review({localDate:c.date,expectedVersion:p.version,dayRevision:p.dayRevision,raw:p.raw,confirmed:true,resolutions:c.resolutions}).ok)break;
     const proposal=engine.prepare({date:c.date,reviewRows:c.rows,replaceRevision:c.priorRevision});
     ok=proposal.status==="fixture-executable-preview"&&engine.admitRevision({date:c.date,token:proposal.token,confirmed:true}).status==="fixture-revised";break;
    }
    case "start":ok=!!session(c.date,c.sessionId)&&!paused.has(c.date)&&applied(engine.command("start",{sessionId:c.sessionId}));break;
    case "save-result-draft":{
     const s=session(c.date,c.sessionId);
     if(!fieldCheck(c)||(!["started","closed"].includes(s.status.lifecycle))||s.status.lifecycle==="closed"&&c.correctionId===null||Object.values(c.values).some(v=>typeof v!=="string"||v.length>32)||drafts.size>=1000&&!drafts.has(draftKey(c)))break;
     drafts.set(draftKey(c),copy({date:c.date,sessionId:c.sessionId,lineId:c.lineId,bout:c.bout,status:c.status,values:c.values,correctionId:c.correctionId}));ok=true;break;
    }
    case "discard-result-draft":{const d=drafts.get(draftKey(c));if(d?.date!==c.date)break;drafts.delete(draftKey(c));ok=true;break;}
    case "record":{
     if(!fieldCheck(c)||paused.has(c.date)&&c.correctionId===null&&c.status!=="skipped")break;
     ok=applied(engine.record({date:c.date,sessionId:c.sessionId,lineId:c.lineId,bout:c.bout,status:c.status,values:c.values,correctionId:c.correctionId}));if(ok)drafts.delete(draftKey(c));break;
    }
    case "adjust":{
     if(c.confirmed!==true||paused.has(c.date)||c.reason==="substitution"&&drafts.has(draftKey(c)))break;
     const p=engine.prepareAdjustment({date:c.date,sessionId:c.sessionId,lineId:c.lineId,bout:c.bout,reason:c.reason,...(c.reason==="extra-set"&&c.raw===null&&c.reviewRow===null?{}:{raw:c.raw,reviewRow:c.reviewRow})});
     ok=p.status==="fixture-adjustment-preview"&&applied(engine.admitAdjustment({sessionId:c.sessionId,token:p.token,confirmed:true}));break;
    }
    case "close":ok=!!session(c.date,c.sessionId)&&![...drafts.values()].some(d=>d.sessionId===c.sessionId)&&applied(engine.command("close",{sessionId:c.sessionId,completion:c.completion}));break;
    case "benchmark":ok=perf.review({attemptId:c.attemptId,conditions:c.conditions,confirmed:c.confirmed}).status==="fixture-reviewed";break;
    case "recovery":{
     const v=c.values;if(!exact(v,["sleep","fatigue","soreness"])||!(v.sleep===null||typeof v.sleep==="number"&&Number.isFinite(v.sleep)&&v.sleep>=0&&v.sleep<=24)||![v.fatigue,v.soreness].every(x=>x===null||Number.isInteger(x)&&x>=1&&x<=5)||Object.values(v).every(x=>x===null))break;
     recovery.set(c.date,{...copy(v),revision:(recovery.get(c.date)?.revision??0)+1});ok=true;break;
    }
    case "pause":paused.add(c.date);ok=true;break;
    case "resume":if(c.confirmed===true&&paused.has(c.date)){paused.delete(c.date);ok=true;}break;
   }
   if(ok){seen.add(c.id);version++;}return ok;
  }
  for(const c of history)if(!apply(c))return deny("Stored workspace command rejected at version "+version+".");
  if(command!==null)return apply(command)?{status:"fixture-validated",version}:deny("Workspace command rejected.");
  if(readDate!==null&&!activeDate(readDate))return deny("Date outside program.");
  const view={status:"fixture-workspace-report",version,scope:copy(scope),program:author.view(),ledger:engine.report(),performance:perf.report(),paused:[...paused].sort(),recovery:[...recovery.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date,...values})),drafts:[...drafts.values()],day:readDate===null?null:{date:readDate,source:author.preview(readDate),workout:engine.view(readDate),workload:engine.workload(readDate),priorRevisions:engine.revisions(readDate)},trainingAuthorized:false};
  return copy(view);
 }catch{return deny("Workspace history needs review.");}
}
