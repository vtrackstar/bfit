// Current local release runtime qualification. Reuse the historical browser
// harness, keeping its original sealed source and default behavior unchanged.
// No provider calls, database writes, uploads, or account activation.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync,cpSync} from "node:fs";
import {spawnSync} from "node:child_process";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP);
// Explicit opt-in to the existing disposable database qualification only.
if(process.env.BFIT_CUSTOMER_SUBSET_SQL==="1"){
 assert.equal(process.env.BFIT_SYNTHETIC_DSN,"postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic");
 assert.equal(process.env.BFIT_DIRECT_EDGE_SERVICE_FIXTURE,"1");
 assert.equal(process.env.BFIT_DIRECT_EDGE_SERVICE_RUNTIME,"deno");
}
const src="technical/native-reliability/check-connected-release2-native-browser.mjs",temp="technical/native-reliability/.current-native-runtime.mjs";
const old="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564",current="c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619";
let s=readFileSync(src,"utf8");
assert.equal(s.split(old).length,2);
s=s.replace(old,current);
// Wrapper-only adaptation: wait for the actual next history entry, including
// the third session in the mixed partition fixture.
assert.equal(s.split('await waitRow(p,key,"history.1");await waitIdle(p);').length>=2,true);
s=s.replace('await waitRow(p,key,"history.1");await waitIdle(p);','await waitRow(p,key,"history."+previous.history.length);await waitIdle(p);');
// Change only the disposable single-program wrapper's final browser loop.
// Both independently edited native clients use real disk-backed contexts.
// No storage-state reseeding on restart, and the original harness stays sealed.
const persistentAnchor='try{for(const family of subsetOnly?cases.filter(c=>c.id==="first-push-up"):cases){\n  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});';
assert.equal(s.split(persistentAnchor).length,2);
s=s.replace(persistentAnchor,'try{for(const family of subsetOnly?cases.filter(c=>c.id==="first-push-up"):cases){\n  const {mkdtempSync,rmSync}=await import("node:fs");\n  const primaryProfile=mkdtempSync(process.env.RUNNER_TEMP+"/bfit-native-primary-");\n  const peerProfile=mkdtempSync(process.env.RUNNER_TEMP+"/bfit-native-peer-");\n  const diskOptions={viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York",headless:true};\n  const c=await kind.launchPersistentContext(primaryProfile,diskOptions);');
const cleanupAnchor='  finally{await c.close();}\n }}finally{await browser.close();}';
assert.equal(s.split(cleanupAnchor).length,2);
s=s.replace(cleanupAnchor,'  finally{await c.close();rmSync(primaryProfile,{recursive:true,force:true});rmSync(peerProfile,{recursive:true,force:true});}\n }}finally{await browser.close();}');
const anchor='   console.log("BFIT_CUSTOMER_SINGLE_PROGRAM_SOURCE_PASS; browser=chromium; actual_native=true; one_row_fixture=true; denials=7; releaseAdmission=false");';
assert.equal(s.split(anchor).length,2);
// Prove the existing workout-only reviewer fails closed for an actual mixed
// guest snapshot, without stripping nutrition or modifying the native records.
// This is a known boundary, not a claim that mixed synchronization is supported.
s=s.replace(anchor,`   await go(p,"nutrition/full-session-preview.html");
   const diary=p.frameLocator("#diary-frame");
   await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
   await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
   await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
   await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
   const mixed=await getSnapshot(p);
   assert(mixed.rows.some(([k,v])=>k.startsWith("bfit-nutrition-v1:")&&v.includes("Bananas, raw")));
   assert([...addedRows].every(([k,v])=>new Map(mixed.rows).get(k)===v));
   const mixedProof=await reviewCustomerNativeSource({subject,snapshot:mixed,reviewNative:createRequestSnapshotReview(await p.evaluate(()=>Date.now())).reviewNative});
   assert.equal(mixedProof.status,"review-required");
   assert.equal(mixedProof.uploadAuthorized,false);assert.equal(mixedProof.restoreAuthorized,false);
   assert.deepEqual(await getSnapshot(p),mixed);
   console.log("BFIT_CURRENT_MIXED_SOURCE_HOLD_PASS; actual food record retained; workout-only review rejects mixed snapshot; no upload");
   const {mixedGuestSourceDigest,reviewMixedGuestSource}=await import("../provider-sandbox/customer-mixed-guest-source-review.mjs");
   const deviceOwner=await p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),n=await import("/bfit/app/nutrition/local-device-namespace.mjs");return n.localNutritionOwner(await a.inspectFixture(indexedDB)).owner;});
   const ctx={fictional:true,subject,deviceOwner,controlRevision:1,sessionEpoch:2,consentGeneration:3,accountFenced:false,deletionPending:false,syncState:"not-paused"};
   const consentForMixed=async s=>({subject,deviceOwner,controlRevision:1,sessionEpoch:2,consentGeneration:3,sourceRevision:s.revision,sourceDigest:await mixedGuestSourceDigest(s),explicitTraining:true,explicitNutrition:true});
   const validateNutrition=(k,v)=>p.evaluate(async ([key,raw])=>{const m=await import("/bfit/app/nutrition/nutrition-authority-bridge.mjs");return m.validateNutritionRow(key,raw);},[k,v]);
   const mixedArgs={context:ctx,consent:await consentForMixed(mixed),snapshot:mixed,reviewNative:createRequestSnapshotReview(await p.evaluate(()=>Date.now())).reviewNative,validateNutrition,readCurrentContext:async()=>ctx,readCurrentSnapshot:()=>getSnapshot(p)};
   const combined=await reviewMixedGuestSource(mixedArgs);
   assert.equal(combined.status,"mixed-guest-source-reviewed");
   assert.equal(combined.workoutRecords,addedRows.size);assert.equal(combined.nutritionRecords,1);
   assert.equal(combined.workoutDigest,additionProof.nextDigest);
   assert.equal(combined.sourceDigest,mixedArgs.consent.sourceDigest);
   for(const k of ["uploadAuthorized","restoreAuthorized","applyAuthorized","releaseAdmission"])assert.equal(combined[k],false);
   assert(!JSON.stringify(combined).includes("Bananas, raw"));
   const denials=[
    {...mixedArgs,consent:{...mixedArgs.consent,explicitNutrition:false}},
    {...mixedArgs,consent:{...mixedArgs.consent,explicitTraining:false}},
    {...mixedArgs,consent:{...mixedArgs.consent,sourceDigest:"0".repeat(64)}},
    {...mixedArgs,readCurrentContext:async()=>({...ctx,consentGeneration:4})},
    {...mixedArgs,readCurrentContext:async()=>({...ctx,accountFenced:true})},
    {...mixedArgs,readCurrentContext:async()=>({...ctx,deletionPending:true})},
    {...mixedArgs,readCurrentContext:async()=>({...ctx,syncState:"paused"})},
    {...mixedArgs,readCurrentSnapshot:async()=>({...mixed,revision:mixed.revision+1})}
   ];
   const foodRow=mixed.rows.find(([k])=>k.startsWith("bfit-nutrition-v1:"));
   const corrupted=structuredClone(mixed);corrupted.rows.find(([k])=>k===foodRow[0])[1]="null";
   const foreign=structuredClone(mixed);foreign.rows.find(([k])=>k===foodRow[0])[0]="bfit-nutrition-v1:device-00000000-0000-4000-8000-000000000000";
   const unknown={...mixed,rows:[...mixed.rows,["unknown-record","{}"]]};
   const missing={...mixed,rows:mixed.rows.filter(([k])=>k!==foodRow[0])};
   const extraFood={...mixed,rows:[...mixed.rows,["bfit-nutrition-v1:device-00000000-0000-4000-8000-000000000000",foodRow[1]]]};
   const noncanonical=structuredClone(mixed);noncanonical.rows.find(([k])=>k===foodRow[0])[1]=foodRow[1]+" ";
   for(const s of [corrupted,foreign,unknown,missing,extraFood,noncanonical])denials.push({...mixedArgs,snapshot:s,consent:await consentForMixed(s),readCurrentSnapshot:async()=>s});
   denials.push({...mixedArgs,snapshot:{...mixed,rows:[...mixed.rows,foodRow]}});
   for(const x of denials){const r=await reviewMixedGuestSource(x);assert.equal(r.status,"review-required");for(const k of ["uploadAuthorized","restoreAuthorized","applyAuthorized","releaseAdmission"])assert.equal(r[k],false);}
   assert.deepEqual(await getSnapshot(p),mixed);
   console.log("BFIT_CURRENT_MIXED_GUEST_REVIEW_PASS; actual workout and nutrition validators; separate consent; denials="+denials.length+"; exact source preserved; hosted=false");
   const {createMixedLinkReview}=await import("../provider-sandbox/customer-mixed-link-review.mjs");
   const internalAccount="33333333-3333-4333-8333-333333333333";
   let linkContext={...ctx,account:internalAccount},linkSnapshot=mixed;
   let destination={subject,account:internalAccount,verified:true,fresh:true,history:"verified-empty",revision:0,rows:[]};
   const link=createMixedLinkReview({readContext:async()=>linkContext,readSnapshot:async()=>linkSnapshot,readDestination:async()=>destination,reviewNative:mixedArgs.reviewNative,validateNutrition});
   const preview=async()=>{const r=await link.review();assert.equal(r.status,"mixed-link-preview");assert.equal(r.preview.workoutDigest,combined.workoutDigest);assert.equal(r.preview.nutritionSourceDigest,combined.nutritionDigest);assert.notEqual(r.preview.nutritionTargetDigest,r.preview.nutritionSourceDigest);assert(!JSON.stringify(r).includes("Bananas, raw"));return {...r.preview,explicitTraining:true,explicitNutrition:true};};
   const hold=async r=>{assert.equal(r.status,"review-required");for(const k of ["uploadAuthorized","restoreAuthorized","applyAuthorized","releaseAdmission"])assert.equal(r[k],false);};
   let ticket=await preview();
   const linkedMixed=await link.confirm(ticket);
   assert.equal(linkedMixed.status,"mixed-link-evidence-reviewed");
   for(const k of ["uploadAuthorized","restoreAuthorized","applyAuthorized","releaseAdmission"])assert.equal(linkedMixed[k],false);
   await hold(await link.confirm(ticket));
   for(const key of ["explicitTraining","explicitNutrition"]){ticket=await preview();await hold(await link.confirm({...ticket,[key]:false}));}
   ticket=await preview();await hold(await link.confirm({...ticket,nutritionTargetDigest:"0".repeat(64)}));
   ticket=await preview();link.reset();await hold(await link.confirm(ticket));
   ticket=await preview();linkSnapshot={...mixed,revision:mixed.revision+1};await hold(await link.confirm(ticket));linkSnapshot=mixed;
   ticket=await preview();linkContext={...linkContext,sessionEpoch:3};await hold(await link.confirm(ticket));linkContext={...ctx,account:internalAccount};
   ticket=await preview();destination={...destination,history:"verified-present",revision:1,rows:[foodRow]};await hold(await link.confirm(ticket));await hold(await link.review());
   destination={subject,account:internalAccount,verified:true,fresh:true,history:"verified-empty",revision:0,rows:[]};
   ticket=await preview();destination={...destination,account:"44444444-4444-4444-8444-444444444444"};await hold(await link.confirm(ticket));
   destination={subject,account:internalAccount,verified:true,fresh:true,history:"verified-empty",revision:0,rows:[]};
   ticket=await preview();const nextTicket=await preview();await hold(await link.confirm(ticket));await hold(await link.confirm(nextTicket));
   assert.deepEqual(await getSnapshot(p),mixed);
   console.log("BFIT_CURRENT_MIXED_LINK_PREVIEW_PASS; lossless namespace roundtrip; explicit consent; replay, stale source, existing destination and cross-account holds; no writes");
   if(process.env.BFIT_CUSTOMER_SUBSET_SQL==="1"){
    // Use a fresh fictional account identity for the isolated mixed SQL test.
    // The browser's native source and local device bundle are not modified.
    const prepared=JSON.parse(execFileSync("python3",["-m","technical.backend.check_current_mixed_initial_sql","prepare"],{encoding:"utf8",timeout:15000,maxBuffer:4096}));
    const sqlSubject=prepared.subject,sqlAccount=prepared.account;
    // Transfer the browser-created guest databases only, without credentials
    // or any modification of the guest rows, to the isolated account journey.
    const deviceState=(await p.context().storageState({indexedDB:true})).origins.find(o=>o.origin===new URL(p.url()).origin);
    assert(deviceState?.indexedDB?.length);
    writeFileSync(process.env.RUNNER_TEMP+"/bfit-mixed-device.json",JSON.stringify(deviceState.indexedDB),{flag:"wx",mode:0o600});
    const sqlContext={...ctx,...prepared};
    const sqlLink=createMixedLinkReview({includeReviewedRows:true,readContext:async()=>sqlContext,readSnapshot:()=>getSnapshot(p),readDestination:async()=>({subject:sqlSubject,account:sqlAccount,verified:true,fresh:true,history:"verified-empty",revision:0,rows:[]}),reviewNative:mixedArgs.reviewNative,validateNutrition});
    const observed=await sqlLink.review();assert.equal(observed.status,"mixed-link-preview");
    const confirmed=await sqlLink.confirm({...observed.preview,explicitTraining:true,explicitNutrition:true});assert.equal(confirmed.status,"mixed-link-evidence-reviewed");
    const bundle=await validateNutrition(...foodRow);bundle.owner=sqlSubject;bundle.nutrition.owner=sqlSubject;
    const target=["bfit-nutrition-v1:"+sqlSubject,JSON.stringify(bundle)];
    assert.equal(digest(JSON.stringify(target)),confirmed.binding.nutritionTargetDigest);
    assert.equal(JSON.stringify(await validateNutrition(...target)),target[1]);
    const native=JSON.parse(additionProof.nextRaw);assert.equal(digest(JSON.stringify(native)),confirmed.binding.workoutDigest);
    const rows=[...native,target].sort(([a],[b])=>a<b?-1:a>b?1:0);
    const raw=confirmed.reviewedRows;
    assert(!Object.hasOwn(observed.preview,"reviewedRows")&&!Object.hasOwn(observed,"reviewedRows"));
    assert(typeof raw==="string"&&raw===JSON.stringify(rows),"reviewed mixed rows differ from native reconstruction");
    assert.equal(digest(raw),confirmed.nextDigest);
    assert.equal(confirmed.uploadAuthorized,false);
    assert.equal((await sqlLink.confirm({...observed.preview,explicitTraining:true,explicitNutrition:true})).status,"review-required");
    console.log("BFIT_EXACT_MIXED_PAYLOAD_PASS; dual consent, exact native and mapped diary bytes, one-use review");
    // This is fixture-only reviewed content, not a client-supplied authorization.
    // Bind the expected destination account in the SQL fixture before writing.
    assert.deepEqual(await getSnapshot(p),mixed);
    // A second actual browser food entry, followed by independent native
    // replay on the account-mapped copy (not a local ownership change).
    await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
    await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
    if(process.env.BFIT_DIARY_HISTORY==="keep-both")await c.setOffline(true);
    await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("150");await diary.locator("#save-entry").click();
    await poll(async()=>{const q=await getSnapshot(p);const v=JSON.parse(q.rows.find(([k])=>k===foodRow[0])[1]);return v.nutrition.diary.entries.length===bundle.nutrition.diary.entries.length+1;},"second food entry persisted");
    const subsequent=await getSnapshot(p);
    if(process.env.BFIT_DIARY_HISTORY==="keep-both")await c.setOffline(false);
    const nextFood=subsequent.rows.find(([k])=>k===foodRow[0]);
    const nextBundle=await validateNutrition(...nextFood);nextBundle.owner=sqlSubject;nextBundle.nutrition.owner=sqlSubject;
    const nextRaw=JSON.stringify([...native,[target[0],JSON.stringify(nextBundle)]].sort(([a],[b])=>a<b?-1:a>b?1:0));
    const {reviewMixedDiaryAddition,reviewMixedWorkoutTransition,createDeviceAdmission}=await import("../provider-sandbox/customer-mixed-diary-increment-review.mjs");
    const replayDiary=(before,owner,entry)=>p.evaluate(async ([b,o,e])=>{const m=await import("/bfit/app/nutrition/nutrition-local-adapter.mjs");return m.transition(b,o,b.revision,{type:"diary",action:{type:"add",entry:e}});},[before,owner,entry]);
    const incrementArgs={subject:sqlSubject,priorRaw:raw,nextRaw,baseDigest:digest(raw),nextDigest:digest(nextRaw),validateNutrition,replayDiary};
    const increment=await reviewMixedDiaryAddition(incrementArgs);assert.equal(increment.status,"mixed-diary-addition-reviewed");
    const bad=structuredClone(nextBundle);bad.nutrition.diary.entries[0]=structuredClone(bad.nutrition.diary.entries.at(-1));
    const badRaw=JSON.stringify([...native,[target[0],JSON.stringify(bad)]].sort(([a],[b])=>a<b?-1:a>b?1:0));
    for(const x of [{...incrementArgs,nextDigest:"0".repeat(64)},{...incrementArgs,nextRaw:badRaw,nextDigest:digest(badRaw)},{...incrementArgs,replayDiary:async()=>bundle}]){
     assert.equal((await reviewMixedDiaryAddition(x)).status,"review-required");
    }
    assert([...addedRows].every(([k,v])=>new Map(subsequent.rows).get(k)===v));
    const sourceDigest=await mixedGuestSourceDigest(subsequent);
    // Prepare an exact, separately consented one-entry append on whichever
    // independent device wins the concurrent revision-two race.
    const followup=async(page,snapshot,localFood,priorRaw,label)=>{
     const local=await validateNutrition(...localFood);
     const entry=local.nutrition.diary.entries.at(-1);
     const prior=JSON.parse(new Map(JSON.parse(priorRaw)).get(target[0]));
     const mapped=await replayDiary(prior,sqlSubject,entry);
     const updated=JSON.stringify([...native,[target[0],JSON.stringify(mapped)]].sort(([a],[b])=>a<b?-1:a>b?1:0));
     const proof=await reviewMixedDiaryAddition({...incrementArgs,priorRaw,nextRaw:updated,baseDigest:digest(priorRaw),nextDigest:digest(updated)});
     assert.equal(proof.status,"mixed-diary-addition-reviewed");
     assert.deepEqual(await getSnapshot(page),snapshot);
     const profile=(await page.context().storageState({indexedDB:true})).origins.find(o=>o.origin===new URL(page.url()).origin);
     assert(profile?.indexedDB?.length);
     writeFileSync(process.env.RUNNER_TEMP+"/bfit-mixed-"+label+".json",JSON.stringify(profile.indexedDB),{flag:"wx",mode:0o600});
     return {...proof,sourceRevision:snapshot.revision,sourceDigest:await mixedGuestSourceDigest(snapshot),priorRaw,nextRaw:updated,label};
    };

    assert.deepEqual(await getSnapshot(p),subsequent);
    console.log("BFIT_CURRENT_MIXED_DIARY_REPLAY_PASS; actual second diary entry; sealed replay; no training changes");
    const {encodeDiaryDelta,applyDiaryDelta,reviewCheckpointTail}=await import("../provider-sandbox/customer-mixed-delta-history.mjs");
    const compact=await encodeDiaryDelta({...incrementArgs,baseRevision:1,sourceDigest});assert.equal(compact.status,"compact-delta-reviewed");
    assert.equal(await applyDiaryDelta({subject:sqlSubject,priorRaw:raw,baseRevision:1,delta:compact.delta}),nextRaw);
    const trustedCheckpoint={subject:sqlSubject,revision:1,digest:digest(raw)},trustedHead={subject:sqlSubject,revision:2,digest:digest(nextRaw)};
    const tailArgs={subject:sqlSubject,checkpoint:{...trustedCheckpoint,raw},tail:[compact.delta],trustedCheckpoint,trustedHead};
    assert.equal((await reviewCheckpointTail(tailArgs)).status,"compact-tail-integrity-verified");
    for(const delta of [{...compact.delta,entryRaw:"{}"},{...compact.delta,revision:3},{...compact.delta,oldBlobDigest:"0".repeat(64)},{...compact.delta,nextDigest:"0".repeat(64)},{...compact.delta,key:"bfit-first-pushup-v1"},{...compact.delta,extra:true}]){
     assert.equal(await applyDiaryDelta({subject:sqlSubject,priorRaw:raw,baseRevision:1,delta}),null);
     assert.equal((await reviewCheckpointTail({...tailArgs,tail:[delta]})).status,"review-required");
    }
    for(const invalid of [{...tailArgs,trustedCheckpoint:{...trustedCheckpoint,digest:"0".repeat(64)}},{...tailArgs,tail:[]},{...tailArgs,tail:[compact.delta,compact.delta]},{...tailArgs,trustedHead:{...trustedHead,subject:"11111111-1111-4111-8111-111111111111"}}])assert.equal((await reviewCheckpointTail(invalid)).status,"review-required");
    console.log("BFIT_CURRENT_COMPACT_DIARY_DELTA_PASS; actual sealed diary replay; exact reconstructed bytes; checkpoint receipt binding; 10 denials; no apply");
    const {partitionNativeDiary,reconstructNativeDiary,appendPartitionedDiary}=await import("../provider-sandbox/customer-partitioned-diary.mjs");
    const beforePartition=await partitionNativeDiary({subject:sqlSubject,nativeRaw:target[1],sourceDigest:digest(target[1]),validateNutrition});
    assert.equal(beforePartition.status,"partitioned-native-diary-reviewed");
    const partitionArgs={subject:sqlSubject,manifestRaw:beforePartition.manifestRaw,pages:beforePartition.pages,trustedManifestDigest:beforePartition.manifestDigest};
    assert.equal(await reconstructNativeDiary(partitionArgs),target[1]);
    const afterPartition=await appendPartitionedDiary({...partitionArgs,expectedRevision:bundle.revision,newEntry:nextBundle.nutrition.diary.entries.at(-1)});
    assert.equal(afterPartition.status,"partitioned-append-reviewed");
    assert.equal(await reconstructNativeDiary({subject:sqlSubject,manifestRaw:afterPartition.manifestRaw,pages:afterPartition.pages,trustedManifestDigest:afterPartition.manifestDigest}),JSON.stringify(nextBundle));
    assert.equal(await reconstructNativeDiary(partitionArgs),target[1]);
    assert.equal((await appendPartitionedDiary({...partitionArgs,expectedRevision:bundle.revision,newEntry:bundle.nutrition.diary.entries[0]})).status,"review-required");
    console.log("BFIT_CURRENT_PARTITIONED_DIARY_PASS; actual browser source; exact original and subsequent native bundle bytes; prior manifest preserved; duplicate held");
    const {reviewPartitionCutover}=await import("../provider-sandbox/customer-partition-cutover-review.mjs");
    const migrationHead={account:sqlAccount,subject:sqlSubject,revision:1,generation:0,digest:digest(raw),raw};
    const migrationShadow={account:sqlAccount,subject:sqlSubject,headRevision:1,headDigest:digest(raw),manifestRaw:beforePartition.manifestRaw,manifestDigest:beforePartition.manifestDigest,pages:beforePartition.pages};
    const migrationConsent={...prepared,headRevision:1,headDigest:digest(raw),manifestDigest:beforePartition.manifestDigest,explicitTraining:true,explicitNutrition:true,explicitPartitionConversion:true};
    const migrationFence={account:sqlAccount,subject:sqlSubject,headRevision:1,headDigest:digest(raw),sessionEpoch:sqlContext.sessionEpoch,legacyWritesBlocked:true,partitionWritesBlocked:true};
    // Fictional trusted adapters bound to independently observed browser
    // evidence only; this is not a claim of an actual DB write fence.
    const cutoverArgs={context:sqlContext,head:migrationHead,shadow:migrationShadow,consent:migrationConsent,reviewLegacyHistory:async h=>h.raw===raw&&h.digest===digest(raw)&&confirmed.status==="mixed-link-evidence-reviewed",reviewNative:async ({subject,raw:body,digest:hash})=>subject===sqlSubject&&hash===digest(body)&&body===JSON.stringify(JSON.parse(raw).filter(([k])=>k!==target[0])),readCurrentContext:async()=>sqlContext,readCurrentHead:async()=>migrationHead,readCurrentShadow:async()=>migrationShadow,readWriteFence:async()=>migrationFence};
    const cutoverResult=await reviewPartitionCutover(cutoverArgs);
    assert.equal(cutoverResult.status,"partition-cutover-reviewed");
    assert.equal(cutoverResult.nextRevision,2);
    assert.equal(cutoverResult.cutoverAuthorized,false);
    const {upgradePartitionOrdinals}=await import("../provider-sandbox/customer-partitioned-diary.mjs");
    const upgradedPart=await upgradePartitionOrdinals(partitionArgs);
    assert.equal(upgradedPart.status,"stable-ordinal-upgrade-reviewed");
    assert.equal(upgradedPart.manifestDigest,cutoverResult.nutritionManifestDigest);
    const cutoverRootRaw=JSON.stringify({domain:"customer-partition-root-v3",subject:sqlSubject,account:sqlAccount,revision:2,generation:1,legacyRevision:1,legacyDigest:digest(raw),workouts:JSON.parse(raw).filter(([k])=>k!==target[0]),workoutDigest:cutoverResult.workoutDigest,nutritionManifestDigest:upgradedPart.manifestDigest});
    assert.equal(digest(cutoverRootRaw),cutoverResult.rootDigest);
    const cutoverEvidence={manifestRaw:upgradedPart.manifestRaw,manifestDigest:upgradedPart.manifestDigest,rootRaw:cutoverRootRaw,rootDigest:cutoverResult.rootDigest};

    for(const bad of [{...cutoverArgs,consent:{...migrationConsent,explicitPartitionConversion:false}},{...cutoverArgs,reviewLegacyHistory:async()=>false},{...cutoverArgs,reviewNative:async()=>false},{...cutoverArgs,readWriteFence:async()=>({...migrationFence,legacyWritesBlocked:false})},{...cutoverArgs,readCurrentHead:async()=>({...migrationHead,revision:2})},{...cutoverArgs,readCurrentShadow:async()=>({...migrationShadow,manifestDigest:"0".repeat(64)})},{...cutoverArgs,readCurrentContext:async()=>({...sqlContext,deletionPending:true})},{...cutoverArgs,shadow:{...migrationShadow,pages:[]}}]){
     const denied=await reviewPartitionCutover(bad);assert.equal(denied.status,"review-required");assert.equal(denied.cutoverAuthorized,false);
    }
    console.log("BFIT_CURRENT_PARTITION_CUTOVER_REVIEW_PASS; actual browser source; fictional trusted fence; exact retained workout and nutrition bytes; eight denials; no cutover");



    // Construct two fictional branches from actual browser-observed workout
    // and nutrition transitions. Not a claim of two physical devices.
    const {reviewMixedReconciliation,reviewMixedDiaryRebase}=await import("../provider-sandbox/customer-mixed-reconciliation-review.mjs");
    const ordered=rows=>JSON.stringify(rows.sort(([a],[b])=>a<b?-1:a>b?1:0));
    const snap=(raw,revision)=>({subject:sqlSubject,revision,raw,digest:digest(raw)});
    const priorNative=JSON.parse(nextProof.nextRaw);
    const base=snap(ordered([...priorNative,target]),1);
    const left=snap(ordered([...priorNative,[target[0],JSON.stringify(nextBundle)]]),2);
    const right=snap(raw,2),merged=snap(nextRaw,3);
    const entry=structuredClone(nextBundle.nutrition.diary.entries.at(-1));entry.id="fictional-conflicting-entry";entry.meal=entry.meal==="Dinner"?"Lunch":"Dinner";
    const other=await replayDiary(bundle,sqlSubject,entry);
    const conflicting=snap(ordered([...priorNative,[target[0],JSON.stringify(other)]]),2);
    const receipt={subject:sqlSubject,account:sqlAccount,baseRevision:base.revision,baseDigest:base.digest};
    const consent=(l,r)=>({...prepared,baseDigest:base.digest,localDigest:l.digest,remoteDigest:r.digest,explicitTraining:true,explicitNutrition:true});
    const reviewBranch=async ({subject:who,base:b,branch:s})=>{
     if(who!==sqlSubject||b.raw!==base.raw)return false;
     if(s.raw===right.raw)return additionProof.status==="source-subset-reviewed"&&[...newRows].every(([k,v])=>addedRows.get(k)===v);
     const result=await reviewMixedDiaryAddition({subject:who,priorRaw:b.raw,nextRaw:s.raw,baseDigest:b.digest,nextDigest:s.digest,validateNutrition,replayDiary});
     return result.status==="mixed-diary-addition-reviewed";
    };
    const reviewCandidate=async ({subject:who,raw:body,digest:hash})=>{
     if(who!==sqlSubject||hash!==digest(body))return false;
     // Independently observe the exact combined browser result; pure
     // reconciliation does not decide native progression or safety.
     return [base,left,right,merged,conflicting].some(s=>s.raw===body);
    };
    const argsFor=(l,r)=>({context:sqlContext,base,local:l,remote:r,receipt,consent:consent(l,r),reviewBranch,reviewCandidate,readCurrentContext:async()=>sqlContext,readCurrentLocal:async()=>l,readCurrentRemote:async()=>r});
    for(const [l,r,expected] of [[left,right,merged],[right,left,merged],[left,base,left],[base,right,right],[left,left,left],[base,base,base]]){
     const result=await reviewMixedReconciliation(argsFor(l,r));assert.equal(result.status,"mixed-reconciliation-reviewed");assert.equal(result.candidateDigest,expected.digest);assert(!JSON.stringify(result).includes("Bananas, raw"));
     for(const k of ["uploadAuthorized","applyAuthorized","restoreAuthorized","releaseAdmission"])assert.equal(result[k],false);
    }
    const conflict=await reviewMixedReconciliation(argsFor(left,conflicting));assert.equal(conflict.status,"review-required");assert.equal(conflict.conflictCount,1);
    const missing=snap(ordered([...native.filter(([k])=>k!==priorNative[0][0]),target]),2);
    const valid=argsFor(left,right);
    const failures=[argsFor(left,missing),argsFor({...left,revision:1},right),argsFor({...base,revision:2},right),{...valid,receipt:{...receipt,baseDigest:"0".repeat(64)}},{...valid,receipt:{...receipt,account:sqlSubject}},{...valid,consent:{...valid.consent,explicitNutrition:false}},{...valid,consent:{...valid.consent,explicitTraining:false}},{...valid,reviewBranch:async()=>false},{...valid,reviewCandidate:async()=>false},{...valid,readCurrentLocal:async()=>conflicting},{...valid,readCurrentRemote:async()=>base},{...valid,readCurrentContext:async()=>({...sqlContext,sessionEpoch:sqlContext.sessionEpoch+1})},{...valid,readCurrentContext:async()=>({...sqlContext,deletionPending:true})}];
    for(const args of failures){const r=await reviewMixedReconciliation(args);assert.equal(r.status,"review-required");for(const k of ["uploadAuthorized","applyAuthorized","restoreAuthorized","releaseAdmission"])assert.equal(r[k],false);}
    // The review inputs cannot be changed after hashing has begun.
    const lateReceipt={...receipt,baseDigest:"0".repeat(64)};
    const receiptRace=reviewMixedReconciliation({...valid,receipt:lateReceipt});
    lateReceipt.baseDigest=receipt.baseDigest;
    assert.equal((await receiptRace).status,"review-required");
    const lateConsent={...valid.consent,explicitNutrition:false};
    const consentRace=reviewMixedReconciliation({...valid,consent:lateConsent});
    lateConsent.explicitNutrition=true;
    assert.equal((await consentRace).status,"review-required");
    // A stale observation must remain stale if its adapter mutates the
    // returned object while the other independent read is still pending.
    for(const side of ["local","remote"]){
     const expected=side==="local"?left:right;
     const mutable=structuredClone(base);
     let release;
     const gate=new Promise(resolve=>{release=resolve;});
     const first=async()=>{release();return mutable;};
     const second=async()=>{await gate;await new Promise(resolve=>setTimeout(resolve,0));Object.assign(mutable,expected);return side==="local"?right:left;};
     const r=await reviewMixedReconciliation({...valid,readCurrentLocal:side==="local"?first:second,readCurrentRemote:side==="remote"?first:second});
     assert.equal(r.status,"review-required");
    }
    assert.deepEqual(await getSnapshot(p),subsequent);
    console.log("BFIT_CURRENT_MIXED_RECONCILIATION_PASS; actual browser-derived branches; disjoint candidate, same-row conflict; denials="+(failures.length+5)+"; no apply");
    console.log("BFIT_RECONCILIATION_OBSERVATION_RACE_PASS; stale local and remote observation retained before peer read completes");
    // A second isolated native guest device contributes its own actual diary
    // entry. Keep both device-local authorities intact; account-mapped branch
    // replay is review-only, not restoration or synchronized storage.
    diaryHistory:{
    let peerDiaryEvidence,peerSaved,rebaseCandidates;
    const peerContext=await kind.launchPersistentContext(peerProfile,diskOptions);
    try{
     await peerContext.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(new URL("/bfit/app/",p.url()).href))return r.abort();const f=files.get(new URL(u).pathname.slice(prefix.length));return f?r.fulfill({contentType:mime(new URL(u).pathname),body:f}):r.abort();});
     const peer=await peerContext.newPage();peer.setDefaultTimeout(15000);
     await setup(peer);await go(peer,"nutrition/full-session-preview.html");
     const peerDiary=peer.frameLocator("#diary-frame");
     await peerDiary.locator("#mode").selectOption("search");await peerDiary.locator("#query").fill("banana");
     await peerDiary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
     if(process.env.BFIT_DIARY_HISTORY==="keep-both")await peerContext.setOffline(true);
     await peerDiary.locator("#food-unit").selectOption("g");await peerDiary.locator("#food-amount").fill("200");await peerDiary.locator("#save-entry").click();
     await peerDiary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
     const peerBefore=await getSnapshot(peer),peerFood=peerBefore.rows.find(([k])=>k.startsWith("bfit-nutrition-v1:"));
     assert(peerFood&&peerFood[0]!==foodRow[0],"separate native device namespace");
     const peerBundle=await peer.evaluate(async ([key,value])=>(await import("/bfit/app/nutrition/nutrition-authority-bridge.mjs")).validateNutritionRow(key,value),peerFood);
     assert.equal(peerBundle.nutrition.diary.entries.length,1);
     const independentEntry=peerBundle.nutrition.diary.entries[0];
     const peerMapped=await replayDiary(bundle,sqlSubject,independentEntry);
     const peerBranch=snap(ordered([...priorNative,[target[0],JSON.stringify(peerMapped)]]),2);
     const peerCombined=snap(ordered([...native,[target[0],JSON.stringify(peerMapped)]]),3);
     // Independently review the peer entry against the exact same mixed
     // account baseline used by the disposable SQL diary-append fixture.
     const alternate=await reviewMixedDiaryAddition({subject:sqlSubject,priorRaw:raw,nextRaw:peerCombined.raw,baseDigest:digest(raw),nextDigest:peerCombined.digest,validateNutrition,replayDiary});
     assert.equal(alternate.status,"mixed-diary-addition-reviewed");
     assert.notEqual(peerCombined.digest,digest(nextRaw));
     peerDiaryEvidence={raw:peerCombined.raw,digest:peerCombined.digest,sourceDigest:await mixedGuestSourceDigest(peerBefore)};
     const peerCandidate=async ({subject:who,raw:body,digest:hash})=>who===sqlSubject&&hash===digest(body)&&[peerBranch,peerCombined].some(s=>s.raw===body);
     const peerArgs={...argsFor(peerBranch,right),reviewCandidate:peerCandidate,
      readCurrentLocal:async()=>{assert.deepEqual(await getSnapshot(peer),peerBefore);return peerBranch;},
      readCurrentRemote:async()=>{assert.deepEqual(await getSnapshot(p),subsequent);return right;}};
     const disjoint=await reviewMixedReconciliation(peerArgs);
     assert.equal(disjoint.status,"mixed-reconciliation-reviewed");assert.equal(disjoint.candidateDigest,peerCombined.digest);
     const collision=await reviewMixedReconciliation({...argsFor(left,peerBranch),reviewCandidate:peerCandidate});
     assert.equal(collision.status,"review-required");assert.equal(collision.conflictCount,1);
     const rebaseArgs={...argsFor(peerBranch,left),replayDiary,
      decision:{choice:"keep-both-diary-additions",baseDigest:base.digest,localDigest:peerBranch.digest,remoteDigest:left.digest,explicit:true},
      reviewRebased:async x=>(await reviewMixedDiaryAddition({...x,validateNutrition,replayDiary})).status==="mixed-diary-addition-reviewed",
      readCurrentLocal:async()=>{assert.deepEqual(await getSnapshot(peer),peerBefore);return peerBranch;},
      readCurrentRemote:async()=>{assert.deepEqual(await getSnapshot(p),subsequent);return left;}};
     const expectedRebase=await replayDiary(nextBundle,sqlSubject,independentEntry);
     const expectedRaw=ordered([...priorNative,[target[0],JSON.stringify(expectedRebase)]]);
     const plan=await reviewMixedDiaryRebase(rebaseArgs);
     assert.equal(plan.status,"mixed-diary-rebase-reviewed");
     assert.equal(plan.candidateDigest,digest(expectedRaw));assert.equal(plan.retainedEntries,expectedRebase.nutrition.diary.entries.length);
     assert.deepEqual(expectedRebase.nutrition.diary.entries,[...nextBundle.nutrition.diary.entries,independentEntry]);
     assert.equal(plan.proposedRevision,left.revision+1);
     for(const k of ["uploadAuthorized","applyAuthorized","restoreAuthorized","releaseAdmission"])assert.equal(plan[k],false);
     for(const invalid of [
      {...rebaseArgs,decision:{...rebaseArgs.decision,explicit:false}},
      {...rebaseArgs,decision:{...rebaseArgs.decision,remoteDigest:"0".repeat(64)}},
      {...rebaseArgs,decision:{...rebaseArgs.decision,choice:"overwrite-account"}},
      {...rebaseArgs,reviewBranch:async()=>false},
      {...rebaseArgs,reviewRebased:async()=>false},
      {...rebaseArgs,replayDiary:async()=>nextBundle},
      {...rebaseArgs,readCurrentLocal:async()=>left},
      {...rebaseArgs,readCurrentContext:async()=>({...sqlContext,deletionPending:true})}
     ])assert.equal((await reviewMixedDiaryRebase(invalid)).status,"review-required");
     assert.deepEqual(await getSnapshot(peer),peerBefore);
     assert.deepEqual(await getSnapshot(p),subsequent);
     console.log("BFIT_MIXED_DIARY_EXPLICIT_REBASE_REVIEW_PASS; independently observed diary additions retained in replayed proposal, exact digest, eight denials, no apply");
     // The current explicitly labelled latest-food-entry save already
     // appends to the verified account head. Confirm that the existing
     // admission path derives exactly the same keep-both proposal from
     // the original native peer source, without inventing a new writer.
     const sessionId="88888888-8888-4888-8888-888888888888",requestId="99999999-9999-4999-8999-999999999999";
     const control={lifecycle:"active",enabled:true,identityRevision:prepared.controlRevision,consentRevision:prepared.consentGeneration,epoch:prepared.sessionEpoch};
     const admissionFor=destination=>createDeviceAdmission({fictional:true,subject:sqlSubject,account:sqlAccount,session:sessionId,requestId,
      base:{subject:sqlSubject,account:sqlAccount,revision:destination.revision,digest:destination.digest,rows:JSON.parse(destination.raw)},
      reviewNative:mixedArgs.reviewNative,validateNutrition,replayDiary,createMixedLinkReview,reviewCustomerNativeSource,mixedGuestSourceDigest,
      reviewStrength:async()=>false});
     const admit=admissionFor(left);
     const request={operation:"review-mixed-diary",account:sqlAccount,sourceRevision:peerBefore.revision,sourceDigest:await mixedGuestSourceDigest(peerBefore),
      explicitTraining:true,explicitNutrition:true,source:peerBefore};
     const invocation={subject:sqlSubject,session:sessionId,request,control};
     const admitted=await admit(invocation);
     assert.equal(admitted?.status,"mixed-diary-addition-reviewed");
     assert.equal(admitted.baseRevision,left.revision);assert.equal(admitted.baseDigest,left.digest);
     assert.equal(admitted.nextDigest,plan.candidateDigest);assert.equal(admitted.nextRaw,expectedRaw);
     const confirmation={operation:"mixed-diary-add",account:sqlAccount,request:requestId,sourceRevision:request.sourceRevision,sourceDigest:request.sourceDigest,
      explicitTraining:true,explicitNutrition:true,nextDigest:plan.candidateDigest};
     const consume={...invocation,request:confirmation};
     assert.deepEqual(await admit(consume),admitted);
     assert.equal(await admit({...consume,control:{...control,epoch:control.epoch+1}}),null);
     assert.equal(await admit({...consume,request:{...confirmation,nextDigest:"0".repeat(64)}}),null);
     assert.equal(await admit({...consume,session:requestId}),null);
     assert.equal(await admissionFor(snap(expectedRaw,left.revision+1))(invocation),null);
     assert.deepEqual(await getSnapshot(peer),peerBefore);assert.deepEqual(await getSnapshot(p),subsequent);
     console.log("BFIT_MIXED_DIARY_REBASE_ADMISSION_MATCH_PASS; existing explicit latest-entry admission matches reviewed keep-both digest, stale fence and duplicate denied, no write");
     // The actual SQL race uses the full mixed head, including its other
     // programs. Independently prepare the losing entry against either
     // possible winner, using the existing explicit admission path.
     rebaseCandidates=[];
     for(const [winnerRaw,source,localEntry] of [[nextRaw,peerBefore,independentEntry],[peerCombined.raw,subsequent,nextBundle.nutrition.diary.entries.at(-1)]]){
      const destination=snap(winnerRaw,2),sourceDigest=await mixedGuestSourceDigest(source);
      const candidate=await admissionFor(destination)({...invocation,request:{...request,source,sourceRevision:source.revision,sourceDigest}});
      assert.equal(candidate?.status,"mixed-diary-addition-reviewed");
      const beforeRows=new Map(JSON.parse(winnerRaw)),afterRows=new Map(JSON.parse(candidate.nextRaw));
      const winnerBundle=JSON.parse(beforeRows.get(target[0])),both=JSON.parse(afterRows.get(target[0]));
      assert.deepEqual(both.nutrition.diary.entries,[...winnerBundle.nutrition.diary.entries,localEntry]);
      assert.equal(beforeRows.size,afterRows.size);assert([...beforeRows].every(([k,v])=>k===target[0]||afterRows.get(k)===v));
      assert.equal(candidate.baseDigest,destination.digest);assert.equal(digest(candidate.nextRaw),candidate.nextDigest);
      rebaseCandidates.push({sourceRevision:source.revision,serverTime:additionClock,baseDigest:candidate.baseDigest,priorRaw:winnerRaw,nextRaw:candidate.nextRaw,nextDigest:candidate.nextDigest,sourceDigest});
     }
     assert.deepEqual(await getSnapshot(peer),peerBefore);assert.deepEqual(await getSnapshot(p),subsequent);
     await peerContext.setOffline(true);assert.deepEqual(await getSnapshot(peer),peerBefore);
     await peerContext.setOffline(false);await peer.reload();
     await peerDiary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
     assert.deepEqual(await getSnapshot(peer),peerBefore);
     assert.deepEqual(await getSnapshot(p),subsequent);
     if(process.env.BFIT_DIARY_HISTORY==="keep-both"){
      // Preserve both original disks before the standard job's later edits.
      const {renameSync}=await import("node:fs");
      await peerContext.close();await c.close();
      for(const [label,path,state] of [["primary",primaryProfile,subsequent],["peer",peerProfile,peerBefore]]){
       const disk=process.env.RUNNER_TEMP+"/bfit-account-disk-"+label;
       renameSync(path,disk);writeFileSync(disk+".sha256",digest(JSON.stringify(state)),{flag:"wx"});
      }
      writeFileSync(process.env.RUNNER_TEMP+"/bfit-mixed-link-fixture.json",JSON.stringify({
       ...prepared,serverTime:additionClock,reviewBinding:confirmed.binding,reviewSource:JSON.stringify({schema:1,revision:mixed.revision,quarantined:false,rows:mixed.rows.slice().sort(([a],[b])=>a<b?-1:a>b?1:0)}),sourceDigest:confirmed.binding.sourceDigest,
       nutritionDigest:confirmed.binding.nutritionTargetDigest,workoutDigest:confirmed.binding.workoutDigest,raw,digest:confirmed.nextDigest,
       increment:{raw:nextRaw,digest:digest(nextRaw),sourceDigest},peerDiary:peerDiaryEvidence,rebaseCandidates
      }),{flag:"wx",mode:0o600});
      break diaryHistory;
     }
     // Change only the peer through its normal native form while offline.
     // Rechecking the old branch must fail; both real guest records survive.
     await peerContext.setOffline(true);
     await peer.waitForFunction(()=>!navigator.onLine);
     await peerDiary.locator("#mode").selectOption("search");await peerDiary.locator("#query").fill("banana");
     await peerDiary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
     await peerDiary.locator("#food-unit").selectOption("g");await peerDiary.locator("#food-amount").fill("250");await peerDiary.locator("#save-entry").click();
     await poll(async()=>{const q=await getSnapshot(peer);return JSON.parse(q.rows.find(([k])=>k===peerFood[0])[1]).nutrition.diary.entries.length===2;},"peer additional entry persisted");
     const changedPeer=await getSnapshot(peer);
     peerSaved=structuredClone(changedPeer);
     await peerContext.setOffline(false);
     await peer.waitForFunction(()=>navigator.onLine);
     peerDiaryEvidence.follow=await followup(peer,changedPeer,changedPeer.rows.find(([k])=>k===peerFood[0]),peerCombined.raw,"peer");
     const offlineBranch=await validateNutrition(...changedPeer.rows.find(([k])=>k===peerFood[0]));
     offlineBranch.owner=sqlSubject;offlineBranch.nutrition.owner=sqlSubject;
     peerDiaryEvidence.offlineDigest=digest(JSON.stringify(offlineBranch));
     assert.notDeepEqual(changedPeer,peerBefore);
     assert.equal((await reviewMixedReconciliation(peerArgs)).status,"review-required");
     assert.deepEqual(await getSnapshot(peer),changedPeer);
     assert.deepEqual(await getSnapshot(p),subsequent);
     console.log("BFIT_TWO_NATIVE_GUEST_MIXED_REVIEW_PASS; independent browser nutrition input; disjoint branch review; divergent diary held; offline reconnect; stale peer held; both local snapshots preserved; no apply");
    }finally{await peerContext.close();}

    const extraProgram=cases.find(c=>c.id==="first-pistol-squat");assert(extraProgram&&!addedRows.has(extraProgram.key));
    await extraProgram.run(p);
    const later=await getSnapshot(p),laterClock=await p.evaluate(()=>Date.now());
    const familyDevice=(await p.context().storageState({indexedDB:true})).origins.find(o=>o.origin===new URL(p.url()).origin);
    assert(familyDevice?.indexedDB?.length);
    writeFileSync(process.env.RUNNER_TEMP+"/bfit-mixed-family.json",JSON.stringify(familyDevice.indexedDB),{flag:"wx",mode:0o600});
    const laterProof=await reviewCustomerNativeSource({subject:sqlSubject,snapshot:{...later,rows:later.rows.filter(([k])=>k!==foodRow[0])},reviewNative:createRequestSnapshotReview(laterClock).reviewNative});
    assert.equal(laterProof.status,"source-subset-reviewed");
    const laterRows=new Map(JSON.parse(laterProof.nextRaw));assert.equal(laterRows.size,addedRows.size+1);
    assert([...addedRows].every(([k,v])=>laterRows.get(k)===v));
    assert(extraProgram.verify(JSON.parse(laterRows.get(extraProgram.key))));
    assert.equal(new Map(later.rows).get(foodRow[0]),nextFood[1]);
    const familyRaw=ordered([...laterRows,[target[0],JSON.stringify(nextBundle)]]);
    const familyEvidence={raw:familyRaw,digest:digest(familyRaw),sourceDigest:await mixedGuestSourceDigest(later),key:extraProgram.key};
    console.log("BFIT_CURRENT_MIXED_FAMILY_REVIEW_PASS; actual additional pistol program; unchanged diary and prior training");
    const workoutReplay=await replay_first_push_up(p,later,new URL("../../",p.url()).href,name);
    const progressed=await getSnapshot(p),progressClock=await p.evaluate(()=>Date.now());
    const editedDevice=(await p.context().storageState({indexedDB:true})).origins.find(o=>o.origin===new URL(p.url()).origin);
    assert(editedDevice?.indexedDB?.length);
    writeFileSync(process.env.RUNNER_TEMP+"/bfit-mixed-workout.json",JSON.stringify(editedDevice.indexedDB),{flag:"wx",mode:0o600});
    const progressedProof=await reviewCustomerNativeSource({subject:sqlSubject,snapshot:{...progressed,rows:progressed.rows.filter(([k])=>k!==foodRow[0])},reviewNative:createRequestSnapshotReview(progressClock).reviewNative});
    assert.equal(progressedProof.status,"source-subset-reviewed");
    const progressRows=new Map(JSON.parse(progressedProof.nextRaw)),progressKey="bfit-first-pushup-v1";
    assert.equal(progressRows.size,laterRows.size);
    assert([...laterRows].every(([k,v])=>k===progressKey?progressRows.get(k)!==v:progressRows.get(k)===v));
    const progressReview=await workoutReplay({key:progressKey,prior:laterRows.get(progressKey),next:progressRows.get(progressKey)});
    assert.equal(progressReview.status,"milestone-transition-reviewed");
    assert.equal(progressReview.derived,progressRows.get(progressKey));
    assert.equal(new Map(progressed.rows).get(foodRow[0]),nextFood[1]);
    const workoutUpdate={rows:JSON.parse(progressedProof.nextRaw),sourceDigest:await mixedGuestSourceDigest(progressed),key:progressKey};
    // Bind the mixed transition to the actual sealed source and replay
    // before either workout is eligible for downstream SQL qualification.
    const workoutAuthority=async t=>{
     if(t.subject!==sqlSubject||t.baseDigest!==digest(t.priorRaw)||t.nextDigest!==digest(t.nextRaw))return false;
     if(t.operation==="add-family")return t.key===extraProgram.key&&t.priorRaw===additionProof.nextRaw&&t.nextRaw===laterProof.nextRaw&&
      extraProgram.verify(JSON.parse(new Map(JSON.parse(t.nextRaw)).get(t.key)))===true;
     return t.operation==="increment"&&t.key===progressKey&&t.priorRaw===laterProof.nextRaw&&t.nextRaw===progressedProof.nextRaw&&
      progressReview.status==="milestone-transition-reviewed"&&progressReview.derived===new Map(JSON.parse(t.nextRaw)).get(t.key);
    };
    const progressedMixed=ordered([...progressRows,[target[0],JSON.stringify(nextBundle)]]);
    for(const [operation,key,priorRaw,updated] of [["add-family",extraProgram.key,nextRaw,familyRaw],["increment",progressKey,familyRaw,progressedMixed]]){
     const request={subject:sqlSubject,priorRaw,nextRaw:updated,baseDigest:digest(priorRaw),nextDigest:digest(updated),reviewNativeTransition:workoutAuthority};
     const reviewed=await reviewMixedWorkoutTransition(request);
     assert.equal(reviewed.status,"mixed-workout-transition-reviewed");
     assert.equal(reviewed.operation,operation);assert.equal(reviewed.changedKey,key);
     assert.equal(reviewed.uploadAuthorized,false);assert.equal(reviewed.applyAuthorized,false);
     for(const changed of [{reviewNativeTransition:async()=>false},{baseDigest:"0".repeat(64)},{priorRaw:raw,baseDigest:digest(raw)}]){
      assert.equal((await reviewMixedWorkoutTransition({...request,...changed})).status,"review-required");
     }
    }
    console.log("BFIT_SEALED_MIXED_WORKOUT_PASS; real pistol family and push-up replay, nutrition drift, stale base and refused authority held");
    console.log("BFIT_CURRENT_PARTITION_WORKOUT_UPDATE_REVIEW_PASS; third actual native pushup session; exact replay; unrelated workout and nutrition preserved");
    await go(p,"nutrition/full-session-preview.html");
    await c.setOffline(true);await p.waitForFunction(()=>!navigator.onLine);
    await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
    await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
    await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("175");await diary.locator("#save-entry").click();
    await poll(async()=>JSON.parse((await getSnapshot(p)).rows.find(([k])=>k===foodRow[0])[1]).nutrition.diary.entries.length===3,"third food entry persisted");
    const third=await getSnapshot(p);
    await c.setOffline(false);await p.waitForFunction(()=>navigator.onLine);
    const follow=await followup(p,third,third.rows.find(([k])=>k===foodRow[0]),nextRaw,"primary");
    // Preserve the actual winning diary. Only add the new native program
    // from the separate, sealed workout review at the matching source revision.
    for(const parent of [follow,peerDiaryEvidence.follow]){
     const priorRaw=parent.nextRaw;
     const updated=ordered([...JSON.parse(priorRaw),[extraProgram.key,laterRows.get(extraProgram.key)]]);
     const checked=await reviewMixedWorkoutTransition({subject:sqlSubject,priorRaw,nextRaw:updated,baseDigest:digest(priorRaw),nextDigest:digest(updated),reviewNativeTransition:workoutAuthority});
     assert.equal(checked.status,"mixed-workout-transition-reviewed");assert.equal(checked.operation,"add-family");
     parent.program={...checked,sourceRevision:later.revision,sourceDigest:familyEvidence.sourceDigest,priorRaw,nextRaw:updated,label:"family",serverTime:laterClock};
     const edited=ordered([...progressRows,[target[0],new Map(JSON.parse(updated)).get(target[0])]]);
     parent.edit={label:"workout",serverTime:progressClock,sourceRevision:progressed.revision,sourceDigest:workoutUpdate.sourceDigest,
      priorRaw:updated,nextRaw:edited,baseDigest:digest(updated),nextDigest:digest(edited)};
    }
    // Terminate both disk-backed contexts. Reopen the SAME two profiles
    // in both orders, with no IndexedDB import or snapshot injection.
    // Read the native authority and real diary page, retaining distinct
    // device ownership and exact independently edited rows.
    assert(peerSaved);
    const sealedAppPrefix=new URL("/bfit/app/",p.url()).href;
    await c.close();
    const profiles={primary:{path:primaryProfile,expected:third},peer:{path:peerProfile,expected:peerSaved}};
    for(const order of [["primary","peer"],["peer","primary"]]){
     const reopened=[];
     try{
      for(const label of order){
       const {path,expected}=profiles[label];
       const disk=await kind.launchPersistentContext(path,diskOptions);reopened.push(disk);
       await disk.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(sealedAppPrefix))return r.abort();const f=files.get(new URL(u).pathname.slice(prefix.length));return f?r.fulfill({contentType:mime(new URL(u).pathname),body:f}):r.abort();});
       const page=disk.pages()[0]??await disk.newPage();page.setDefaultTimeout(15000);
       // Enter through the regular training shell before opening nutrition,
       // exactly as a returning device user would. Test storage independently
       // of the currently selected diary day; never reseed the reopened profile.
       await go(page,"app/index.html#today");
       const observed=await getSnapshot(page);
       assert.equal(JSON.stringify(observed),JSON.stringify(expected),"disk restart native snapshot mismatch: "+label);
       const food=expected.rows.find(([key])=>key.startsWith("bfit-nutrition-v1:"));
       assert(food);
       const entries=JSON.parse(food[1]).nutrition.diary.entries;
       assert(entries.length>0);
       const savedDate=entries.at(-1).date;
       console.log("BFIT_DISK_RESTART_NATIVE_READBACK; profile="+label+"; entries="+entries.length+"; exact=true");
       await go(page,"nutrition/full-session-preview.html");
       const diaryFrame=page.frameLocator("#diary-frame"),dateControl=diaryFrame.locator("#date");
       try{
        await dateControl.waitFor({state:"visible"});
        if(await dateControl.inputValue()!==savedDate){
         await dateControl.fill(savedDate);
         await dateControl.dispatchEvent("change");
        }
        await diaryFrame.locator("#history").getByText("Bananas, raw",{exact:true}).first().waitFor();
       }catch(e){
        const details=await page.evaluate(()=>({
         workspaceVisible:!document.querySelector("#workspace")?.hidden,
         unavailableVisible:!document.querySelector("#unavailable")?.hidden,
         diaryLoaded:!!document.querySelector("#diary-frame")?.contentDocument?.querySelector("#date"),
         historyPresent:!!document.querySelector("#diary-frame")?.contentDocument?.querySelector("#history")
        })).catch(()=>null);
        console.error("BFIT_DISK_RESTART_DISPLAY_HOLD; profile="+label+"; "+JSON.stringify(details));
        throw e;
       }
       assert.equal(JSON.stringify(await getSnapshot(page)),JSON.stringify(expected),"diary display changed native records");
       await disk.setOffline(true);await page.waitForFunction(()=>!navigator.onLine);
       assert.deepEqual(await getSnapshot(page),expected);
       await disk.setOffline(false);await page.waitForFunction(()=>navigator.onLine);
       assert.deepEqual(await getSnapshot(page),expected);
      }
     }finally{for(const disk of reopened.reverse())await disk.close();}
    }
    console.log("BFIT_TWO_DISK_NATIVE_RECONNECT_PASS; independent offline food edits, terminated disk profiles, both restart orders, exact native records and namespaces; no account apply");
    const {renameSync}=await import("node:fs");
    for(const [label,{path,expected}] of Object.entries(profiles)){
     // Move closed profiles, not snapshot imports. The next CI stage opens
     // these exact directories. Store only the expected digest for readback.
     renameSync(path,process.env.RUNNER_TEMP+"/bfit-account-disk-"+label);
     writeFileSync(process.env.RUNNER_TEMP+"/bfit-account-disk-"+label+".sha256",digest(JSON.stringify(expected)),{flag:"wx",mode:0o600});
    }
    const primaryMapped=JSON.parse(third.rows.find(([k])=>k===foodRow[0])[1]);
    primaryMapped.owner=sqlSubject;primaryMapped.nutrition.owner=sqlSubject;
    const primaryOfflineDigest=digest(JSON.stringify(primaryMapped));
    assert(!new Map(peerSaved.rows).has(extraProgram.key));
    const peerCatchup={sourceRevision:peerSaved.revision,sourceDigest:await mixedGuestSourceDigest(peerSaved)};
    writeFileSync(process.env.RUNNER_TEMP+"/bfit-mixed-link-fixture.json",JSON.stringify({...prepared,serverTime:additionClock,reviewBinding:confirmed.binding,reviewSource:JSON.stringify({schema:1,revision:mixed.revision,quarantined:false,rows:mixed.rows.slice().sort(([a],[b])=>a<b?-1:a>b?1:0)}),sourceDigest:confirmed.binding.sourceDigest,nutritionDigest:confirmed.binding.nutritionTargetDigest,workoutDigest:confirmed.binding.workoutDigest,raw,digest:confirmed.nextDigest,increment:{raw:nextRaw,digest:digest(nextRaw),sourceDigest,follow},peerDiary:peerDiaryEvidence,rebaseCandidates,primaryOfflineDigest,peerCatchup,family:familyEvidence,workoutUpdate,compactDelta:compact.delta,cutover:cutoverEvidence,partitions:[beforePartition,afterPartition].map(({manifestRaw,manifestDigest,pages})=>({manifestRaw,manifestDigest,pages}))}),{flag:"wx",mode:0o600});

    }
   }



`+anchor);
cpSync("combined-guest-release2-source","account-release2-source",{recursive:true,force:false,errorOnExist:true});
writeFileSync(temp,s,{flag:"wx"});
try{
 const run=spawnSync(process.execPath,[temp],{stdio:"inherit",env:{...process.env,BFIT_CUSTOMER_SUBSET_SOURCE:"1"}});
 assert.equal(run.status,0,"Current native runtime qualification");
}finally{unlinkSync(temp);}
