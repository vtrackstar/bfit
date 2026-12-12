import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="production-release-candidate",base="https://vtrackstar.github.io/bfit/app/";
const read=p=>readFileSync(join(root,p));
const inv=JSON.parse(read("app/package-inventory.json")),handoff=JSON.parse(read("app/route-handoff.json"));
const expected=JSON.parse(readFileSync("app-assembled/app/package-inventory.json","utf8")).entries.map(e=>e.path).concat(["index.html","maintenance.mjs","authority.mjs","app/route-handoff.json",...handoff.entryPreviews]);
assert.deepEqual(inv.entries.map(e=>e.path).sort(),expected.sort());
assert.equal(handoff.deploy,false);assert.equal(handoff.productionWrites,false);
assert.equal(handoff.routes.length,4);
assert.equal(handoff.entryPreviews.length,4);
for(const r of handoff.routes){
 const path=r.legacyPath.slice("/bfit/".length);
 assert.equal(execFileSync("git",["hash-object",path],{cwd:"main-source",encoding:"utf8"}).trim(),r.sourceBlob);
 assert.equal(r.canonicalPath,"/bfit/app/"+path);
 assert.equal(r.action,"retain-live-until-admitted");
 assert(expected.includes(path));
}
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
const admitted=new Set(expected);
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext();
  await ctx.route("**/*",r=>{
   const u=r.request().url();if(!u.startsWith(base))return r.abort();
   const p=u.slice(base.length).split("?")[0];if(!admitted.has(p))return r.abort();
   const mime=p.endsWith(".html")?"text/html":p.endsWith(".js")||p.endsWith(".mjs")?"text/javascript":p.endsWith(".json")?"application/json":p.endsWith(".css")?"text/css":"application/octet-stream";
   return r.fulfill({contentType:mime,body:read(p)});
  });
  const p=await ctx.newPage();await p.goto(base+"index.html");
  await p.getByRole("status").filter({hasText:"Records unavailable or not found"}).waitFor();
  ck(await p.getByRole("heading",{name:"Training records under review"}).count()===1,engine+" root maintenance entry");
  ck(await p.getByRole("button",{name:"Export existing records"}).isDisabled(),engine+" no empty record export");
  const result=await p.evaluate(async()=>{
   const core=await import("./runtime/common-transaction.fixture.mjs");
   const recovery=await import("./runtime/pistol-action-recovery.fixture.mjs");
   const timer=await import("./runtime/5k-page-lock.fixture.mjs");
   let opens=0,locks=0;const fake={open(){opens++;throw Error("Unexpected open");}};
   const denied=[];
   for(const fn of [()=>core.initializeFixture(fake,true,[]),()=>core.mutateFixture(fake,{allowStaleSafety:true,decide:()=>({ok:true})}),()=>core.stageQuarantinedFixture(fake,{schema:1,revision:0,quarantined:true,rows:[]},{confirmed:true}),()=>recovery.createRecoveryFixture(fake,"pistol").read(),()=>recovery.createRecoveryFixture(fake,"pistol").prepare({method:"create"},0)]){
    try{await fn();denied.push(false);}catch(e){denied.push(String(e).includes("Production cutover not admitted"));}
   }
   const lock=await timer.acquireTimerPageLock({request(){locks++;throw Error("Unexpected lock");}});
   return {denied,opens,locks,lock};
  });
  ck(result.denied.length===5&&result.denied.every(Boolean)&&result.opens===0,engine+" all authority and draft writes denied before open");
  ck(result.lock===null&&result.locks===0,engine+" timer ownership denied");
  await p.goto(base+"app/index.html");
  const shellButton=p.getByRole("button",{name:"Initialize fictional app records",exact:true}).or(p.getByRole("button",{name:"Check records again",exact:true}));await shellButton.waitFor();
  ck(await shellButton.count()===1,engine+" private nested shell renders");
  for(const [i,r] of handoff.routes.entries()){
   await p.goto(base+handoff.entryPreviews[i]);
   ck(await p.locator("script,form").count()===0,engine+" handoff preview has no writer");
   ck(await p.getByRole("link",{name:"Open shared guide"}).getAttribute("href")===r.canonicalPath,engine+" entry points to canonical controller");
   const res=await p.goto("https://vtrackstar.github.io"+r.canonicalPath);
   ck(res?.ok()===true,engine+" canonical guide exists "+r.canonicalPath);
  }
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"private production-path package, intercepted HTTPS only; no writes or deployment",releaseAdmission:false,deploy:false}));
assert.equal(checks,51);
