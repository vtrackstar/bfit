// Disposable fixture only: consume actual restricted SQL reader output on stdin.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewInitialMixedHistory,reviewRecurringMixedHistory,bindMixedInitialReceipt,reviewMixedInitialReadback} from "./customer-mixed-history-review.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const input=JSON.parse(readFileSync(0,"utf8")),original=JSON.stringify(input);
if(input.trustedRevision!==undefined){
 const ok=await reviewRecurringMixedHistory(input);
 assert.deepEqual(ok,{status:"mixed-recurring-history-integrity-verified",revision:input.trustedRevision,digest:input.trustedDigest,recordCount:input.packet.anchors[0].body.rows.length+input.packet.events.filter(e=>e.body.domain==='customer-mixed-family-addition-v1').length,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false});
 const mutations=[
  x=>x.packet.events.pop(),x=>x.packet.events[0].base_digest="0".repeat(64),
  x=>x.packet.events[0].next_digest="0".repeat(64),x=>x.packet.events[0].body.oldBlobDigest="0".repeat(64),
  x=>x.packet.events[0].body.newRaw+=" ",x=>x.packet.events[0].body.key="bfit-first-pushup-v1",
  x=>x.packet.events[0].body.domain="customer-native-row-replacement-v1",x=>x.packet.events[0].revision++,
  x=>x.packet.events[0].intent="invalid",x=>x.trustedInitialDigest="0".repeat(64),
  x=>x.trustedRevision++,x=>x.packet.head.generation++
 ];
 for(const mutate of mutations){const x=structuredClone(input);mutate(x);assert.deepEqual(await reviewRecurringMixedHistory(x),{status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false});}
 assert.equal(JSON.stringify(input),original);
 console.log("BFIT_CURRENT_MIXED_RECURRING_HISTORY_PASS; exact event replay; denials="+mutations.length+"; no restore");
}else{
const ok=await reviewInitialMixedHistory(input);
assert.deepEqual(ok,{status:"mixed-initial-history-integrity-verified",revision:1,digest:input.trustedDigest,recordCount:input.packet.anchors[0].body.rows.length,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false});
const mutations=[
 x=>x.packet.head.revision++,x=>x.packet.head.generation++,x=>x.packet.head.digest="0".repeat(64),
 x=>x.packet.anchors[0].body.sourceDigest="0".repeat(64),
 x=>x.packet.anchors[0].body.domain="customer-native-initial-v1",
 x=>x.packet.anchors[0].body.rows.pop(),
 x=>x.packet.anchors[0].body.rows.reverse(),
 x=>x.packet.anchors[0].body.rows.push(x.packet.anchors[0].body.rows[0]),
 x=>x.packet.anchors[0].body.rows.find(r=>r[0].startsWith("bfit-nutrition-v1:"))[1]+=" ",
 x=>x.packet.initialReceipt.intent="customer-mixed-link-v1:00000000-0000-4000-8000-000000000000",
 x=>x.packet.events.push({revision:2}),
 x=>x.subject="00000000-0000-4000-8000-000000000000",
 x=>x.trustedSourceDigest="0".repeat(64),
 x=>x.packet.releaseAdmission=true
];
for(const mutate of mutations){const x=structuredClone(input);mutate(x);assert.deepEqual(await reviewInitialMixedHistory(x),{status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false});}
assert.equal(JSON.stringify(input),original);
assert(!JSON.stringify(ok).includes("Bananas, raw"));
console.log("BFIT_CURRENT_MIXED_HISTORY_INTEGRITY_PASS; exact restricted SQL packet; denials="+mutations.length+"; no restore");
 // The packet above came from the restricted SQL history reader. Exercise
 // independent readback with the same bytes and synthetic reader callbacks;
 // this does not yet qualify the new transaction adapter against the DB.
 const account="22222222-2222-4222-8222-222222222222";
 assert.notEqual(account,input.subject);
 const intent={operation:"mixed-initial-receipt",account,request:input.trustedRequest,sourceDigest:input.trustedSourceDigest,nextDigest:input.trustedDigest};
 const receipt={status:"receipt-verified",revision:1,digest:input.trustedDigest,releaseAdmission:false};
 const hold={status:"review-required",releaseAdmission:false};
 const head={status:"head-verified",...input.packet.head,releaseAdmission:false};
 const proof={subject:input.subject,account,operation:intent.operation,request:intent.request,sourceDigest:intent.sourceDigest,revision:1,digest:intent.nextDigest};
 assert.deepEqual(bindMixedInitialReceipt({account,intent,receipt}),{status:"receipt-verified",operation:intent.operation,account,request:intent.request,sourceDigest:intent.sourceDigest,revision:1,digest:intent.nextDigest,releaseAdmission:false});
 for(const r of [{...receipt,revision:2},{...receipt,digest:"0".repeat(64)},{...receipt,releaseAdmission:true},{...receipt,extra:true}])assert.deepEqual(bindMixedInitialReceipt({account,intent,receipt:r}),hold);
 let reads=0,snapshots=0;
 const args={subject:input.subject,account,intent,readHead:async a=>{assert.equal(a,account);reads++;return head;},readSnapshot:async(a,v,d)=>{assert.equal(a,account);assert.equal(v,1);assert.equal(d,intent.nextDigest);snapshots++;return input.packet;}};
 assert.deepEqual(await reviewMixedInitialReadback(args),proof);assert.equal(reads,2);assert.equal(snapshots,1);
 for(const bad of [{...args,account:input.subject},{...args,intent:{...intent,sourceDigest:"0".repeat(64)}},{...args,intent:{...intent,request:"00000000-0000-4000-8000-000000000000"}},{...args,readHead:async()=>({...head,generation:1})},{...args,readSnapshot:async()=>({...input.packet,events:[{}]})}])assert.deepEqual(await reviewMixedInitialReadback(bad),hold);
 let n=0;
 assert.deepEqual(await reviewMixedInitialReadback({...args,readHead:async()=>++n===1?head:{...head,revision:2}}),hold);
 assert.equal(JSON.stringify(input),original);
 console.log("BFIT_MIXED_INITIAL_BOUND_READBACK_PASS; exact restricted packet; independent head reread; stale and mismatched evidence held; synthetic adapter callbacks");
}
