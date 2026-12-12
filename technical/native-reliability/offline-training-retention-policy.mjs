// Pure read-only diagnostic policy. No CacheStorage or user record operations.
// Evidence must come from a future qualified, lock-coordinated lifecycle ledger.
const id=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const scope="bfit-training-diagnostic-";
export function assessRetention(evidence){
 const out={status:"review-required",protected:[],retiredCandidates:[],unknownCaches:[],logicalKnownBytes:0,removalAuthorized:false,releaseAdmission:false};
 if(!evidence||evidence.scope!=="/bfit/app-rehearsal/"||!Array.isArray(evidence.caches)||!Array.isArray(evidence.ledger))return out;
 const {caches,ledger,current,previous,pending}=evidence;
 if(caches.some(x=>typeof x!=="string")||new Set(caches).size!==caches.length)return out;
 const known=new Map();
 for(const e of ledger){
  if(!e||!id(e.id)||known.has(e.id)||!Number.isSafeInteger(e.bytes)||e.bytes<0||!["verified","retired","incomplete"].includes(e.state))return out;
  known.set(e.id,e);
 }
 const has=k=>caches.includes(scope+k);
 out.unknownCaches=caches.filter(k=>k.startsWith(scope)&&!known.has(k.slice(scope.length)));
 out.logicalKnownBytes=[...known.values()].filter(e=>has(e.id)).reduce((n,e)=>n+e.bytes,0);
 if(!Number.isSafeInteger(out.logicalKnownBytes))return {...out,logicalKnownBytes:null};
 if(!id(current)||known.get(current)?.state!=="verified"||!has(current))return out;
 const protectedIds=[current];
 for(const x of [previous,pending]){
  if(x===null)continue;
  if(!id(x)||protectedIds.includes(x)||!known.has(x)||!has(x))return out;
  protectedIds.push(x);
 }
 out.protected=protectedIds.map(k=>scope+k);
 if(previous!==null&&known.get(previous).state!=="verified")return out;
 if(pending!==null||evidence.installing!==false||evidence.waiting!==false||evidence.activeVerified!==true||evidence.exclusiveCoordination!==true)return {...out,status:"protected-lifecycle"};
 // A retired ID is a review candidate only, not a deletion authorization.
 // Unknown/unverified caches are not inferred to be retired from their names.
 out.retiredCandidates=[...known.values()].filter(e=>e.state==="retired"&&has(e.id)&&!protectedIds.includes(e.id)).map(e=>({cache:scope+e.id,logicalBytes:e.bytes}));
 out.status="inventory-reviewed";
 return out;
}
