import assert from "node:assert/strict";
import {assessRetention} from "./offline-training-retention-policy.mjs";
const a="a".repeat(64),b="b".repeat(64),c="c".repeat(64),d="d".repeat(64),p="bfit-training-diagnostic-";
const initial={scope:"/bfit/app-rehearsal/",current:a,previous:b,pending:null,installing:false,waiting:false,activeVerified:true,exclusiveCoordination:true,caches:[p+a,p+b,p+c,p+d,"bfit-reading-1","unrelated"],ledger:[{id:a,state:"verified",bytes:100},{id:b,state:"verified",bytes:100},{id:c,state:"retired",bytes:80}]};
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
const review=assessRetention(initial);
ck(review.status==="inventory-reviewed","valid inventory");
ck(review.protected.join()===[p+a,p+b].join(),"current and rollback protected");
ck(review.retiredCandidates.length===1&&review.retiredCandidates[0].cache===p+c,"only explicitly retired ID candidate");
ck(review.unknownCaches.join()===p+d,"unknown not eligible");
ck(review.logicalKnownBytes===280,"logical known bytes only");
ck(!review.removalAuthorized&&!review.releaseAdmission,"never delete or admit");
for(const patch of [{installing:true},{waiting:true},{activeVerified:false},{exclusiveCoordination:false},{pending:c},{current:d},{previous:a},{previous:c},{scope:"/"},{caches:[p+b,p+c]},{ledger:[...initial.ledger,initial.ledger[0]]},{ledger:[{id:a,state:"incomplete",bytes:100}]},{caches:[p+a,p+a]},{previous:undefined},{pending:undefined}]){
 const result=assessRetention({...initial,...patch});ck(result.retiredCandidates.length===0&&!result.removalAuthorized,"fail closed "+JSON.stringify(patch));
}
ck(assessRetention({...initial,previous:null}).protected.join()===p+a,"single verified current protected");
ck(assessRetention({...initial,ledger:initial.ledger.map(x=>({...x,state:x.id===c?"incomplete":x.state}))}).retiredCandidates.length===0,"incomplete is not retired");
assert.equal(checks,23);console.log(JSON.stringify({checks,scope:"read-only retention policy; no deletion or release",releaseAdmission:false}));
