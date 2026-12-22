// Test-only adaptation of pinned upstream fixture; never installs a production writer.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {chromium} from "playwright";
const source=".qa-upstream/technical/native-reliability/common-transaction.fixture.mjs";
const temporary="technical/nutrition/.common-authority-test-only.mjs";
const bytes=readFileSync(source),hash=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
assert.equal(hash,"d956379e4112e4a45edc2f822ed29d5889fe3289","upstream changed: review contract");
const text=bytes.toString("utf8"),anchor='||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);';
const prefix='/^(bfit-workout-v1:|bfit-paid-attempt-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/';
assert.ok(text.includes(anchor)&&text.includes(prefix));
const adapted='import {validateNutritionRow} from "./nutrition-authority-bridge.mjs";\n'+text.replace(prefix,'/^(bfit-nutrition-v1:|bfit-workout-v1:|bfit-paid-attempt-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/').replace(anchor,anchor+'if(pair[0].startsWith("bfit-nutrition-v1:"))validateNutritionRow(pair[0],pair[1]);');
writeFileSync(temporary,adapted,{flag:"wx"});
const url="http://127.0.0.1:8804",server=spawn("python3",["-m","http.server","8804","--bind","127.0.0.1"],{stdio:"ignore"});let browser;
try{
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(url+"/technical/nutrition/nutrition-preview.html")).ok){ready=true;break;}}catch{}await sleep(200);}assert.ok(ready);
 browser=await chromium.launch({headless:true});
 // Real diary and habit controls, with the same adapted IndexedDB authority.
 const uiContext=await browser.newContext({viewport:{width:390,height:844}}),ui=await uiContext.newPage();
 try{
  const target=url+"/technical/nutrition/full-session-preview.html?persistent=1";
  await ui.goto(target);
  const diary=ui.frameLocator("#diary-frame"),habit=ui.frameLocator("#habit-frame");
  await diary.locator("#note-name").fill("Fictional persistent lunch");
  await diary.locator("#save-entry").click();
  await diary.getByText("Fictional persistent lunch",{exact:true}).waitFor();
  await ui.locator("#habit-tab").click();
  await habit.getByText("Shop and prepare (7)",{exact:true}).click();
  await habit.getByRole("button",{name:"Choose this habit: Pack a meal or snack"}).click();
  await habit.locator("#add-habit").click();
  await habit.getByRole("button",{name:"Mark done: Pack a meal or snack"}).click();
  await habit.locator("#status").getByText("Check-in recorded.",{exact:true}).waitFor();
  await habit.getByRole("button",{name:"Mark done: Pack a meal or snack"}).and(habit.locator('[aria-pressed="true"]')).waitFor();
  await ui.reload();
  await diary.getByText("Fictional persistent lunch",{exact:true}).waitFor();
  await ui.locator("#summary-tab").click();
  await ui.getByText("Food entries today: 1",{exact:true}).waitFor();
  await ui.getByText("Habit check-ins marked done: 1",{exact:true}).waitFor();
  console.log("PASS persistent diary and habit interface reload; fictional only");
  const sentinel=await ui.evaluate(async()=>{
   const a=await import("/technical/nutrition/.common-authority-test-only.mjs"),s=await a.inspectFixture(indexedDB);
   return a.mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide(storage){storage.setItem("bfit-workout-v1:export-delete-sentinel","fictional workout");return {ok:true};}});
  });
  assert.equal(sentinel.ok,true);
  const cancelDialog=ui.waitForEvent("dialog");
  const cancelClick=ui.locator("#clear-local-nutrition").click();
  await (await cancelDialog).dismiss();await cancelClick;
  await ui.getByText("Food entries today: 1",{exact:true}).waitFor();
  const exportDialog=ui.waitForEvent("dialog"),downloadEvent=ui.waitForEvent("download");
  const exportClick=ui.locator("#export-local-nutrition").click();
  await (await exportDialog).accept();await exportClick;
  const download=await downloadEvent;
  assert.equal(download.suggestedFilename(),"bfit-fictional-nutrition.json");
  const raw=readFileSync(await download.path(),"utf8"),outer=JSON.parse(raw),bundle=JSON.parse(outer.payload.bundle);
  assert.equal(bundle.nutrition.diary.entries.length,1);
  assert.equal(bundle.habits.habits.length,1);
  assert.equal(createHash("sha256").update(JSON.stringify(outer.payload)).digest("hex"),outer.sha256);
  assert.ok(!raw.includes("fictional workout"));
  await ui.getByText("Local nutrition download requested.",{exact:true}).waitFor();
  const clearDialog=ui.waitForEvent("dialog");
  const clearClick=ui.locator("#clear-local-nutrition").click();
  await (await clearDialog).accept();await clearClick;
  await ui.getByText("Local nutrition records cleared.",{exact:true}).waitFor();
  await ui.reload();
  await ui.locator("#summary-tab").click();
  await ui.getByText("Food entries today: 0",{exact:true}).waitFor();
  await ui.getByText("Habit check-ins marked done: 0",{exact:true}).waitFor();
  const cleared=await ui.evaluate(async()=>{
   const a=await import("/technical/nutrition/.common-authority-test-only.mjs"),s=await a.inspectFixture(indexedDB);
   const b=JSON.parse(s.snapshot.rows.find(([k])=>k==="bfit-nutrition-v1:full-fictional-session")[1]);
   return {workout:s.snapshot.rows.find(([k])=>k==="bfit-workout-v1:export-delete-sentinel")[1],entries:b.nutrition.diary.entries.length,habits:b.habits.habits.length,revision:b.revision};
  });
  assert.equal(cleared.workout,"fictional workout");assert.equal(cleared.entries,0);assert.equal(cleared.habits,0);assert.ok(cleared.revision>bundle.revision);
  console.log("PASS local download checksum, cancellation, scoped clear and reload");

 }finally{await uiContext.close();}
 // USDA reference catalog is generated locally for this test, never published.
 const refContext=await browser.newContext({viewport:{width:390,height:844}}),refPage=await refContext.newPage();
 try{
  await refPage.goto(url+"/technical/nutrition/full-session-preview.html?persistent=1&reference=1");
  const diary=refPage.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");
  await diary.locator("#query").fill("banana");
  const name="Bananas, raw";
  await diary.getByRole("button",{name:"Add favorite: "+name,exact:true}).click();
  await diary.getByRole("button",{name:"Remove favorite: "+name,exact:true}).waitFor();
  await diary.getByRole("button",{name,exact:true}).click();
  await diary.locator("#food-unit").selectOption("g");
  await diary.locator("#food-amount").fill("100");
  await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText(name,{exact:true}).waitFor();
  const saved=await refPage.evaluate(async()=>{
   const a=await import("/technical/nutrition/.common-authority-test-only.mjs");
   const s=await a.inspectFixture(indexedDB);
   const bundle=JSON.parse(s.snapshot.rows.find(([k])=>k==="bfit-nutrition-v1:full-fictional-session")[1]);
   const item=bundle.nutrition.diary.entries[0].item;
   return {id:item.food.id,kcal:item.nutrients.kcal,favorites:bundle.nutrition.favorites.length};
  });
  assert.deepEqual(saved,{id:"usda-173944",kcal:89,favorites:1});
  await refPage.reload();
  await diary.locator("#history").getByText(name,{exact:true}).waitFor();
  await diary.locator("#mode").selectOption("search");
  await diary.locator("#favorites").click();
  await diary.getByRole("button",{name:"Remove favorite: "+name,exact:true}).waitFor();
  await diary.locator("#all-foods").click();
  await diary.locator("#query").fill("chipotle");
  await diary.getByText("No foods found. Try another name or write a food note.",{exact:true}).waitFor();
  console.log("PASS USDA reference logging, favorites, reload and held restaurant exclusion");
 }finally{await refContext.close();}
 // Populated history with fictional records, using the same validated diagnostic IndexedDB.
 const historyContext=await browser.newContext({viewport:{width:390,height:844},timezoneId:"UTC"}),historyPage=await historyContext.newPage();
 try{
  await historyPage.clock.setFixedTime(new Date("2026-12-12T17:00:00Z"));
  await historyPage.goto(url+"/technical/nutrition/full-session-preview.html?persistent=1");
  const diary=historyPage.frameLocator("#diary-frame");
  await diary.locator("#note-name").waitFor();
  const count=await historyPage.evaluate(async()=>{
   const a=await import("/technical/nutrition/.common-authority-test-only.mjs");
   const {encodeBundle}=await import("/technical/nutrition/nutrition-local-adapter.mjs");
   const {scaleServing,note}=await import("/technical/nutrition/nutrition-core.mjs");
   const owner="full-fictional-session",key="bfit-nutrition-v1:"+owner,s=await a.inspectFixture(indexedDB);
   const b=JSON.parse(s.snapshot.rows.find(([k])=>k===key)[1]);
   const f={id:"history-fixture",version:"v1",name:"Fictional staple",state:"prepared",source:{kind:"fixture",record:"history-fixture",revision:"1"},basis:{amount:1,unit:"serving",label:"1 serving"},nutrients:{kcal:100,protein_g:5,carbs_g:10,fat_g:4}};
   for(let d=0;d<30;d++){if(d%5===0)continue;const date=new Date(Date.UTC(2026,10,13+d)).toISOString().slice(0,10);
    for(let j=0;j<8;j++)b.nutrition.diary.entries.push({id:"history-"+d+"-"+j,date,meal:["Breakfast","Lunch","Dinner","Snack"][j%4],item:d%7===0&&j===0?note("Unknown fictional meal"):scaleServing(f,1,"serving")});
   }
   b.nutrition.diary.showNumbers=true;b.nutrition.diary.revision++;b.revision++;
   const result=await a.mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide(storage){storage.setItem(key,encodeBundle(b,owner));return {ok:true};}});
   if(!result.ok)throw Error("seed rejected");return b.nutrition.diary.entries.length;
  });
  assert.equal(count,192);await historyPage.reload();
  await diary.locator("#show-numbers").waitFor();
  assert.equal(await diary.locator("#show-numbers").isChecked(),true);
  await diary.locator("#food-history-section").locator("summary").first().click();
  await diary.locator("#history-range").selectOption("30");
  const history=diary.locator("#food-history");
  await history.getByText("Days with food entries: 24 of 30",{exact:true}).waitFor();
  await history.getByText("Food entries: 192",{exact:true}).waitFor();
  await history.getByText("Calories: 800 kcal (20 of 24 logged days with known values)",{exact:true}).waitFor();
  assert.equal(await diary.locator("#history-day-details").getAttribute("open"),null);
  await diary.locator("#history-day-details").locator("summary").click();
  await history.getByText("Calories: 700 kcal from known entries; total unknown",{exact:true}).first().waitFor();
  await history.getByText("No entries",{exact:true}).first().waitFor();
  await diary.locator("#show-numbers").uncheck();
  await history.getByRole("heading",{name:"Average logged amounts"}).waitFor({state:"detached"});
  assert.ok(!(await history.innerText()).includes("kcal"));
  await historyContext.setOffline(true);
  await diary.locator("#mode").selectOption("note");await diary.locator("#note-name").fill("Fictional offline addition");await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Fictional offline addition",{exact:true}).waitFor();
  await historyContext.setOffline(false);await historyPage.reload();
  await diary.locator("#history").getByText("Fictional offline addition",{exact:true}).waitFor();
  assert.equal(await diary.locator("#show-numbers").isChecked(),false);
  const retained=await historyPage.evaluate(async()=>{const a=await import("/technical/nutrition/.common-authority-test-only.mjs"),s=await a.inspectFixture(indexedDB);return JSON.parse(s.snapshot.rows.find(([k])=>k==="bfit-nutrition-v1:full-fictional-session")[1]).nutrition.diary.entries.length;});
  assert.equal(retained,193);
  const frame=historyPage.frames().find(f=>f.url().includes("diary-preview.html"));assert.ok(frame);
  assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2);
  console.log("PASS populated 192-entry monthly history, coverage, optional numbers, offline UI addition and durable reload");
 }finally{await historyContext.close();}
 // Separate origins are not needed: independent browser contexts isolate the same diagnostic DB.
 for(const mode of ["baseline","candidate"]){
  const context=await browser.newContext(),page=await context.newPage();
  try{
   await page.goto(url+"/technical/nutrition/nutrition-preview.html");
   const result=await page.evaluate(async mode=>{
    const authority=await import(mode==="baseline"?"/.qa-upstream/technical/native-reliability/common-transaction.fixture.mjs":"/technical/nutrition/.common-authority-test-only.mjs");
    const {prepareNutritionMutation,projectNutrition}=await import("/technical/nutrition/nutrition-authority-bridge.mjs");
    const {note}=await import("/technical/nutrition/nutrition-core.mjs");
    const ctx={owner:"fictional-owner",actor:"fictional-owner",verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,today:"2026-12-11",catalog:[]};
    const rid=n=>"12345678-1234-4123-8123-"+String(n).padStart(12,"0");
    await authority.initializeFixture(indexedDB,true,[]);
    const make=(expectedRevision,expectedBundleRevision,n,command)=>prepareNutritionMutation(ctx,{expectedRevision,expectedBundleRevision,receiptId:rid(n),...(command?{command}:{initialize:true})});
    if(mode==="baseline"){
     let rejected=false;try{await authority.mutateFixture(indexedDB,make(0,0,1));}catch{rejected=true;}
     const s=await authority.inspectFixture(indexedDB);return {rejected,revision:s.snapshot.revision,rows:s.snapshot.rows.length};
    }
    const init=await authority.mutateFixture(indexedDB,make(0,0,1));
    const command={type:"diary",action:{type:"add",entry:{id:"entry1",date:"2026-12-11",meal:"Lunch",item:note("Fictional private lunch")}}};
    const [a,b]=await Promise.all([authority.mutateFixture(indexedDB,make(1,0,2,command)),authority.mutateFixture(indexedDB,make(1,0,3,{...command,action:{...command.action,entry:{...command.action.entry,id:"entry2"}}}))]);
    const before=await authority.inspectFixture(indexedDB),rev=before.snapshot.revision;
    const winning=a.ok?2:3;
    const replay=await authority.mutateFixture(indexedDB,make(rev,1,winning,command));
    let badRejected=false;try{await authority.mutateFixture(indexedDB,{expectedRevision:rev,decide(s){s.setItem("bfit-nutrition-v1:wrong-owner",before.snapshot.rows.find(([k])=>k.startsWith("bfit-nutrition-v1:"))[1]);return {ok:true};}});}catch{badRejected=true;}
    const after=await authority.inspectFixture(indexedDB);
    const shell=await authority.inspectShellFixture(indexedDB);
    const own=projectNutrition(after.snapshot,ctx),other=projectNutrition(after.snapshot,{...ctx,owner:"other",actor:"other"});
    const receipts=after.snapshot.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).map(([,v])=>JSON.parse(v));
    return {init:init.ok,winners:[a,b].filter(x=>x.ok).length,revision:after.snapshot.revision,bundleRevision:own.bundle.revision,entries:own.bundle.nutrition.diary.entries.length,replayRejected:!replay.ok,badRejected,unchanged:JSON.stringify(before.snapshot)===JSON.stringify(after.snapshot),shellRows:shell.projection.rows.length,other:other.bundle,receiptActions:receipts.map(r=>r.action),privateLeak:JSON.stringify(receipts).includes("Fictional private lunch")};
   },mode);
   if(mode==="baseline")assert.deepEqual(result,{rejected:true,revision:0,rows:0});
   else{
    assert.deepEqual(result,{init:true,winners:1,revision:2,bundleRevision:1,entries:1,replayRejected:true,badRejected:true,unchanged:true,shellRows:0,other:null,receiptActions:["nutrition:initialize","nutrition:diary"],privateLeak:false});
    // Reopen from an independent tab in the same browser profile, not a new database.
    const second=await context.newPage();
    try{
     await second.goto(url+"/technical/nutrition/nutrition-preview.html");
     const crossTab=await second.evaluate(async()=>{
      const a=await import("/technical/nutrition/.common-authority-test-only.mjs");
      const {projectNutrition}=await import("/technical/nutrition/nutrition-authority-bridge.mjs");
      const ctx={owner:"fictional-owner",actor:"fictional-owner",verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false};
      const s=await a.inspectFixture(indexedDB),own=projectNutrition(s.snapshot,ctx);
      return {sharedRevision:own.sharedRevision,bundleRevision:own.bundle.revision,entries:own.bundle.nutrition.diary.entries.length};
     });
     assert.deepEqual(crossTab,{sharedRevision:2,bundleRevision:1,entries:1});
    }finally{await second.close();}
    await page.reload();
    const retained=await page.evaluate(async()=>{const a=await import("/technical/nutrition/.common-authority-test-only.mjs");const s=await a.inspectFixture(indexedDB);return {revision:s.snapshot.revision,hasNutrition:s.snapshot.rows.some(([k])=>k==="bfit-nutrition-v1:fictional-owner")};});
    assert.deepEqual(retained,{revision:2,hasNutrition:true});
    // Reciprocal coexistence: unrelated synthetic workout writes must preserve nutrition,
    // and a later nutrition commit must preserve the exact workout row and shell projection.
    const combined=await page.evaluate(async()=>{
     const a=await import("/technical/nutrition/.common-authority-test-only.mjs");
     const {prepareNutritionMutation,projectNutrition}=await import("/technical/nutrition/nutrition-authority-bridge.mjs");
     const {note}=await import("/technical/nutrition/nutrition-core.mjs");
     const owner="fictional-owner",ctx={owner,actor:owner,verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,today:"2026-12-11",catalog:[]};
     const key="bfit-nutrition-v1:"+owner,workoutKey="bfit-workout-v1:fictional-coexistence";
     const original=await a.inspectFixture(indexedDB),before=original.snapshot.rows.find(([k])=>k===key)[1];
     const workoutValue=JSON.stringify({fixture:true,marker:"unrelated-workout"});
     const w=await a.mutateFixture(indexedDB,{expectedRevision:2,decide(s){s.setItem(workoutKey,workoutValue);return {ok:true};}});
     const intermediate=await a.inspectFixture(indexedDB);
     const command={type:"diary",action:{type:"add",entry:{id:"entry3",date:"2026-12-11",meal:"Dinner",item:note("Fictional second meal")}}};
     const request=prepareNutritionMutation(ctx,{expectedRevision:3,expectedBundleRevision:1,receiptId:"12345678-1234-4123-8123-000000000005",command});
     const n=await a.mutateFixture(indexedDB,request);
     const final=await a.inspectFixture(indexedDB),shell=await a.inspectShellFixture(indexedDB);
     return {workoutCommitted:w.ok,nutritionUnchanged:intermediate.snapshot.rows.find(([k])=>k===key)[1]===before,nutritionCommitted:n.ok,workoutUnchanged:final.snapshot.rows.find(([k])=>k===workoutKey)[1]===workoutValue,entries:projectNutrition(final.snapshot,ctx).bundle.nutrition.diary.entries.length,revision:final.snapshot.revision,shellRows:shell.projection.rows.length};
    });
    assert.deepEqual(combined,{workoutCommitted:true,nutritionUnchanged:true,nutritionCommitted:true,workoutUnchanged:true,entries:2,revision:4,shellRows:0});
    // Simultaneous unrelated workout and nutrition writes share a revision fence.
    const race=await page.evaluate(async()=>{
     const a=await import("/technical/nutrition/.common-authority-test-only.mjs");
     const {prepareNutritionMutation,projectNutrition}=await import("/technical/nutrition/nutrition-authority-bridge.mjs");
     const {note}=await import("/technical/nutrition/nutrition-core.mjs");
     const owner="fictional-owner",ctx={owner,actor:owner,verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,today:"2026-12-11",catalog:[]};
     const workoutKey="bfit-workout-v1:fictional-coexistence";
     const workoutValue=JSON.stringify({fixture:true,marker:"second-workout"});
     const workout=revision=>({expectedRevision:revision,decide(s){s.setItem(workoutKey,workoutValue);return {ok:true};}});
     const nutrition=revision=>prepareNutritionMutation(ctx,{expectedRevision:revision,expectedBundleRevision:2,receiptId:"12345678-1234-4123-8123-000000000006",command:{type:"diary",action:{type:"add",entry:{id:"entry4",date:"2026-12-11",meal:"Dinner",item:note("Fictional third meal")}}}});
     const [w,n]=await Promise.all([a.mutateFixture(indexedDB,workout(4)),a.mutateFixture(indexedDB,nutrition(4))]);
     const middle=await a.inspectFixture(indexedDB);
     const retried=await a.mutateFixture(indexedDB,w.ok?nutrition(middle.snapshot.revision):workout(middle.snapshot.revision));
     const final=await a.inspectFixture(indexedDB);
     return {winners:[w,n].filter(x=>x.ok).length,middleRevision:middle.snapshot.revision,retry:retried.ok,revision:final.snapshot.revision,entries:projectNutrition(final.snapshot,ctx).bundle.nutrition.diary.entries.length,workoutPreserved:final.snapshot.rows.find(([k])=>k===workoutKey)[1]===workoutValue};
    });
    assert.deepEqual(race,{winners:1,middleRevision:5,retry:true,revision:6,entries:3,workoutPreserved:true});
    // Old authority must refuse a newer namespace without removing any records.
    const compatibility=await page.evaluate(async()=>{
     const legacy=await import("/.qa-upstream/technical/native-reliability/common-transaction.fixture.mjs");
     const candidate=await import("/technical/nutrition/.common-authority-test-only.mjs");
     const before=await candidate.inspectFixture(indexedDB);
     const oldRead=await legacy.inspectFixture(indexedDB);
     let oldWriteBlocked=false;
     try{await legacy.mutateFixture(indexedDB,{expectedRevision:before.snapshot.revision,decide(s){s.setItem("bfit-workout-v1:fictional-coexistence","{}");return {ok:true};}});}catch{oldWriteBlocked=true;}
     const after=await candidate.inspectFixture(indexedDB);
     return {oldRead:oldRead.status,oldWriteBlocked,unchanged:JSON.stringify(before.snapshot)===JSON.stringify(after.snapshot)};
    });
    assert.deepEqual(compatibility,{oldRead:"invalid",oldWriteBlocked:true,unchanged:true});
    // Existing authority's recovery evidence is synthetic and full-snapshot only.
    const exported=await page.evaluate(async()=>{const a=await import("/technical/nutrition/.common-authority-test-only.mjs");return a.exportFixture(indexedDB,true);});
    assert.equal(exported.trainingAuthorized,false);
    const recoveryContext=await browser.newContext(),recoveryPage=await recoveryContext.newPage();
    try{
     await recoveryPage.goto(url+"/technical/nutrition/nutrition-preview.html");
     const recovery=await recoveryPage.evaluate(async snapshot=>{
      const a=await import("/technical/nutrition/.common-authority-test-only.mjs");
      const {projectNutrition,prepareNutritionMutation}=await import("/technical/nutrition/nutrition-authority-bridge.mjs");
      const ctx={owner:"fictional-owner",actor:"fictional-owner",verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,today:"2026-12-11"};
      const staged=await a.stageQuarantinedFixture(indexedDB,snapshot,{confirmed:true});
      const inspection=await a.inspectFixture(indexedDB);
      let projectionBlocked=false,writeBlocked=false,replacementBlocked=false;
      try{projectNutrition(inspection.snapshot,ctx);}catch{projectionBlocked=true;}
      try{await a.mutateFixture(indexedDB,prepareNutritionMutation(ctx,{expectedRevision:inspection.snapshot.revision,expectedBundleRevision:1,receiptId:"12345678-1234-4123-8123-000000000004",command:{type:"diary",action:{type:"delete",id:"entry1"}}}));}catch{writeBlocked=true;}
      try{await a.stageQuarantinedFixture(indexedDB,snapshot,{confirmed:true});}catch{replacementBlocked=true;}
      const after=await a.inspectFixture(indexedDB);
      return {staged:staged.status,restoreAuthorized:staged.restoreAuthorized,trainingAuthorized:staged.trainingAuthorized,revision:after.snapshot.revision,projectionBlocked,writeBlocked,replacementBlocked,unchanged:JSON.stringify(after.snapshot)===JSON.stringify(inspection.snapshot)};
     },exported.snapshot);
     assert.deepEqual(recovery,{staged:"staged-quarantined",restoreAuthorized:false,trainingAuthorized:false,revision:7,projectionBlocked:true,writeBlocked:true,replacementBlocked:true,unchanged:true});
    }finally{await recoveryContext.close();}

   }
   console.log("PASS pinned common authority "+mode+"; fictional diagnostic records only");
  }finally{await context.close();}
 }
}finally{if(browser)await browser.close();server.kill();unlinkSync(temporary);}
