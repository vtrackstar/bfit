// Exact private candidate, real Chromium worker and authority; test-only
// loopback origin substitutions and simulated elapsed visibility time.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createServer} from "node:http";
import {chromium} from "playwright";
const [rootArg,receiptArg]=process.argv.slice(2);assert(rootArg&&receiptArg);
const root=resolve(rootArg),receipt=JSON.parse(readFileSync(receiptArg));
assert.equal(receipt.releaseAdmission,false);assert.equal(receipt.deploy,false);assert.equal(receipt.foregroundOnly,true);
const hash=b=>createHash("sha256").update(b).digest("hex");
const inv=readFileSync(resolve(root,"app/package-inventory.json"));
assert.equal(hash(inv),receipt.candidateSeal);
const files=new Map();
for(const r of JSON.parse(inv).entries){const path=resolve(root,r.path);assert(path.startsWith(root+sep)&&!files.has(r.path));const bytes=readFileSync(path);assert.equal(bytes.length,r.bytes);assert.equal(hash(bytes),r.sha256);files.set(r.path,bytes);}
assert.equal(files.size,receipt.files);
const originalWorker=files.get("install-worker.js").toString(),line=originalWorker.split("\n")[0];
assert(line.startsWith("const COHORT=")&&line.endsWith(";"));
const cohort=JSON.parse(line.slice(13,-1));assert.equal(cohort.id,receipt.cohort);assert.equal(hash(JSON.stringify(cohort.entries)),cohort.id);
for(const r of cohort.entries){const b=files.get(r.path);assert.equal(b.length,r.bytes);assert.equal(hash(b),r.sha256);}
const prefix="/bfit/app/",production="https://bfit-app.trainwithbfit.workers.dev",types={html:"text/html",mjs:"text/javascript",js:"text/javascript",json:"application/json",css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp",webmanifest:"application/manifest+json"};
let served=new Map(files),origin;
const server=createServer((req,res)=>{
 const path=new URL(req.url,"http://127.0.0.1").pathname;
 if(!path.startsWith(prefix)||req.method!=="GET"){res.writeHead(404);res.end();return;}
 const rel=path.slice(prefix.length),bytes=served.get(rel);
 if(!bytes){res.writeHead(404);res.end();return;}
 res.writeHead(200,{"Content-Type":types[rel.split(".").pop()]||"application/octet-stream","Cache-Control":"no-store"});res.end(bytes);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
origin="http://127.0.0.1:"+server.address().port;
const base=origin+prefix;
// Substitute only reviewed exact origin strings in these named modules;
// preserve all other guards/semantics. Update the test-only cohort hashes
// so the real worker verifies every byte it actually serves.
for(const rel of ["runtime/guest-record-authority.mjs","runtime/common-transaction.fixture.mjs","app/native-recovery-review.mjs","runtime/common-safety-actions.mjs","app/welcome-activity.mjs","install/download.mjs"]){
 const text=files.get(rel).toString();assert(text.includes(production),rel);
 served.set(rel,Buffer.from(text.replaceAll(production,origin)));
}
const entries=cohort.entries.map(e=>{const b=served.get(e.path);return {path:e.path,bytes:b.length,sha256:hash(b)};});
const testCohort={id:hash(JSON.stringify(entries)),entries};
served.set("install-worker.js",Buffer.from("const COHORT="+JSON.stringify(testCohort)+";"+originalWorker.slice(line.length).replaceAll(production,origin)));
served.set("install/download-info.json",Buffer.from(JSON.stringify({files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false})));
const browser=await chromium.launch({headless:true}),checks=[];
try{
 const context=await browser.newContext({serviceWorkers:"allow",viewport:{width:390,height:844}});
 const page=await context.newPage();page.setDefaultTimeout(20000);
 const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 await page.goto(base+"install/download.html");
 await page.waitForFunction(()=>!document.querySelector("#download").disabled&&document.querySelector("#status").textContent.includes("Training is not downloaded on this device."));
 await page.locator("#download").click();
 await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:60000});
 await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:15000});
 await page.goto(base+"app/index.html");
 const setup=page.getByRole("button",{name:"Start saving workouts on this device",exact:true});
 const modal=page.getByRole("dialog",{name:"What would you like to do today?"});
 await setup.click();await modal.waitFor();await modal.getByRole("button",{name:"Not right now · Open app"}).click();
 await page.reload();
 await page.getByRole("button",{name:"Choose what to do today",exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL),base+"install-worker.js");
 const snap=()=>page.evaluate(async()=>{const a=await import("./runtime/guest-record-authority.mjs").catch(()=>import("../runtime/guest-record-authority.mjs"));return (await a.inspectGuestAuthority(indexedDB)).snapshot;});
 const before=await snap();assert(before?.rows?.length>=2);
 const sole=()=>page.evaluate(async()=>{const m=await import("./welcome-idle-evidence.mjs");return m.readSoleWindowEvidence(navigator.serviceWorker);});
 assert.equal(await sole(),true);
 const ready=await page.evaluate(async()=>{const [m,a,p,e]=await Promise.all([import("./training-dashboard.mjs"),import("../runtime/guest-record-authority.mjs"),import("../shared/workout-import/personal-store-adapter-candidate.mjs"),import("./welcome-idle-evidence.mjs")]);const observed=await a.inspectGuestAuthority(indexedDB),personal=await p.createPersonalLocalStore({inspectAuthority:a.inspectGuestAuthority,mutateAuthority:()=>{throw Error("Read only");}}).read(indexedDB);const seed=await (await fetch("./empty-records.json")).json();const dashboard=await m.readDashboard(indexedDB);return {idle:e.idleAuthorityEvidence({observed,personal,emptyNativeRows:seed}),status:dashboard.view.status,priority:dashboard.view.priority};});
 console.log("WELCOME_FOREGROUND_REAL_EVIDENCE "+JSON.stringify(ready));
 assert.equal(ready.idle,true);assert.equal(ready.status,"ready");assert(!["review-records","review-safety","review-next-step"].includes(ready.priority));
 checks.push("actual worker controls canonical shell and verifies sole window; real authority idle");
 await page.evaluate(()=>{let visible="visible",offset=0;const Real=window.Date,base=Real.now();Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>visible});window.Date=class extends Real{constructor(...args){super(...(args.length?args:[base+offset]));}static now(){return base+offset;}};window.__testReturn=(elapsed)=>{visible="hidden";document.dispatchEvent(new Event("visibilitychange"));offset+=elapsed;visible="visible";document.dispatchEvent(new Event("visibilitychange"));};});
 const simulate=ms=>page.evaluate(ms=>window.__testReturn(ms),ms);
 const refuse=async(label,ms=3600000)=>{await simulate(ms);await page.waitForTimeout(1600);assert.equal(await modal.count(),0,label);checks.push(label);};
 await refuse("brief return does not interrupt",3599999);
 const other=await context.newPage();await other.goto(base+"app/index.html#train");
 assert.equal(await sole(),false);await refuse("second window blocks automatic welcome");await other.close();
 await page.bringToFront();assert.equal(await sole(),true);
 await page.evaluate(()=>sessionStorage.setItem("personal.quick.timer.tab.v1","test-positive-checkpoint"));await refuse("timer checkpoint blocks automatic welcome");await page.evaluate(()=>sessionStorage.removeItem("personal.quick.timer.tab.v1"));
 await page.getByText("Welcome preferences",{exact:true}).click();const pref=page.getByRole("checkbox",{name:"Show choices after an hour away"});
 await pref.uncheck();await page.getByText("Welcome preferences",{exact:true}).click();await refuse("explicit opt-out blocks automatic welcome");
 await page.getByText("Welcome preferences",{exact:true}).click();await pref.check();await page.getByText("Welcome preferences",{exact:true}).click();
 await simulate(3600000);await modal.waitFor();assert.deepEqual(await snap(),before);
 await modal.getByRole("button",{name:"Not right now · Open app"}).click();await modal.waitFor({state:"hidden"});checks.push("exact hour opens and dismisses without authority mutation");
 // Reset lifecycle on a genuine user interaction, then reopen and choose.
 await page.getByText("Welcome preferences",{exact:true}).click();await page.getByText("Welcome preferences",{exact:true}).click();
 await simulate(3600000);await modal.waitFor();
 await modal.getByRole("button",{name:"Choose or continue a workout",exact:true}).click();
 await page.waitForURL(base+"app/index.html#train");assert.deepEqual(await snap(),before);
 checks.push("foreground intent revalidated; existing Train route and records preserved");
 assert.deepEqual(errors,[]);await context.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
mkdirSync("artifacts/experience-foreground",{recursive:true});
writeFileSync("artifacts/experience-foreground/report.json",JSON.stringify({seal:receipt.candidateSeal,testCohort:testCohort.id,checks,releaseAdmission:false,deploy:false,limitations:"Actual Chromium service worker and disposable authority; loopback-only origin substitutions and simulated elapsed visibility events. Physical device pending."},null,2));
console.log("WELCOME_FOREGROUND_REAL_PASS "+JSON.stringify({checks:checks.length}));
