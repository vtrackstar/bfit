// Read-only fictional cross-service owner queue; never reserves, consumes or purchases service.
import {createCoachFixture} from "./coach-workflow.fixture.mjs";
const m=createCoachFixture(),id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const allowed=["coaching","purchased-video","personalized-program"];
const fail=reason=>({ok:false,reason,canAutomaticallyAccept:false,canSend:false});
export function projectOwnerQueue(input,actor){
 try{
  if(!exact(input,["tenant","asOf","coverage","available","buffer","otherCommitments","sources"])||!id(input.tenant)||actor?.role!=="coach"||actor.verified!==true||actor.fresh!==true||actor.online!==true||actor.tenant!==input.tenant||!id(actor.actor)||!Array.isArray(actor.assignedClients)||!Array.isArray(input.sources)||input.sources.length>3)return fail("Owner queue unavailable");
  if(!["complete","partial"].includes(input.coverage))return fail("Unknown source coverage");
  const clients=[],tasks=[],clientMap=new Map(),taskIds=new Set(),obligations=new Set(),sourceKinds=new Set(),metadata=new Map();
  for(const src of input.sources){
   if(!exact(src,["kind","verified","coverage","clients","tasks"])||!allowed.includes(src.kind)||sourceKinds.has(src.kind)||src.verified!==true||!["complete","partial"].includes(src.coverage)||!Array.isArray(src.clients)||!Array.isArray(src.tasks))return fail("Source needs reconciliation");
   sourceKinds.add(src.kind);
   for(const c of src.clients){
    if(!actor.assignedClients.includes(c.id))return fail("Unassigned client");
    // Each service has its own authoritative eligibility. Do not merge two agreements just because the owner matches.
    if(!exact(c,["account","id","tier","period","start","end","verification","accepted","terms","access"])||!id(c.account)||clientMap.has(c.account))return fail("Service account conflict");
    const {account,...record}=c;clientMap.set(account,{owner:c.id,kind:src.kind});clients.push({...record,id:account});
   }
   for(const t of src.tasks){
    if(!exact(t,["obligation","id","account","kind","state","due","estimate","actual","revision","evidence","safety","origin"])||!id(t.obligation)||obligations.has(t.obligation)||taskIds.has(t.id)||!clientMap.has(t.account)||clientMap.get(t.account).kind!==src.kind)return fail("Duplicate or unmatched obligation");
    if(src.kind==="purchased-video"&&t.kind!=="video-review"&&t.kind!=="reconciliation"||src.kind==="personalized-program"&&t.kind!=="program-review"&&t.kind!=="reconciliation")return fail("Service origin mismatch");
    taskIds.add(t.id);obligations.add(t.obligation);const {account,obligation,...record}=t;tasks.push({...record,client:account});metadata.set(t.id,{source:src.kind,owner:clientMap.get(account).owner,obligation});
   }
  }
  const coverage=input.coverage==="complete"&&allowed.every(k=>sourceKinds.has(k))&&input.sources.every(x=>x.coverage==="complete")?"complete":"partial";
  const q=m.project({asOf:input.asOf,coverage,available:input.available,buffer:input.buffer,otherCommitments:input.otherCommitments,clients,tasks});
  return {ok:true,...q,counts:{...q.counts,activeServiceAccounts:q.counts.activeClients,activeClients:new Set(clients.filter(c=>c.period==="active"&&c.verification==="verified"&&c.accepted&&c.terms&&c.access==="clear"&&c.start&&c.end&&input.asOf>=c.start&&input.asOf<c.end).map(c=>clientMap.get(c.id).owner)).size},rows:q.rows.map(r=>({...r,...metadata.get(r.id)})),releaseAdmission:false};
 }catch{return fail("Invalid queue records");}
}
