// Exact private candidate; browser audit, no production requests or writes.
// Reports older public-copy findings separately from new dashboard gates.
import assert from "node:assert/strict";
import {readFileSync,readdirSync,statSync} from "node:fs";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {chromium,firefox,webkit} from "playwright";
import {describeHistory} from "./training-history-detail.mjs";
const root="tracking-read-candidate",parent="tracking-live-source",base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/",prefix="/bfit/app/";
const all=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?all(join(dir,e.name)):[join(dir,e.name)]);
const assets=all(root).map(p=>p.slice(root.length+1)),files=new Map(assets.map(p=>[p,readFileSync(join(root,p))]));
const sum=dir=>all(dir).reduce((n,p)=>n+statSync(p).size,0);
const rawDelta=sum(root)-sum(parent),added=assets.filter(p=>p.startsWith("app/training-")),gz=added.reduce((n,p)=>n+gzipSync(files.get(p)).length,0);
assert(added.length===6);assert(rawDelta<=65536,"private dashboard delta exceeds 64 KiB provisional budget");assert(gz<=20000,"added dashboard module gzip exceeds 20 KB");
console.log(JSON.stringify({audit:"package-budget",parentBytes:sum(parent),candidateBytes:sum(root),rawDelta,addedModules:added.length,gzipAddedModules:gz,scope:"provisional budgets, no device battery inference"}));
const sample=JSON.stringify({history:Array.from({length:5000},(_,i)=>({date:"2026-12-08T12:00:00Z",pain:"no",reps:[3,3],note:"x".repeat(100)}))});
const times=[];for(let i=0;i<20;i++){const start=performance.now(),h=describeHistory({id:"first-push-up",status:"saved-training"},sample,{today:"2026-12-08"});times.push(performance.now()-start);assert.equal(h.totalEntries,5000);assert.equal(h.entries.length,12);}
times.sort((a,b)=>a-b);assert(times[18]<250,"history rendering budget");console.log(JSON.stringify({audit:"synthetic-large-history",records:5000,bytes:Buffer.byteLength(sample),iterations:20,medianMs:times[10],p95Ms:times[18],maxMs:times.at(-1),scope:"Node-only display preparation, not full native replay"}));
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":"application/octet-stream";
const setup=async c=>{await c.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const path=new URL(u).pathname.slice(prefix.length),f=files.get(path);return f?r.fulfill({contentType:mime(path),body:f}):r.abort();});};
const terms=/(?:\bfixture\b|\bquarantin(?:e|ed)\b|\bdiagnostic\b|\bauthority\b|\bprojection\b|\bproduction rehearsal\b|\bsynthetic\b|\bsemantic review\b|\btransactional\b)/gi;
const findings=[];let checks=0;
const ck=(ok,label)=>{assert(ok,label);checks++;};
for(const [name,kind] of Object.entries({chromium,firefox,webkit})){
 const b=await kind.launch();try{
 const c=await b.newContext({viewport:{width:320,height:844},serviceWorkers:"block"});await setup(c);const p=await c.newPage();p.setDefaultTimeout(12000);
 const go=path=>p.goto(base+path);await go("app/index.html");
 await p.getByRole("heading",{name:"Welcome to BFit",exact:true}).waitFor();
 ck(await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).count()===0,name+" first visit not forced to initialize");
 await p.locator(".home-help summary").focus();await p.keyboard.press("Enter");ck(await p.locator(".home-help").evaluate(d=>d.open),name+" keyboard beginner help");await p.keyboard.press("Space");ck(!await p.locator(".home-help").evaluate(d=>d.open),name+" keyboard collapse");
 await p.getByRole("button",{name:"View today",exact:true}).click();await p.getByRole("checkbox",{name:/starting fresh/}).check();await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
 await go("guides/50-plus/progress/index.html");const wait=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();await wait();await p.locator("#weekReview").selectOption("1");await wait();await p.locator("#confidenceRating").selectOption("3");await wait();await p.locator("#saveReview").click();await wait();
 await go("guides/build-your-mobility/index.html");await wait();await p.getByRole("button",{name:"See my workout",exact:true}).click();await wait();await p.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("comfortable");await wait();await p.getByRole("button",{name:"Save how this felt",exact:true}).first().click();await wait();
 await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),s=await a.inspectFixture(indexedDB),v=JSON.parse(s.snapshot.rows.find(([k])=>k==="bfit-mobility-draft-v1")?.[1]||"null");return v?.archive?.some(x=>x.history.length);});
 await go("app/index.html#today");await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
 ck(await p.getByRole("heading",{name:"Main program",exact:true}).count()===0,name+" two saved routines no forced main");
 const before=await p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return JSON.stringify((await a.inspectFixture(indexedDB)).snapshot);});
 await p.locator(".training-management summary").focus();await p.keyboard.press("Enter");await p.getByRole("combobox",{name:"Training guide",exact:true}).selectOption("build-mobility");await p.getByRole("combobox",{name:"Show this guide as",exact:true}).selectOption("main");await p.getByRole("button",{name:"Save training choice",exact:true}).click();
 await p.getByRole("heading",{name:"Main program",exact:true}).waitFor();ck((await p.locator("main").innerText()).includes("Build Your Mobility"),name+" actual main choice");ck(await p.getByRole("heading",{name:"Other training",exact:true}).isVisible(),name+" complementary recorded program retained");
 await p.getByRole("button",{name:"Back to Home",exact:true}).click();await p.getByText("Main program: Build Your Mobility",{exact:true}).waitFor();
 await p.getByRole("button",{name:"View my progress",exact:true}).click();const filter=p.getByRole("combobox",{name:"Show progress for",exact:true});await filter.selectOption("keep-moving");ck((await p.locator(".training-progress-results").innerText()).includes("1 weekly review"),name+" other program progress");
 await filter.selectOption("build-mobility");ck((await p.locator(".training-progress-results").innerText()).includes("1 movement feedback entry"),name+" main program progress");
 const timing=await p.evaluate(async()=>{const d=await import("/bfit/app/app/training-dashboard.mjs"),times=[];for(let i=0;i<10;i++){const start=performance.now();const v=await d.readDashboard(indexedDB);if(v.view.status!=="ready")throw Error("read unavailable");times.push(performance.now()-start);}return times.sort((a,b)=>a-b);});
 ck(timing[8]<1000,name+" small native snapshot p90 <1s");const after=await p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return JSON.stringify((await a.inspectFixture(indexedDB)).snapshot);});ck(before===after,name+" actual two-program native bytes unchanged");
 for(const tab of ["home","today","progress","train","learn","more"]){await go("app/index.html#"+tab);await p.locator("main h1").first().waitFor();if(tab==="today")await p.getByRole("heading",{name:"Main program",exact:true}).waitFor();if(tab==="progress")await p.locator("#progress-program-filter").waitFor();const text=await p.locator("main").innerText();const hits=[...new Set(text.match(terms)||[])];if(hits.length)findings.push({browser:name,path:"app/index.html#"+tab,terms:hits});ck(!hits.length,name+" dashboard public wording "+tab);ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" 320px "+tab);}
 console.log(JSON.stringify({audit:"actual-multiple-programs",browser:name,readMedianMs:timing[5],readP90Ms:timing[8],checks}));
 await c.close();
 // Inspect initial visible wording on every package HTML, including legacy and educational pages.
 // Some views require admitted storage; those are inventoried separately, not certified here.
 if(name==="chromium")for(const path of assets.filter(x=>x.endsWith(".html"))){const fresh=await b.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});try{await setup(fresh);const q=await fresh.newPage();await q.goto(base+path);await q.locator("body").waitFor();const hits=[...new Set((await q.locator("body").innerText()).match(terms)||[])];if(hits.length){const visible=await q.locator("body").innerText(),contexts=[...visible.matchAll(new RegExp(terms.source,"gi"))].slice(0,30).map(m=>visible.slice(Math.max(0,m.index-75),m.index+m[0].length+75));findings.push({browser:name,path,terms:hits,contexts});}}catch(e){findings.push({browser:name,path,error:String(e).slice(0,200)});}finally{await fresh.close();}}
 }finally{await b.close();}
}
console.log(JSON.stringify({audit:"broad-initial-visible-language",htmlFiles:assets.filter(x=>x.endsWith(".html")).length,findings,checks,scope:"initial view scan only; dynamic routes and human coaching review remain"}));
