import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {gzipSync,brotliCompressSync} from "node:zlib";
import {reconcileCoachSources} from "./coach-source-reconciliation.fixture.mjs";
const kinds=["agreement","payment","intake","obligations","capacity"],asOf="2026-12-08",readAt="2026-12-08T14:00:00.000Z",observedAt="2026-12-08T13:59:00.000Z";
const req={tenant:"fixture-tenant",coach:"fixture-coach",asOf,readAt,maxAgeMs:120000,expected:Object.fromEntries(kinds.map(k=>[k,"fixture-rev-"+k]))};
function make(n){
 const rows=Object.fromEntries(kinds.map(k=>[k,[]]));
 for(let i=0;i<n;i++){
  const b={client:"fixture-client-"+i,agreement:"fixture-agreement-"+i,period:"fixture-period-"+i,terms:"fixture-terms-"+i};
  rows.agreement.push({...b,tier:i%2?"premium":"elite",start:"2026-12-01",end:"2026-12-31",accepted:true,service:"active",access:"clear"});
  rows.payment.push({...b,receipt:"fixture-payment-"+i,verified:true,status:"paid"});
  rows.intake.push({...b,response:"fixture-form-"+i,accepted:true});
  for(let j=0;j<5;j++)rows.obligations.push({...b,id:"fixture-task-"+i+"-"+j,kind:["check-in","video-review","program-review","message","consultation"][j],state:j===4?"uncertain":"draft",due:j===4?null:"2026-12-07",estimate:15,actual:null,revision:"fixture-task-revision",evidence:j===4?"unknown":"verified",safety:"clear",origin:"none"});
 }
 rows.capacity.push({asOf,available:2400,buffer:300,otherCommitments:600,nonoverlapping:true});
 return Object.fromEntries(kinds.map(k=>[k,{tenant:req.tenant,coach:req.coach,revision:req.expected[k],observedAt,verified:true,coverage:"complete",rows:rows[k]}]));
}
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
const samples=[];
for(const n of [30,100,500,1000]){
 const s=make(n),raw=JSON.stringify(s);
 // Warm once, then take the median of five identical, read-only projections.
 reconcileCoachSources(req,s);const times=[];let q;
 for(let i=0;i<5;i++){const start=performance.now();q=reconcileCoachSources(req,s);times.push(performance.now()-start);}
 times.sort((a,b)=>a-b);
 t(q.status==="fictional-projection","valid synthetic roster");
 t(q.projection.counts.open===n*5&&q.projection.counts.activeClients===n,"all obligations preserved");
 t(q.projection.counts.review===n&&q.projection.counts.unknownDeadline===n,"uncertain review count");
 t(q.projection.rows.slice(0,n).every(r=>r.disposition==="review"),"review priority");
 t(q.projection.workload.remainingMinutes===1500-75*n,"negative capacity retained");
 t(!q.canAutomaticallyAccept&&!q.canSend&&!q.releaseAdmission,"no authority");
 t(JSON.stringify(s)===raw,"source bytes unchanged");
 const reverse=structuredClone(s);for(const k of kinds)reverse[k].rows.reverse();
 t(JSON.stringify(reconcileCoachSources(req,reverse))===JSON.stringify(q),"deterministic ordering");
 const partial=structuredClone(s);partial.payment.rows.pop();const p=reconcileCoachSources(req,partial);
 t(p.projection.counts.open===n*5&&p.projection.workload.remainingMinutes===null&&p.projection.counts.activeClients===n-1,"missing payment preserves open work");
 const dupe=structuredClone(s);dupe.payment.rows.at(-1).receipt=dupe.payment.rows[0].receipt;
 t(reconcileCoachSources(req,dupe).status==="review","duplicate payment proof");
 samples.push({clients:n,obligations:n*5,medianMs:+times[2].toFixed(3),rawBytes:Buffer.byteLength(raw),gzipBytes:gzipSync(raw).length,brotliBytes:brotliCompressSync(raw).length,projectionBytes:Buffer.byteLength(JSON.stringify(q)),rssSnapshotBytes:process.memoryUsage().rss});
}
const over=make(1001);t(reconcileCoachSources(req,over).status==="review","documented source bounds");
const more=make(1000);more.obligations.rows.push({...more.obligations.rows[0],id:"fixture-extra"});t(reconcileCoachSources(req,more).status==="review","obligation bound");
console.log(JSON.stringify({checks,samples,scope:"synthetic read-only Node projection; no real roster, quota, device energy or production capacity inference",releaseAdmission:false}));
