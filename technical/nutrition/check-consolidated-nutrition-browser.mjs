// Exercise only sealed combined package bytes, on intercepted diagnostic HTTPS.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const engine=process.env.BFIT_BROWSER||"chromium",type={chromium,firefox,webkit}[engine];assert(type,"Unknown browser");
const root="consolidated-nutrition-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const inventory=JSON.parse(readFileSync(join(root,"app/package-inventory.json"),"utf8"));
assert.equal(inventory.releaseAdmission,false);
const paths=new Set(inventory.entries.map(e=>e.path));
const browser=await type.launch();
try{
 const context=await browser.newContext({viewport:{width:320,height:740},serviceWorkers:"block",timezoneId:"America/New_York"});
 const missing=[],external=[],errors=[],writes=[];
 await context.exposeBinding("recordNutritionDiagnostic",(_,sample)=>{if(writes.length<1000)writes.push(sample);});
 await context.addInitScript(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,...args){
   const start=performance.now(),result=put.call(this,value,...args);
   let bytes=null;try{bytes=new TextEncoder().encode(JSON.stringify(value)).length;}catch{}
   void window.recordNutritionDiagnostic({path:location.pathname,bytes,callMs:performance.now()-start}).catch(()=>{});
   return result;
  };
 });
 await context.route("**/*",route=>{
  const url=route.request().url();
  if(!url.startsWith(base)){external.push(url);return route.abort();}
  const path=new URL(url).pathname.slice(new URL(base).pathname.length);
  if(!paths.has(path)){missing.push(path);return route.abort();}
  return route.fulfill({contentType:path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,path))});
 });
 const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+"app/index.html");
 await page.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
 await page.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
 const snapshot=()=>page.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");const r=await a.inspectFixture(indexedDB);if(r.status!=="ready")throw Error("authority");return r.snapshot;});
 const before=await snapshot();
 await page.getByRole("link",{name:"Open nutrition",exact:true}).click();
 const diary=page.frameLocator("#diary-frame");
 const layout=async()=>{for(const f of page.frames()){if(f.url()==="about:blank")continue;const q=await f.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));if(q.width>0)assert(q.scroll<=q.width+1,engine+" horizontal overflow "+f.url()+" "+JSON.stringify(q));}};
 await diary.locator("#mode").waitFor();await layout();
 assert.equal(await page.locator("#nutrition-capacity").getAttribute("data-level"),"normal");
 assert.equal(await page.locator("#nutrition-capacity").isVisible(),false);
 const accessibility=async()=>{
  const reports=[];
  for(const f of page.frames().filter(f=>f.url().includes("/nutrition/"))){
   if(f!==page.mainFrame()){const frame=await f.frameElement();if(!await frame.isVisible())continue;}
   const report=await f.evaluate(()=>{
    const shown=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";
    const controls=[...document.querySelectorAll("button,input:not([type=hidden]),select,textarea,a[href]")].filter(shown);
    const unnamed=controls.filter(e=>!(e.getAttribute("aria-label")?.trim()||e.getAttribute("aria-labelledby")?.split(/\s+/).some(id=>document.getElementById(id)?.textContent.trim())||[...(e.labels||[])].some(l=>l.textContent.trim())||e.textContent.trim()||e.title?.trim()||(e.type==="submit"&&e.value))).map(e=>({tag:e.tagName,id:e.id,type:e.type||null}));
    const small=controls.filter(e=>{const r=e.getBoundingClientRect();return r.width<24||r.height<24;}).map(e=>({tag:e.tagName,id:e.id,width:Math.round(e.getBoundingClientRect().width),height:Math.round(e.getBoundingClientRect().height)}));
    return {title:document.title,lang:document.documentElement.lang,controls:controls.length,unnamed,small,headings:[...document.querySelectorAll("h1,h2,h3")].map(e=>e.tagName)};
   });
   reports.push({path:new URL(f.url()).pathname,...report});
  }
  assert(reports.length>=2,"Visible nutrition frame audit missing");
  for(const report of reports){assert(report.lang&&report.title,"Missing document language or title");assert.deepEqual(report.unnamed,[],"Visible controls must have a name");}
  console.log(engine+" MOBILE ACCESSIBILITY INVENTORY "+JSON.stringify(reports));
 };
 await accessibility();
 // Inspect habits only after making its embedded document visible, rather than
 // interpreting zero-width hidden iframe layout as a real touch-target issue.
 await page.locator("#habit-tab").click();
 const habit=page.frameLocator("#habit-frame");
 await habit.locator("#day").waitFor({state:"visible"});
 await layout();await accessibility();
 await page.locator("#diary-tab").click();
 await diary.locator("#mode").waitFor({state:"visible"});
 const searchStart=Date.now(),writeStart=writes.length;
 await diary.locator("#mode").selectOption("search");
 await diary.locator("#query").fill("banana");
 await diary.getByRole("button",{name:"Bananas, raw",exact:true}).waitFor();
 const searchMs=Date.now()-searchStart;
 await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
 await diary.locator("#food-unit").selectOption("g");
 await diary.locator("#food-amount").fill("100");
 await diary.locator("#save-entry").click();
 await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
 await layout();
 await accessibility();
 console.log(engine+" NUTRITION RUNTIME SAMPLE "+JSON.stringify({searchJourneyMs:searchMs,logicalPutCalls:writes.length-writeStart,logicalPutBytes:writes.slice(writeStart).reduce((n,x)=>n+(x.bytes||0),0),scope:"CI browser observation; not physical disk writes or battery use"}));
 await page.reload();
 await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
 const after=await snapshot(),key="bfit-nutrition-v1:full-fictional-session";
 const row=JSON.parse(after.rows.find(r=>r[0]===key)[1]);
 assert.equal(row.nutrition.diary.entries[0].item.nutrients.kcal,89);
 const preserved=s=>s.rows.filter(([k])=>k!==key&&!k.startsWith("bfit-fixture-receipt:"));
 // Confirm actual exported file, not merely the presence of a download button.
 const downloadEvent=page.waitForEvent("download"),exportConfirm=page.waitForEvent("dialog"),exportClick=page.locator("#export-local-nutrition").click();
 await (await exportConfirm).accept();await exportClick;
 const downloaded=await downloadEvent;
 assert.equal(downloaded.suggestedFilename(),"bfit-fictional-nutrition.json");
 const exported=readFileSync(await downloaded.path(),"utf8");
 assert(exported.includes("Bananas, raw"),"Current food snapshot missing from local export");
 assert(!exported.includes("bfit-first-pushup-v1"),"Workout namespace leaked into nutrition export");
 assert.deepEqual(await snapshot(),after,"Export must not alter local records");

 assert.deepEqual(preserved(after),preserved(before));
 await page.getByRole("link",{name:"Back to Nutrition",exact:true}).click();
 await page.getByRole("button",{name:"Train",exact:true}).click();
 for(const name of ["Your First Push-Up","Your First Pull-Up","Your First Pistol Squat","Your First 5K","Build Your Glutes","Build Your Mobility","Build Your Conditioning","Keep Moving 50+","Weekend Warrior"])await page.getByRole("link",{name:"Open "+name,exact:true}).waitFor();
 await page.getByRole("button",{name:"More",exact:true}).click();
 await page.getByRole("link",{name:"Manage nutrition records",exact:true}).click();
 await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
 // Seed a large fictional record via the same transactional authority, not raw IDB.
 const seeded=await page.evaluate(async()=>{
  const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");
  const {encodeBundle,decodeBundle,nutritionCapacity}=await import("/bfit/app-rehearsal/nutrition/nutrition-local-adapter.mjs");
  const {note}=await import("/bfit/app-rehearsal/nutrition/nutrition-core.mjs");
  const owner="full-fictional-session",key="bfit-nutrition-v1:"+owner;
  const current=await a.inspectFixture(indexedDB);
  const bundle=decodeBundle(current.snapshot.rows.find(([k])=>k===key)[1],owner);
  bundle.nutrition.diary.entries.push(...Array.from({length:4600},(_,i)=>({id:"capacity-fixture-"+i,date:new Date(Date.UTC(2024,0,1+Math.floor(i/5))).toISOString().slice(0,10),meal:"Lunch",item:note("Fictional capacity sample")})));
  bundle.revision++;bundle.nutrition.diary.revision++;
  const state=nutritionCapacity(bundle,owner);
  const result=await a.mutateFixture(indexedDB,{expectedRevision:current.snapshot.revision,allowStaleSafety:false,receipt:{id:crypto.randomUUID(),action:"nutrition:capacity-test-fixture"},decide(storage){storage.setItem(key,encodeBundle(bundle,owner));return {ok:true};}});
  return {ok:result.ok,level:state.level};
 });
 assert.deepEqual(seeded,{ok:true,level:"near-limit"});
 await page.reload();
 await page.locator("#nutrition-capacity[data-level=near-limit]").waitFor({state:"visible"});
 const confirmation=page.waitForEvent("dialog"),click=page.locator("#clear-local-nutrition").click();
 await (await confirmation).accept();await click;
 await page.getByText("Local nutrition records cleared.",{exact:true}).waitFor();
 await page.locator("#nutrition-capacity[data-level=normal]").waitFor({state:"hidden"});
 assert.equal(await page.locator("#nutrition-capacity").getAttribute("data-level"),"normal");
 const cleared=await snapshot();
 assert.deepEqual(preserved(cleared),preserved(before));
 assert.equal(JSON.parse(cleared.rows.find(r=>r[0]===key)[1]).nutrition.diary.entries.length,0);
 assert.deepEqual(missing,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log(engine+" PASS sealed combined app navigation, USDA persistence, nine training entries and scoped deletion");
 await context.close();
}finally{await browser.close();}
