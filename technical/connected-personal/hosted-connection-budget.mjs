// Read-only capacity review. Trusted operators/readers must supply actual
// provider and workload evidence; a single SQL observation is insufficient.
// No hosted connection settings, spending, activation or capacity guarantees.
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const lanes=["state","control","history","writer","receipt"];
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uint=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000;
const pos=v=>uint(v)&&v>0;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const need=v=>{if(!v)throw Error("capacity review held");};
const hold=()=>({status:"review-required",releaseAdmission:false,hostedConfigurationAuthorized:false});
export async function reviewHostedConnectionBudget({enabled=false,readDatabase,readPool,readWorkload,readRuntime,readTransport}={}){
 if(enabled!==true)return hold();
 try{
  need([readDatabase,readPool,readWorkload,readRuntime,readTransport].every(v=>typeof v==="function"));
  const read=async()=>structuredClone(await Promise.all([readDatabase(),readPool(),readWorkload(),readRuntime(),readTransport()]));
  const [d,p,w,r,t]=await read();
  need(exact(d,["status","environmentDigest","maxConnections","superuserReserved","otherReserved","observedClientBackends","evidenceDigest"])&&d.status==="database-capacity-observed"&&hex(d.environmentDigest)&&hex(d.evidenceDigest)&&pos(d.maxConnections)&&[d.superuserReserved,d.otherReserved,d.observedClientBackends].every(uint)&&d.superuserReserved+d.otherReserved<d.maxConnections&&d.observedClientBackends<=d.maxConnections);
  const bound=v=>v.environmentDigest===d.environmentDigest&&hex(v.evidenceDigest);
  need(exact(p,["status","environmentDigest","mode","clientLimit","otherClientPeak","laneBackendLimits","evidenceDigest"])&&p.status==="pool-capacity-verified"&&bound(p)&&["session","transaction"].includes(p.mode)&&pos(p.clientLimit)&&uint(p.otherClientPeak)&&exact(p.laneBackendLimits,lanes)&&lanes.every(k=>pos(p.laneBackendLimits[k])));
  need(exact(w,["status","environmentDigest","nonBfitBackendPeak","operationalReserve","observationHours","evidenceDigest"])&&w.status==="workload-peak-verified"&&bound(w)&&uint(w.nonBfitBackendPeak)&&pos(w.operationalReserve)&&pos(w.observationHours)&&w.observationHours>=24);
  need(exact(r,["status","environmentDigest","maxInstances","globalClientLimit","perInstanceLimit","laneClientLimits","reservedControl","evidenceDigest"])&&r.status==="runtime-budget-verified"&&bound(r)&&[r.maxInstances,r.globalClientLimit,r.perInstanceLimit,r.reservedControl].every(pos)&&exact(r.laneClientLimits,lanes)&&lanes.every(k=>pos(r.laneClientLimits[k]))&&r.reservedControl<r.globalClientLimit);
  need(exact(t,["status","environmentDigest","mode","transactionIsolationVerified","leaseDisposalVerified","distributedAdmissionVerified","evidenceDigest"])&&t.status==="transport-capacity-verified"&&bound(t)&&t.mode===p.mode&&t.transactionIsolationVerified===true&&t.leaseDisposalVerified===true&&t.distributedAdmissionVerified===true);
  const usable=d.maxConnections-d.superuserReserved-d.otherReserved;
  const backendBudget=usable-w.nonBfitBackendPeak-w.operationalReserve;
  const allocatedBackends=lanes.reduce((n,k)=>n+p.laneBackendLimits[k],0);
  const availableClients=p.clientLimit-p.otherClientPeak;
  // Conservative: aggregate per-role pools can grow independently even
  // when a runtime's simultaneous clients are bounded. Budget both.
  need(backendBudget>=allocatedBackends&&availableClients>=r.globalClientLimit&&r.perInstanceLimit<=r.globalClientLimit&&r.globalClientLimit<=r.maxInstances*r.perInstanceLimit);
  need(lanes.every(k=>r.laneClientLimits[k]<=r.globalClientLimit&&p.laneBackendLimits[k]<=r.laneClientLimits[k]));
  need(r.laneClientLimits.state+r.laneClientLimits.control>=r.reservedControl);
  need(canonicalJson([d,p,w,r,t])===canonicalJson(await read()));
  const reviewDigest=await sha256(["bfit-hosted-connection-budget-v1",d,p,w,r,t]);
  return {status:"hosted-capacity-reviewed",backendBudget,allocatedBackends,availableClients,globalClientLimit:r.globalClientLimit,remainingBackendBudget:backendBudget-allocatedBackends,reviewDigest,releaseAdmission:false,hostedConfigurationAuthorized:false};
 }catch{return hold();}
}
