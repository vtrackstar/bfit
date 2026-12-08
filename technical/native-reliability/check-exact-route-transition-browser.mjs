import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const origin="https://vtrackstar.github.io",base="/bfit/app-rehearsal/",root="website-route-transition-rehearsal",app="production-migration-rehearsal";
const transition=JSON.parse(readFileSync(root+"/transition.json","utf8"));
const packagePaths=new Set(JSON.parse(readFileSync(app+"/app/package-inventory.json","utf8")).entries.map(e=>e.path).concat(["app/migration.html","app/migration.mjs"]));
const aliases=new Map(transition.entries.flatMap(e=>e.aliases.map(a=>[a,e])));
const sha=b=>createHash("sha256").update(b).digest("hex");
for(const e of transition.entries){assert.equal(sha(readFileSync(join("main-source",e.path))),e.sourceSha256);assert.equal(sha(readFileSync(join(root,e.path))),e.replacementSha256);}
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  await ctx.route("**/*",r=>{
   const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
   if(aliases.has(u.pathname))return r.fulfill({contentType:"text/html",body:readFileSync(join(root,aliases.get(u.pathname).path))});
   if(!u.pathname.startsWith(base))return r.abort();
   const p=u.pathname.slice(base.length);if(!packagePaths.has(p))return r.abort();
   const mime=p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream";
   return r.fulfill({contentType:mime,body:readFileSync(join(app,p))});
  });
  const p=await ctx.newPage();await p.goto(origin+base+"app/index.html");await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  for(const e of transition.entries){
   for(const old of e.aliases){
    await p.goto(origin+old+"#setup");
    ck(await p.locator("script,form,iframe").count()===0,engine+" old route has no controller");
    ck(await p.getByRole("link",{name:"Open shared training"}).getAttribute("href")===e.canonical,engine+" exact shared destination");
   }
   await p.getByRole("link",{name:"Open shared training"}).click();await p.waitForURL(origin+e.canonical);
   ck(new URL(p.url()).pathname===e.canonical,engine+" canonical route opened");
  }
  await p.goto(origin+"/bfit/milestones/first-push-up/index.html");
  await p.getByRole("link",{name:"Open shared training"}).click();
  await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  const record=await p.evaluate(async()=>{const m=await import("../../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  ck(record.status==="ready"&&record.snapshot.revision>0,engine+" former website URL leads to real shared native write");
  ck(await p.evaluate(()=>localStorage.length===0),engine+" no independent website storage writes");
  await p.goto(origin+base+"app/index.html");await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const same=await p.evaluate(async()=>{const m=await import("../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  ck(JSON.stringify(same)===JSON.stringify(record),engine+" application sees same authority");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual old route aliases mapped to single shared native controller in private rehearsal",oldTabsExcluded:false,releaseAdmission:false}));assert.equal(checks,69);
