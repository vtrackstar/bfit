// Additional isolated source adapter for multiple observed service periods.
// Reuses existing reconciliation and workload projection. No persistent ledger.
import {reconcileCoachSources} from "./coach-source-reconciliation.fixture.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const fail=reason=>({status:"review",reason,projection:null,canSend:false,canAutomaticallyAccept:false,releaseAdmission:false});
export function reconcileCoachPeriods(request,sources){
 try{
  const rows=sources?.agreement?.rows;
  if(!Array.isArray(rows)||rows.length>1000)return fail("Period inventory needs review");
  const periods=new Map(),owners=new Map(),clients=new Map();
  for(const a of rows){
   if(!a||![a.client,a.agreement,a.period,a.terms].every(id)||periods.has(a.period)||!day(a.start)||!day(a.end)||a.start>=a.end)return fail("Period identity invalid");
   if(owners.has(a.agreement)&&owners.get(a.agreement)!==a.client)return fail("Agreement owner changed");
   owners.set(a.agreement,a.client);periods.set(a.period,a);
   if(!clients.has(a.client))clients.set(a.client,[]);
   clients.get(a.client).push(a);
  }
  for(const windows of clients.values()){
   windows.sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
   for(let i=1;i<windows.length;i++)if(windows[i].start<windows[i-1].end)return fail("Overlapping service periods need review");
  }
  // Synthetic projection identities are service periods, never customer IDs.
  // Validate the original binding before remapping. Do not select the newest
  // agreement or infer that old terms/payment cover a later service period.
  const transformed={...sources};
  for(const k of ["agreement","payment","intake","obligations"]){
   if(!Array.isArray(sources[k]?.rows)||sources[k].rows.length>5000)return fail("Period source unavailable");
   transformed[k]={...sources[k],rows:sources[k].rows.map(r=>{
    const a=periods.get(r?.period);
    if(!a||r.client!==a.client||r.agreement!==a.agreement||r.terms!==a.terms)throw Error("Period source mismatch");
    return {...r,client:a.period,agreement:a.period};
   })};
  }
  const q=reconcileCoachSources(request,transformed);
  if(q.status!=="fictional-projection")return q;
  // Nonoverlapping intervals guarantee at most one eligible period per client.
  // Restore source identity and explicit historical period on every open item.
  return {...q,projection:{...q.projection,rows:q.projection.rows.map(r=>{
   const a=periods.get(r.client);
   return {...r,client:a.client,agreement:a.agreement,period:a.period,terms:a.terms};
  }),counts:{...q.projection.counts,observedClients:clients.size,observedPeriods:periods.size}}};
 }catch{return fail("Period reconciliation failed");}
}
