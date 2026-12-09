// Actual native Glutes dispositions, hidden-program safety and exact record preservation.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root="tracking-sealed-candidate",base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/",prefix="/bfit/app/",inv=JSON.parse(readFileSync(root+"/app/package-inventory.json")),files=new Map([...inv.entries.map(x=>x.path),"app/package-inventory.json"].map(p=>[p,readFileSync(root+"/"+p)]));
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;};
async function poll(fn,label){const end=Date.now()+15000;while(Date.now()<end){if(await fn())return;await new Promise(r=>setTimeout(r,50));}throw Error("Timed out "+label);}
for(const [name,kind] of Object.entries({chromium,firefox,webkit})){
 const b=await kind.launch();try{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
 await c.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const path=new URL(u).pathname.slice(prefix.length),f=files.get(path);return f?r.fulfill({contentType:mime(path),body:f}):r.abort();});
 const p=await c.newPage();p.setDefaultTimeout(15000);const go=x=>p.goto(base+x),btn=x=>p.getByRole("button",{name:x,exact:true});
 const snapshot=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB);return r.status==="ready"?r.snapshot:null;});
 const glute=async()=>JSON.parse((await snapshot())?.rows.find(([k])=>k==="bfit-glutes-v1")?.[1]||"null");
 const wait=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
 await go("app/index.html#today");await p.getByRole("checkbox",{name:/starting fresh/}).check();await btn("Start saving workouts on this device").click();await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
 await go("guides/build-your-glutes/index.html");await wait();
 const fill=async(index,second)=>{const article=p.locator("#cards article").nth(index);const fields=article.locator("fieldset input[type=number]");assert.equal(await fields.count(),3,"exact native weight and two rep fields");await fields.nth(0).fill("10");await wait();await fields.nth(1).fill("8");await wait();if(second){await fields.nth(2).fill("8");await wait();}const controlled=article.locator("input[type=checkbox]");assert.equal(await controlled.count(),1,"one native controlled-reps checkbox");await controlled.check();await wait();await article.locator(".set-effort").selectOption("room");await wait();};
 await fill(0,true);await fill(1,true);await p.locator("#sessionOutcome").selectOption("normal");await wait();await p.locator("#finish").click();await poll(async()=>{const r=await glute();return r?.records["1A"]?.done&&!r.records["1A"].shortened;},"full glute visit");ck(true,name+" real full visit");
 await p.locator("#day").selectOption("B");await wait();await fill(0,false);await p.locator("#sessionOutcome").selectOption("normal");await wait();await p.locator("#short").click();await poll(async()=>(await glute())?.records["1B"]?.shortened===true,"shortened visit");ck(true,name+" real shortened visit");
 await p.locator("#week").selectOption("2");await wait();await p.locator("#day").selectOption("A");await wait();await p.locator("#skip").click();await poll(async()=>(await glute())?.records["2A"]?.skipped===true,"skipped visit");ck(true,name+" real skipped visit");
 await go("app/index.html#progress");await p.getByRole("combobox",{name:"Show progress for",exact:true}).selectOption("build-glutes");const item=p.locator(".training-progress-results");ck((await item.innerText()).includes("1 completed visit")&&(await item.innerText()).includes("1 visit finished early"),name+" full vs shortened metric");
 await item.getByText("Recent saved entries",{exact:true}).click();const text=await item.innerText();ck(text.includes("Completed visit")&&text.includes("Finished early")&&text.includes("Skipped visit"),name+" three distinct history states");
 await go("app/index.html#today");await p.locator(".training-management summary").click();await p.getByRole("combobox",{name:"Training guide",exact:true}).selectOption("build-glutes");await p.getByRole("combobox",{name:"Show this guide as",exact:true}).selectOption("hidden");await btn("Save training choice").click();await p.getByRole("heading",{name:"Hidden from Today",exact:true}).waitFor();
 await go("guides/build-your-glutes/index.html");await wait();await p.locator("#day").selectOption("B");await wait();await fill(0,false);await p.locator("#sessionOutcome").selectOption("pain");await poll(async()=>{const v=await glute();return v?.safetyHold&&v.records["2B"]?.interrupted&&!v.records["2B"].done;},"reported concern retained");ck(true,name+" interrupted visit not completed");
 const before=JSON.stringify(await snapshot());await go("app/index.html#today");await p.getByRole("heading",{name:"Check before training",exact:true}).waitFor();ck((await p.locator("main").innerText()).includes("Build Your Glutes"),name+" hidden guide concern visible");
 await go("app/index.html#progress");await p.getByRole("combobox",{name:"Show progress for",exact:true}).selectOption("build-glutes");ck((await p.locator(".training-progress-results").innerText()).includes("Review your safety instructions"),name+" held progress review");
 ck(before===JSON.stringify(await snapshot()),name+" safety read preserves native bytes");
 console.log(JSON.stringify({browser:name,checks,scope:"native Glutes full/shortened/skipped/interrupted, hidden safety"}));await c.close();
 }finally{await b.close();}
}
console.log(JSON.stringify({checks,scope:"actual sealed three-browser Glutes dispositions and safety qualification"}));
