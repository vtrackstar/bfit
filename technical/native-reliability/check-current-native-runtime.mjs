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
    const sqlContext={...ctx,...prepared};
    const sqlLink=createMixedLinkReview({readContext:async()=>sqlContext,readSnapshot:()=>getSnapshot(p),readDestination:async()=>({subject:sqlSubject,account:sqlAccount,verified:true,fresh:true,history:"verified-empty",revision:0,rows:[]}),reviewNative:mixedArgs.reviewNative,validateNutrition});
    const observed=await sqlLink.review();assert.equal(observed.status,"mixed-link-preview");
    const confirmed=await sqlLink.confirm({...observed.preview,explicitTraining:true,explicitNutrition:true});assert.equal(confirmed.status,"mixed-link-evidence-reviewed");
    const bundle=await validateNutrition(...foodRow);bundle.owner=sqlSubject;bundle.nutrition.owner=sqlSubject;
    const target=["bfit-nutrition-v1:"+sqlSubject,JSON.stringify(bundle)];
    assert.equal(digest(JSON.stringify(target)),confirmed.binding.nutritionTargetDigest);
    assert.equal(JSON.stringify(await validateNutrition(...target)),target[1]);
    const native=JSON.parse(additionProof.nextRaw);assert.equal(digest(JSON.stringify(native)),confirmed.binding.workoutDigest);
    const rows=[...native,target].sort(([a],[b])=>a<b?-1:a>b?1:0),raw=JSON.stringify(rows);
    // This is fixture-only reviewed content, not a client-supplied authorization.
    // Bind the expected destination account in the SQL fixture before writing.
    assert.deepEqual(await getSnapshot(p),mixed);
    // A second actual browser food entry, followed by independent native
    // replay on the account-mapped copy (not a local ownership change).
    await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
    await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
    await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("150");await diary.locator("#save-entry").click();
    await poll(async()=>{const q=await getSnapshot(p);const v=JSON.parse(q.rows.find(([k])=>k===foodRow[0])[1]);return v.nutrition.diary.entries.length===bundle.nutrition.diary.entries.length+1;},"second food entry persisted");
    const subsequent=await getSnapshot(p);
    const nextFood=subsequent.rows.find(([k])=>k===foodRow[0]);
    const nextBundle=await validateNutrition(...nextFood);nextBundle.owner=sqlSubject;nextBundle.nutrition.owner=sqlSubject;
    const nextRaw=JSON.stringify([...native,[target[0],JSON.stringify(nextBundle)]].sort(([a],[b])=>a<b?-1:a>b?1:0));
    const {reviewMixedDiaryAddition}=await import("../provider-sandbox/customer-mixed-diary-increment-review.mjs");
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
    writeFileSync(process.env.RUNNER_TEMP+"/bfit-mixed-link-fixture.json",JSON.stringify({...prepared,sourceDigest:confirmed.binding.sourceDigest,nutritionDigest:confirmed.binding.nutritionTargetDigest,workoutDigest:confirmed.binding.workoutDigest,raw,digest:digest(raw),increment:{raw:nextRaw,digest:digest(nextRaw),sourceDigest}}),{flag:"wx",mode:0o600});
    assert.deepEqual(await getSnapshot(p),subsequent);
    console.log("BFIT_CURRENT_MIXED_DIARY_REPLAY_PASS; actual second diary entry; sealed replay; no training changes");
   }



`+anchor);
cpSync("combined-guest-release2-source","account-release2-source",{recursive:true,force:false,errorOnExist:true});
writeFileSync(temp,s,{flag:"wx"});
try{
 const run=spawnSync(process.execPath,[temp],{stdio:"inherit",env:{...process.env,BFIT_CUSTOMER_SUBSET_SOURCE:"1"}});
 assert.equal(run.status,0,"Current native runtime qualification");
}finally{unlinkSync(temp);}
