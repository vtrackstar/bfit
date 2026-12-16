import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path));
const transition=JSON.parse(readFileSync("consolidated-route-handoff-rehearsal/transition.json","utf8"));
const digest=b=>createHash("sha256").update(b).digest("hex");
assert.equal(transition.packageInventorySha256,digest(readFileSync(root+"/app/package-inventory.json")));
const aliases=new Map(transition.entries.flatMap(e=>e.aliases.map(a=>[a,e])));
for(const e of transition.entries){assert.equal(e.sourceSha256,digest(readFileSync(join("main-source",e.path))));assert.equal(e.replacementSha256,digest(readFileSync(join("consolidated-route-handoff-rehearsal",e.path))));}
const names=["Build Your Glutes","Build Your Mobility","Build Your Conditioning","Keep Moving 50+","Weekend Warrior"];
const traces=[];
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:740},timezoneId:"America/New_York",reducedMotion:"reduce"});
  const missing=[],external=[],requests=new Map();let phase="onboarding";
  await ctx.route("**/*",r=>{const url=r.request().url(),u=new URL(url),entry=aliases.get(u.pathname);if(u.origin===new URL(base).origin&&entry)return r.fulfill({contentType:"text/html",body:readFileSync(join("consolidated-route-handoff-rehearsal",entry.path))});if(!url.startsWith(base)){external.push(url);return r.abort();}let p=new URL(url).pathname.slice(new URL(base).pathname.length);const key=phase+"|"+p;requests.set(key,{phase,path:p,type:r.request().resourceType(),count:(requests.get(key)?.count||0)+1,admitted:paths.has(p),query:u.search});if(!paths.has(p)){if(["script","stylesheet","document"].includes(r.request().resourceType()))missing.push(p);return r.abort();}return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,p))});});
  const p=await ctx.newPage(),pageErrors=[];p.on("pageerror",e=>pageErrors.push({url:p.url(),error:e.message}));await p.goto(base+"app/index.html");
  await p.getByRole("link",{name:"Review existing training records",exact:true}).waitFor();ck(await p.getByRole("link",{name:"Review existing training records",exact:true}).count()===1,name+" migration available before initialization");
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await p.getByRole("button",{name:"Train",exact:true}).click();
  for(const title of names){
   phase=title;
   const link=p.getByRole("link",{name:"Open "+title,exact:true});await link.click();
   await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   ck(await p.getByRole("link",{name:"Back to BFit app",exact:true}).isVisible(),name+" "+title+" has app return");
   ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" "+title+" fits 320px viewport");
   await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
  }
  phase="records";await p.getByRole("button",{name:"More",exact:true}).click();await p.getByRole("link",{name:"Review safety records",exact:true}).click();await p.getByRole("heading",{name:"Training safety records"}).waitFor();
  // The HTML heading is visible before the module populates the selector and reads the ledger.
  await p.getByRole("status").filter({hasText:"No active concern recorded for this guide"}).waitFor();
  ck(await p.locator("#source option").count()===18,name+" common safety center reached with all native sources");
  await p.getByRole("link",{name:"Back to app",exact:true}).click();await p.getByRole("button",{name:"More",exact:true}).click();await p.getByRole("link",{name:"Review existing training records",exact:true}).click();await p.getByRole("heading",{name:"Review existing training"}).waitFor();
  ck(await p.getByRole("link",{name:"Back to BFit app",exact:true}).count()===1,name+" migration navigation");
  // Exercise exact former website paths, not merely links on the new shell.
  phase="old-route-aliases";for(const [alias,entry] of aliases){
   await p.goto(new URL(base).origin+alias+"#setup");
   ck(await p.locator("script,form,iframe").count()===0,name+" former route has no executable writer "+alias);
   ck(await p.getByRole("link",{name:"Open shared resource",exact:true}).getAttribute("href")===entry.canonical,name+" exact canonical target "+alias);
  }
  for(const entry of transition.entries){
   phase=entry.path;await p.goto(new URL(base).origin+entry.aliases[0]);
   await p.getByRole("link",{name:"Open shared resource",exact:true}).click();
   await p.waitForURL(new URL(base).origin+entry.canonical,{waitUntil:"load"});
   // Do not tear down a newly opened native controller mid-import.
   if(entry.path.startsWith("guides/")&&entry.kind==="training")await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   await p.waitForLoadState("networkidle");
   ck(new URL(p.url()).pathname===entry.canonical,name+" former route reaches sealed resource "+entry.path);
  }
  ck(missing.length===0,name+" no test-server fallback for document/script/style: "+JSON.stringify(missing));
  ck(await p.evaluate(()=>localStorage.length===0),name+" no competing storage");
  ck(pageErrors.length===0,name+" no uncaught page errors: "+JSON.stringify(pageErrors));
  traces.push({engine:name,requests:[...requests.values()],external,missing,pageErrors});
  await ctx.close();
 }finally{await browser.close();}
}
writeFileSync("offline-training-runtime-trace.json",JSON.stringify({scope:"actual sealed online navigation; not full workout or offline qualification",inventorySha256:transition.packageInventorySha256,traces,releaseAdmission:false},null,2));
console.log(JSON.stringify({checks,scope:"sealed package navigation and exact 19-entry/31-alias overlay; no proof of old writer exclusion",releaseAdmission:false}));assert.equal(checks,291);
