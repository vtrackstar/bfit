// Disposable fixture only: consume actual restricted SQL reader output on stdin.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewInitialMixedHistory,reviewRecurringMixedHistory,reviewRecurringMixedReadback,bindMixedInitialReceipt,reviewMixedInitialReadback} from "./customer-mixed-history-review.mjs";
import {createCustomerEdgeService} from "./customer-edge-service-candidate.mjs";
import {createCustomerEdgeHttp} from "./customer-edge-http-candidate.mjs";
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
 // Use the actual restricted SQL history packet already verified above.
 // Trusted head/baseline inputs stay independent of the returned packet.
 const account="22222222-2222-4222-8222-222222222222";
 const initial={operation:"mixed-initial-receipt",account,request:input.trustedRequest,sourceDigest:input.trustedSourceDigest,nextDigest:input.trustedInitialDigest};
 const expectedHead={revision:input.trustedRevision,generation:0,digest:input.trustedDigest};
 const head={status:"head-verified",...expectedHead,releaseAdmission:false};
 let heads=0,snapshots=0;
 const args={subject:input.subject,account,initial,expectedHead,readHead:async a=>{assert.equal(a,account);heads++;return head;},readSnapshot:async(a,r,d)=>{assert.equal(a,account);assert.equal(r,expectedHead.revision);assert.equal(d,expectedHead.digest);snapshots++;return input.packet;}};
 const hold={status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 const proof={status:"mixed-recurring-readback-verified",subject:input.subject,account,...expectedHead,recordCount:ok.recordCount,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 assert.deepEqual(await reviewRecurringMixedReadback(args),proof);
 assert.equal(heads,2);assert.equal(snapshots,1);
 const failures=[
  {account:input.subject},
  {initial:{...initial,nextDigest:"0".repeat(64)}},
  {initial:{...initial,sourceDigest:"0".repeat(64)}},
  {initial:{...initial,request:"00000000-0000-4000-8000-000000000000"}},
  {expectedHead:{...expectedHead,revision:1}},
  {readHead:async()=>({...head,generation:1})},
  {readHead:async()=>({...head,releaseAdmission:true})},
  {readSnapshot:async()=>({...input.packet,events:input.packet.events.slice(1)})}
 ];
 for(const bad of failures)assert.deepEqual(await reviewRecurringMixedReadback({...args,...bad}),hold);
 let n=0;
 assert.deepEqual(await reviewRecurringMixedReadback({...args,readHead:async()=>++n===1?head:{...head,revision:head.revision+1}}),hold);
 assert.equal(n,2);
 // Mutating the original packet after calling the asynchronous replay must
 // not replace the observed bytes mid-verification.
 const observed=structuredClone(input);
 const pending=reviewRecurringMixedHistory(observed);
 observed.packet.events[0].base_digest="0".repeat(64);
 assert.deepEqual(await pending,ok);
 assert.equal(JSON.stringify(input),original);
 console.log("BFIT_RECURRING_MIXED_READBACK_PASS; actual restricted SQL packet, exact baseline, two head observations, stale/foreign/tampered evidence held; no apply or semantic authorization");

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
 // Compose the private HTTP service with the already verified restricted SQL
 // packet. The session and adapter callbacks are synthetic here; the live
 // driver test is separate. No writes are admitted.
 const now=1700000000,claims={sub:input.subject,session_id:"44444444-4444-4444-8444-444444444444",iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:now-1,exp:now+300};
 const live={account,claims};let session=live,receiptReads=0,historyReads=0;
 const unexpected=()=>{throw Error("unexpected operation");};
 const tx={control:unexpected,receipt:unexpected,history:unexpected,writer:unexpected,
  mixedInitialReceipt:async c=>{assert.deepEqual(c,{claims,intent});receiptReads++;return bindMixedInitialReceipt({account,intent,receipt});},
  mixedInitialHistory:async c=>{assert.deepEqual(c,{claims,intent});historyReads++;return reviewMixedInitialReadback(args);}
 };
 const serviceOptions={enabled:true,transactions:tx,resolveSession:async()=>session,consumeConfirmation:unexpected,reviewNative:unexpected,reviewTransition:unexpected,clock:()=>now};
 const server=createCustomerEdgeService({...serviceOptions,allowMixedInitialRead:true});
 const handler=createCustomerEdgeHttp({enabled:true,service:server,mixedInitialReadEnabled:true});
 const origin="https://bfit-app.trainwithbfit.workers.dev";
 const post=async (body,app=handler)=>{
  const response=await app(new Request(origin+"/bfit/api/customer-service",{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:"__Host-bfit-customer="+"a".repeat(64)},body:JSON.stringify(body)}));
  assert.equal(response.headers.get("cache-control"),"private, no-store");return [response.status,await response.json()];
 };
 const bound=bindMixedInitialReceipt({account,intent,receipt});
 assert.deepEqual(await post(intent),[200,bound]);
 assert.deepEqual(await post({...intent,operation:"current-mixed-initial-head"}),[200,{status:"mixed-initial-head-verified",...proof,releaseAdmission:false}]);
 assert.equal(receiptReads,1);assert.equal(historyReads,1);
 for(const bad of [{...intent,account:"55555555-5555-4555-8555-555555555555"},{...intent,subject:input.subject}])assert.deepEqual(await post(bad),[409,hold]);
 const off=createCustomerEdgeHttp({enabled:true,service:createCustomerEdgeService(serviceOptions),mixedInitialReadEnabled:true});
 assert.deepEqual(await post(intent,off),[409,hold]);
 session=null;assert.deepEqual(await post(intent),[409,hold]);session=live;
 assert.equal(receiptReads,1);assert.equal(historyReads,1);
 const switched=createCustomerEdgeService({...serviceOptions,allowMixedInitialRead:true,transactions:{...tx,mixedInitialHistory:async c=>{const r=await tx.mixedInitialHistory(c);session={...live,claims:{...claims,session_id:"66666666-6666-4666-8666-666666666666"}};return r;}}});
 const switchedHttp=createCustomerEdgeHttp({enabled:true,service:switched,mixedInitialReadEnabled:true});
 assert.deepEqual(await post({...intent,operation:"current-mixed-initial-head"},switchedHttp),[409,hold]);
 console.log("BFIT_MIXED_INITIAL_SESSION_READBACK_PASS; restricted SQL packet through HTTP and session fence; synthetic session and reader callbacks; no writes");
}
