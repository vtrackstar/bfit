// Synthetic read-only source reconciliation. No provider calls, second ledger,
// durable state, admission, messaging or authority. Source readbacks are fixtures.
import {createCoachFixture} from "./coach-workflow.fixture.mjs";
const model=createCoachFixture(),id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const kinds=["agreement","payment","intake","obligations","capacity"];
const hold=reason=>({status:"review",reason,projection:null,canSend:false,canAutomaticallyAccept:false,releaseAdmission:false});
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const instant=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const min=x=>x===null||Number.isSafeInteger(x)&&x>=0&&x<=10080;
export function reconcileCoachSources(request,sources){
 try{
  if(!exact(request,["tenant","coach","asOf","readAt","maxAgeMs","expected"])||![request.tenant,request.coach].every(id)||!day(request.asOf)||!instant(request.readAt)||!Number.isSafeInteger(request.maxAgeMs)||request.maxAgeMs<0||request.maxAgeMs>3600000||!exact(request.expected,kinds)||!Object.values(request.expected).every(id)||!exact(sources,kinds))return hold("Invalid source request");
  for(const k of kinds){const s=sources[k];if(!exact(s,["tenant","coach","revision","observedAt","verified","coverage","rows"])||s.tenant!==request.tenant||s.coach!==request.coach||s.revision!==request.expected[k]||s.verified!==true||!instant(s.observedAt)||Date.parse(s.observedAt)>Date.parse(request.readAt)||Date.parse(request.readAt)-Date.parse(s.observedAt)>request.maxAgeMs||!["complete","partial"].includes(s.coverage)||!Array.isArray(s.rows)||s.rows.length>5000)return hold("Source unavailable or changed: "+k);}
  const index=(rows,key)=>{const m=new Map();for(const r of rows){if(!id(r?.[key])||m.has(r[key]))throw Error("duplicate source identifier");m.set(r[key],r);}return m;};
  const agreements=index(sources.agreement.rows,"client"),payments=index(sources.payment.rows,"client"),intakes=index(sources.intake.rows,"client"),tasks=index(sources.obligations.rows,"id");
  if(agreements.size>1000||[...payments.keys(),...intakes.keys()].some(k=>!agreements.has(k))||[...tasks.values()].some(t=>!agreements.has(t.client)))return hold("Unmatched source identity");
  const paymentIds=new Set(),formIds=new Set(),agreementIds=new Set();
  let complete=kinds.every(k=>sources[k].coverage==="complete");
  const clients=[];
  for(const [client,a] of agreements){
   if(!exact(a,["client","agreement","period","terms","tier","start","end","accepted","service","access"])||![a.agreement,a.period,a.terms].every(id)||agreementIds.has(a.agreement)||!["premium","elite"].includes(a.tier)||!day(a.start)||!day(a.end)||a.start>=a.end||typeof a.accepted!=="boolean"||!["active","ended","unknown"].includes(a.service)||!["clear","hold","unknown"].includes(a.access))return hold("Agreement needs review");
   agreementIds.add(a.agreement);
   const p=payments.get(client),f=intakes.get(client);
   const match=x=>x.agreement===a.agreement&&x.period===a.period&&x.terms===a.terms;
   if(p&&(!exact(p,["client","agreement","period","terms","receipt","verified","status"])||!match(p)||!id(p.receipt)||paymentIds.has(p.receipt)||typeof p.verified!=="boolean"||!["paid","unknown","disputed","refunded"].includes(p.status)))return hold("Payment evidence mismatch");
   if(f&&(!exact(f,["client","agreement","period","terms","response","accepted"])||!match(f)||!id(f.response)||formIds.has(f.response)||typeof f.accepted!=="boolean"))return hold("Intake evidence mismatch");
   if(p)paymentIds.add(p.receipt);if(f)formIds.add(f.response);
   if(!p||!f)complete=false;
   clients.push({id:client,tier:a.tier,period:a.service,start:a.start,end:a.end,verification:p?.verified===true?(p.status==="paid"?"verified":p.status):"unknown",accepted:a.accepted&&f?.accepted===true,terms:a.terms,access:a.access});
  }
  // Every obligation keeps its original terms/period binding. Missing source
  // evidence affects eligibility, not whether existing work is shown.
  const work=[];
  for(const t of tasks.values()){
   const a=agreements.get(t.client);
   if(!exact(t,["id","client","agreement","period","terms","kind","state","due","estimate","actual","revision","evidence","safety","origin"])||t.agreement!==a.agreement||t.period!==a.period||t.terms!==a.terms)return hold("Obligation source mismatch");
   const {agreement,period,terms,...row}=t;work.push(row);
  }
  if(sources.capacity.rows.length!==1)return hold("Capacity window needs review");
  const cap=sources.capacity.rows[0];
  if(!exact(cap,["asOf","available","buffer","otherCommitments","nonoverlapping"])||cap.asOf!==request.asOf||![cap.available,cap.buffer,cap.otherCommitments].every(min)||typeof cap.nonoverlapping!=="boolean")return hold("Capacity evidence invalid");
  if(!cap.nonoverlapping)complete=false;
  const projection=model.project({asOf:request.asOf,coverage:complete?"complete":"partial",available:cap.available,buffer:cap.buffer,otherCommitments:cap.otherCommitments,clients,tasks:work});
  return {status:"fictional-projection",projection,sourceRevisions:{...request.expected},canSend:false,canAutomaticallyAccept:false,releaseAdmission:false};
 }catch{return hold("Source reconciliation failed");}
}
