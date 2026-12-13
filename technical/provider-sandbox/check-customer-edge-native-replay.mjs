// Synthetic strict-codec and independent replay negative cases, no network.
import assert from "node:assert/strict";
import {strict,canonical,sha,replay} from "./customer-edge-native-replay.mjs";
const key="bfit-first-pushup-v1",second="bfit-first-pullup-v1";
const id="11111111-1111-4111-8111-111111111111";
const rows=[[key,'{"history":[]}']],raw=canonical(rows),d=await sha(raw);
const next=[[second,'{"history":[]}'],...rows],nd=await sha(canonical(next));
const receipt={revision:1,intent:"customer-native-link-v1:"+id,fingerprint:"a".repeat(64),digest:d};
const anchors=[{revision:1,digest:d,body:{domain:"customer-native-initial-v1",revision:1,digest:d,rows}}];
const events=[{revision:2,intent:"customer-native-append-v1:"+id,base_digest:d,next_digest:nd,fingerprint:"b".repeat(64),body:{domain:"customer-native-family-addition-v1",revision:2,key:second,newBlobDigest:await sha(next[0][1]),newRaw:next[0][1],sourceDigest:"c".repeat(64)}}];
const head={revision:2,generation:0,digest:nd};
assert.equal(await replay(head,anchors,events,receipt,2,nd),canonical(next));
for(const x of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"a":1e999}','[1,]','{"a":null,}','"\\ud800"'])assert.throws(()=>strict(x));
for(const change of [
 e=>e[0].body.newBlobDigest="0".repeat(64),
 e=>e[0].body.key=key,
 e=>e[0].body.newRaw='{"history":[1]}',
 e=>e[0].body.domain="customer-native-row-replacement-v1",
 e=>e[0].base_digest="0".repeat(64),
 e=>e[0].intent="invalid",
 e=>e.pop(),
]){
 const bad=structuredClone(events);change(bad);
 await assert.rejects(()=>replay(head,anchors,bad,receipt,2,nd));
}
console.log("BFIT_CUSTOMER_EDGE_NATIVE_REPLAY_PASS; strict_json_denials=6; history_denials=7; hosted=false");


// Existing replay suite: original new-family event must be recovered even
// after a later edit. This checks history integrity only, not a device apply.
{
 const {canonicalMixed,reviewMixedFamilyDelivery}=await import("./customer-mixed-history-review.mjs");
 const {createCustomerEdgeTransactions}=await import("./customer-edge-transaction-candidate.mjs");
 const account="22222222-2222-4222-8222-222222222222",subject=id;
 const food="bfit-nutrition-v1:"+subject;
 const initialRows=[[key,'{"history":[]}'],[food,JSON.stringify({schema:1,owner:subject,revision:0,nutrition:{schema:1,owner:subject},habits:{}})]].sort(([a],[b])=>a<b?-1:1);
 const ordered=rows=>rows.sort(([a],[b])=>a<b?-1:1);
 const original='{"history":[]}',edited=JSON.stringify({history:[{pain:"no",changed:false,recovery:"ready"}]});
 const d1=await sha(canonicalMixed(initialRows,subject)),d2=await sha(canonicalMixed(ordered([...initialRows,[second,original]]),subject)),d3=await sha(canonicalMixed(ordered([...initialRows,[second,edited]]),subject));
 const sourceDigest="c".repeat(64),request="33333333-3333-4333-8333-333333333333";
 const initial={operation:"mixed-initial-receipt",account,request,sourceDigest,nextDigest:d1};
 const expectedHead={revision:3,generation:0,digest:d3};
 const observedHead={status:"head-verified",...expectedHead,releaseAdmission:false};
 const packet={status:"snapshot-ready",head:expectedHead,anchors:[{revision:1,digest:d1,body:{domain:"customer-mixed-initial-v1",revision:1,digest:d1,sourceDigest,rows:initialRows}}],
  events:[
   {revision:2,intent:"customer-mixed-diary-append-v1:"+id,base_digest:d1,next_digest:d2,fingerprint:"a".repeat(64),body:{domain:"customer-mixed-family-addition-v1",revision:2,key:second,newBlobDigest:await sha(original),newRaw:original,sourceDigest}},
   {revision:3,intent:"customer-mixed-diary-append-v1:"+account,base_digest:d2,next_digest:d3,fingerprint:"b".repeat(64),body:{domain:"customer-mixed-workout-edit-v1",revision:3,key:second,oldBlobDigest:await sha(original),newBlobDigest:await sha(edited),newRaw:edited,sourceDigest}}],
  initialReceipt:{revision:1,intent:"customer-mixed-link-v1:"+request,fingerprint:"d".repeat(64),digest:d1},releaseAdmission:false};
 const options={subject,account,initial,expectedHead,key:second,readHead:async()=>observedHead,readSnapshot:async()=>packet};
 const proof=await reviewMixedFamilyDelivery(options);
 assert.deepEqual(proof,{status:"mixed-family-delivery-reviewed",account,subject,revision:3,digest:d3,key:second,eventRevision:2,afterDigest:await sha(original),sourceDigest,raw:original,applyAuthorized:false,releaseAdmission:false});
 const corrupted=structuredClone(packet);corrupted.events[0].body.newRaw=edited;
 let heads=0;
 for(const change of [{key},{key:food},{key:"unrecognized"},{account:subject},{initial:{...initial,request:account}},
  {readSnapshot:async()=>corrupted},{readHead:async()=>++heads===1?observedHead:{...observedHead,digest:d2}}]){
  assert.equal((await reviewMixedFamilyDelivery({...options,...change})).status,"review-required");
 }
 assert.equal((await createCustomerEdgeTransactions().nextFamilyEntry({})).status,"review-required");
 let connections=0;
 const disabled=createCustomerEdgeTransactions({enabled:true,connectLane:async()=>{connections++;throw Error("unexpected connection");}});
 assert.equal((await disabled.nextFamilyEntry({})).status,"review-required");
 assert.equal(connections,0);
 console.log("BFIT_MIXED_FAMILY_DELIVERY_REVIEW_PASS; original addition, later edit not substituted, tampered and stale history held, internal opt-in disabled; no device apply");
}


// Existing service contract: independent family reader and native semantic
// review are mandatory; preview leaks no row and consumes one exact grant.
{
 const {createCustomerEdgeService}=await import("./customer-edge-service-candidate.mjs");
 const {createCustomerEdgeHttp}=await import("./customer-edge-http-candidate.mjs");
 const account="22222222-2222-4222-8222-222222222222",subject=id,session="33333333-3333-4333-8333-333333333333";
 const claims={sub:subject,session_id:session,iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:100,exp:400};
 const sourceDigest="c".repeat(64),ref="a".repeat(64),token="b".repeat(64),nativeRaw='{"history":[]}',afterDigest=await sha(nativeRaw);
 const delta={status:"mixed-family-delivery-reviewed",account,subject,key:second,eventRevision:2,revision:3,digest:"d".repeat(64),afterDigest,sourceDigest,raw:nativeRaw,applyAuthorized:false,releaseAdmission:false};
 let grant=null,live=true,semantic=true,head=delta,reads=0;
 const options={enabled:true,familyPull:true,allowMixedInitialRead:true,clock:()=>110,resolveSession:async()=>({account,claims}),
  readMixedOrigin:async()=>({}),transactions:{control:async()=>({status:"account-state",lifecycle:live?"active":"paused",enabled:live,identityRevision:1,consentRevision:1,epoch:1}),
  nextFamilyEntry:async()=>{reads++;return head;},receipt:async()=>null,history:async()=>null,writer:async()=>{throw Error("unexpected write");}},
  reviewNative:async(who,body)=>semantic?{status:"source-subset-reviewed",subject:who,sourceRevision:1,sourceDigest:await sha(body),nextRaw:canonical([[second,nativeRaw]]),nextDigest:await sha(canonical([[second,nativeRaw]])),recordCount:1,uploadAuthorized:false,restoreAuthorized:false,releaseAdmission:false}:null,
  reviewTransition:async()=>false,issueTrainingConfirmation:async binding=>{grant=binding;return token;},
  consumeConfirmation:async(t,binding)=>{const ok=t===token&&JSON.stringify(grant)===JSON.stringify(binding);grant=null;return ok;}};
 const service=createCustomerEdgeService(options),call=body=>service(ref,JSON.stringify(body));
 const payload={operation:"mixed-family-pull",account,key:second,sourceRevision:2,sourceDigest,explicitTraining:true};
 const preview=()=>call({operation:"confirm-training",payload});
 assert.equal((await createCustomerEdgeService({...options,familyPull:false})(ref,JSON.stringify({operation:"confirm-training",payload}))).status,"review-required");
 assert.equal(reads,0);
 semantic=false;assert.equal((await preview()).status,"review-required");semantic=true;
 const first=await preview();assert.equal(first.status,"family-pull-ready");assert(!Object.hasOwn(first,"entry")&&!Object.hasOwn(first,"raw"));
 const redeem={...payload,...Object.fromEntries(["revision","digest","eventRevision","afterDigest","identityRevision","consentRevision","epoch","confirmation"].map(k=>[k,first[k]]))};
 assert.equal((await call({...redeem,sourceRevision:3})).status,"review-required");
 const secondGrant=await preview();const exactRedeem={...redeem,confirmation:secondGrant.confirmation};
 const received=await call(exactRedeem);assert.equal(received.status,"family-entry-verified");assert.deepEqual(received.entry,{key:second,raw:nativeRaw});
 assert.equal((await call(exactRedeem)).status,"review-required");
 await preview();head={...delta,digest:"e".repeat(64)};assert.equal((await call(exactRedeem)).status,"review-required");head=delta;
 live=false;assert.equal((await preview()).status,"review-required");live=true;
 let httpCalls=0;const handler=createCustomerEdgeHttp({enabled:true,service:async()=>{httpCalls++;return first;},trainingConfirmationEnabled:true,mixedInitialReadEnabled:true});
 const req=new Request("https://bfit-app.trainwithbfit.workers.dev/bfit/api/customer-service",{method:"POST",headers:{origin:"https://bfit-app.trainwithbfit.workers.dev","sec-fetch-site":"same-origin","content-type":"application/json",cookie:"__Host-bfit-customer="+token},body:JSON.stringify({operation:"confirm-training",payload})});
 assert.equal((await handler(req)).status,409);assert.equal(httpCalls,0);
 console.log("BFIT_MIXED_FAMILY_PULL_CONTRACT_PASS; disabled, semantic refusal, exact grant, stale head, replay and paused lifecycle; synthetic only");
}
