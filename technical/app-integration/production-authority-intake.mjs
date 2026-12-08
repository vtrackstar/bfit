// Review-only production boundary intake. No storage, network, deployment, or admission.
// This proposal is not authorization and must not be used as an authentication primitive.
export const proposedBoundary=Object.freeze({
 version:1, origin:"https://bfit-app.trainwithbfit.workers.dev",basePath:"/bfit/app/",
 authorityDB:"bfit-local-public-authority-v1",draftDB:"bfit-local-public-unconfirmed-v1",
 timerLock:"bfit-local-public-5k-owner-v1",schemaVersion:1,
 sourceOrigin:"https://vtrackstar.github.io",sourceBasePath:"/bfit/",
 rehearsalOrigin:"https://bfit-host-rehearsal.trainwithbfit.workers.dev",
 sourceCandidate:"a42e2e092541920dbe3a2ac65f27c77dc4f125b3",
 sourceSeal:"44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd"
});
const denied=(status,reasons)=>({status,reasons,productionWrites:false,trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false,deploy:false,legacyWriterExclusionProven:false});
const fields=Object.keys(proposedBoundary);
export function reviewProposedBoundary(input){
 try{
  if(!input||Object.keys(input).length!==fields.length||!fields.every(k=>Object.hasOwn(input,k)&&input[k]===proposedBoundary[k]))return denied("blocked",["unreviewed-or-mismatched-boundary"]);
  const a=new URL(input.origin),b=new URL(input.sourceOrigin),c=new URL(input.rehearsalOrigin);
  if(a.protocol!=="https:"||a.origin!==input.origin||new Set([a.origin,b.origin,c.origin]).size!==3||!/^\/[a-z0-9-]+\/[a-z0-9-]+\/$/.test(input.basePath))return denied("blocked",["invalid-isolation"]);
  return {...denied("proposal-ready-for-owner-review",[
   "owner-permanent-host-and-residual-authority-policy-not-approved",
   "actual-production-origin-and-package-not-qualified",
   "supported-online-writer-transition-not-deployed-or-qualified",
   "later-cross-origin-safety-evidence-cannot-be-globally-observed",
   "active-restoration-and-interruption-disposition-not-production-qualified",
   "independent-device-novice-accessibility-and-release-gates-outstanding"
  ]),proposal:{...proposedBoundary}};
 }catch{return denied("blocked",["boundary-unavailable"]);}
}
export function matchesProposedPage(location,secure){
 try{
  if(secure!==true||location?.origin!==proposedBoundary.origin||typeof location.pathname!=="string")return false;
  const p=location.pathname;
  return p.startsWith(proposedBoundary.basePath)&&!/[\\%?#]/.test(p)&&!p.slice(1).split("/").some((x,i,a)=>x==="."||x===".."||x===""&&i<a.length-1);
 }catch{return false;}
}
