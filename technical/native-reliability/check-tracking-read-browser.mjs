import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root="tracking-read-candidate",base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/",inv=JSON.parse(readFileSync(root+"/app/package-inventory.json")),files=new Map([...inv.entries.map(e=>e.path),"app/training-read-model.mjs","app/training-focus.mjs","app/training-focus-store.mjs","app/training-display-copy.mjs","app/training-dashboard.mjs","app/training-history-detail.mjs"].map(p=>[p,readFileSync(root+"/"+p)]));
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,kind] of Object.entries({chromium,firefox,webkit})){
 const b=await kind.launch();try{
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});await c.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const p=new URL(u).pathname.slice("/bfit/app/".length),f=files.get(p);return f?r.fulfill({contentType:mime(p),body:f}):r.abort();});
 const p=await c.newPage();p.setDefaultTimeout(12000);
 const go=async path=>{await p.goto(base+path);};
 const state=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB),projection=await a.inspectShellFixture(indexedDB);return {r,projection};});
 const waitSaved=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
 await go("app/index.html#today");await p.getByRole("checkbox",{name:/starting fresh/}).check();await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
 const empty=await state();ck(empty.projection.status==="ready",name+" ready");ck(empty.projection.projection.rows.filter(([k])=>k.startsWith("bfit-first-")).length===2,name+" exact empty milestone seeds");
 await go("guides/50-plus/progress/index.html");await waitSaved();await p.locator("#weekReview").selectOption("1");await waitSaved();await p.locator("#confidenceRating").selectOption("3");await waitSaved();await p.locator("#saveReview").click();await waitSaved();
 const saved=await state(),full=saved.r.snapshot.rows.find(([k])=>k==="bfit-50plus-v1"),projected=saved.projection.projection.rows.find(([k])=>k==="bfit-50plus-v1");
 ck(!!full&&JSON.stringify(full)===JSON.stringify(projected),name+" actual 50+ row reaches projection");
 ck(!!JSON.parse(full[1]).reviews["1"],name+" actual weekly review persisted");
 const view=await p.evaluate(async()=>{
  const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),n=await import("/bfit/app/app/native-recovery-review.mjs"),r=await import("/bfit/app/app/routine-record-review.mjs"),m=await import("/bfit/app/app/training-read-model.mjs");
  const before=await a.inspectFixture(indexedDB),q=await a.inspectShellFixture(indexedDB),native=n.reviewNativeSnapshot(before.snapshot),routines=r.reviewRoutineSemantics(before.snapshot),map=new Map(q.projection.rows),keys=[...map.keys()].filter(k=>k.startsWith("bfit-safety-v1:"));
  const {BFitSafetyLedger}=globalThis;const ledger=BFitSafetyLedger.createStore({length:keys.length,key:i=>keys[i]??null,getItem:k=>map.get(k)??null});
  const view=m.deriveTrainingView({...q,native,routines,safety:id=>ledger.inspect(id)});
  const after=await a.inspectFixture(indexedDB);return {view,unchanged:JSON.stringify(before.snapshot)===JSON.stringify(after.snapshot)};
 });
 ck(view.unchanged,name+" native bytes unchanged after actual projection");
 ck(view.view.items.length===9,name+" all nine registered");
 const older=view.view.items.find(x=>x.id==="keep-moving");ck(older.status==="saved-training"&&older.metrics[0]?.unit==="weekly-reviews"&&older.metrics[0]?.value===1,name+" native review classified not workout");
 ck(view.view.aggregate===null,name+" no total");
 const preference=await p.evaluate(async({view})=>{
  const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),f=await import("/bfit/app/app/training-focus.mjs"),s=await import("/bfit/app/app/training-focus-store.mjs");
  const before=await a.inspectFixture(indexedDB),initial=await s.readFocus(indexedDB),next=f.changeFocus(initial.value,"keep-moving","main"),save=await s.saveFocus(indexedDB,next,initial.value.revision),again=await s.readFocus(indexedDB);
  const left=f.changeFocus(again.value,"first-5k","main"),right=f.changeFocus(again.value,"build-mobility","other");
  const race=await Promise.all([s.saveFocus(indexedDB,left,again.value.revision),s.saveFocus(indexedDB,right,again.value.revision)]);
  const last=await s.readFocus(indexedDB),after=await a.inspectFixture(indexedDB);
  return {initial,save,again,last,race,unchanged:JSON.stringify(before.snapshot)===JSON.stringify(after.snapshot),organized:f.organizeTraining(view,again.value)};
 },{view:view.view});
 ck(preference.initial.status==="missing"&&preference.save.status==="saved",name+" explicit preference save");
 ck(preference.again.value.main==="keep-moving"&&preference.organized.main.id==="keep-moving",name+" saved choice");
 ck(preference.race.filter(x=>x.status==="saved").length===1&&preference.race.filter(x=>x.status==="conflict").length===1,name+" no lost concurrent preference update");
 ck(preference.unchanged,name+" native history bytes unchanged by preferences");
 await p.reload();await waitSaved();
 const reloaded=await p.evaluate(async()=>{const s=await import("/bfit/app/app/training-focus-store.mjs");return s.readFocus(indexedDB);});
 ck(reloaded.status==="ready"&&reloaded.value.revision===2,name+" preferences survive reload");
 await go("app/index.html#today");await p.getByRole("heading",{name:"Main program",exact:true}).waitFor();
 const beforeUI=await state();await p.locator(".training-management summary").click();
 ck(await p.getByRole("combobox",{name:"Training guide",exact:true}).count()===1,name+" management guide label");
 ck(await p.getByRole("combobox",{name:"Show this guide as",exact:true}).count()===1,name+" management role label");
 await p.locator('select[name="guide"]').selectOption("keep-moving");await p.locator('select[name="role"]').selectOption("main");await p.getByRole("button",{name:"Save training choice",exact:true}).click();
 await p.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("Your training choices are saved"));await p.getByRole("heading",{name:"Main program",exact:true}).waitFor();
 ck((await p.locator("main section").filter({has:p.getByRole("heading",{name:"Main program",exact:true})}).innerText()).includes("Keep Moving 50+"),name+" real main program UI");
 await p.locator(".training-management summary").click();await p.locator('select[name="guide"]').selectOption("keep-moving");await p.locator('select[name="role"]').selectOption("hidden");await p.getByRole("button",{name:"Save training choice",exact:true}).click();
 await p.getByRole("heading",{name:"Hidden from Today",exact:true}).waitFor();
 await p.getByRole("button",{name:"View my progress",exact:true}).click();await p.locator("#progress-program-filter").selectOption("keep-moving");
 ck(await p.getByRole("combobox",{name:"Show progress for",exact:true}).count()===1,name+" visible filter label");
 ck((await p.locator(".training-filter-status").innerText()).includes("Keep Moving 50+"),name+" filter result announcement");
 ck(await p.locator(".training-progress-results section").count()===1,name+" progress filter");
 ck((await p.locator(".training-progress-results").innerText()).includes("1 weekly review"),name+" hidden routine history still accessible");
 await p.locator(".training-progress-results details summary").click();
 ck((await p.locator(".training-progress-results details").innerText()).includes("Weekly review")&&(await p.locator(".training-progress-results details").innerText()).includes("Week 1"),name+" real weekly detail no fabricated date");
 await p.getByRole("combobox",{name:"Show entries from",exact:true}).selectOption("week");ck(await p.locator(".training-progress-results details").count()===0&&await p.getByText("No saved entries in this date view. Undated entries are available separately.",{exact:true}).isVisible(),name+" no invented review date");
 await p.getByRole("combobox",{name:"Show entries from",exact:true}).selectOption("undated");ck(await p.locator(".training-progress-results details").count()===1,name+" undated review remains accessible");
 ck(!/(fixture|quarantine|diagnostic|projection|native record)/i.test(await p.locator("main").innerText()),name+" public-facing language");
 for(const width of [320,390,768,1366]){await p.setViewportSize({width,height:844});ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" dashboard responsive "+width);}
 await p.getByRole("button",{name:"Refresh saved training",exact:true}).click();await p.locator("#progress-program-filter").waitFor();
 const afterUI=await state();ck(JSON.stringify(beforeUI.r.snapshot)===JSON.stringify(afterUI.r.snapshot),name+" actual UI changes preserve native snapshot");
 console.log(JSON.stringify({browser:name,scope:"actual 50+ native save and read-model integration, no production writes",checks}));await c.close();
 }finally{await b.close();}
}
console.log(JSON.stringify({checks,scope:"private three-browser live-parent projection qualification"}));
