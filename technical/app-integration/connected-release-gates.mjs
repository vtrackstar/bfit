// Review-only deployment boundary; no provider requests, deployment or spending.
export const gates=Object.freeze(["local-authority","provider-terms-and-region","provider-auth-and-recovery","private-origin-and-transport","owner-isolation","sync-history-and-safety","consent-and-export","deletion-and-retention","independent-backup-and-restore","capacity-and-cost-guard","device-and-accessibility","commercial-noninterference","rollback-rehearsal","owner-approval"]);
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const hash=(v,n)=>typeof v==="string"&&v.length===n&&/^[a-f0-9]+$/.test(v);
export function reviewConnected(candidate,evidence){
 const deny=reason=>({status:"blocked",reason,deploy:false,releaseAdmission:false});
 if(!exact(candidate,["commit","artifact","provider","environment","configurationDigest","scope"])||!hash(candidate.commit,40)||!hash(candidate.artifact,64)||!hash(candidate.configurationDigest,64)||!["supabase","neon"].includes(candidate.provider)||candidate.environment!=="provider-sandbox"||candidate.scope!=="optional-account")return deny("Unrecognized candidate");
 if(!Array.isArray(evidence)||evidence.length>gates.length)return deny("Invalid evidence");
 const seen=new Map();
 for(const e of evidence){
  if(!exact(e,["gate","commit","artifact","configurationDigest","environment","status","verified","reference"])||!gates.includes(e.gate)||seen.has(e.gate)||e.commit!==candidate.commit||e.artifact!==candidate.artifact||e.configurationDigest!==candidate.configurationDigest||e.environment!==candidate.environment||!["pass","fail","pending","not-run"].includes(e.status)||typeof e.verified!=="boolean"||typeof e.reference!=="string"||!e.reference.trim()||e.reference.length>300)return deny("Stale or conflicting evidence");
  seen.set(e.gate,e);
 }
 const outstanding=gates.filter(g=>seen.get(g)?.status!=="pass"||seen.get(g)?.verified!==true);
 return {status:outstanding.length?"blocked":"ready-for-owner-review",outstanding,deploy:false,releaseAdmission:false};
}
// No automatic paid upgrade. Cloud writes stop before quota exhaustion; local access independent.
export function capacityReview(config,measurement){
 const fail=reason=>({status:"cloud-write-hold",reason,guestTrainingBlocked:false,paidUpgrade:false});
 const keys=["storageBytes","monthlyEgressBytes","monthlyActiveUsers","monthlyComputeMs"];
 if(!exact(config,["limits","warningRatio","holdRatio"])||!exact(config.limits,keys)||!exact(measurement,["used","forecastIncrement","verified","fresh"])||!exact(measurement.used,keys)||!exact(measurement.forecastIncrement,keys)||measurement.verified!==true||measurement.fresh!==true||!(config.warningRatio>0&&config.warningRatio<config.holdRatio&&config.holdRatio<1))return fail("Unverified quota evidence");
 const ratios={};
 for(const k of keys){const l=config.limits[k],u=measurement.used[k],f=measurement.forecastIncrement[k];if(![l,u,f].every(Number.isSafeInteger)||l<=0||u<0||f<0||!Number.isSafeInteger(u+f))return fail("Invalid quota evidence");ratios[k]=(u+f)/l;}
 const max=Math.max(...Object.values(ratios));
 return {status:max>=config.holdRatio?"cloud-write-hold":max>=config.warningRatio?"capacity-warning":"within-review-budget",ratios,guestTrainingBlocked:false,paidUpgrade:false};
}
