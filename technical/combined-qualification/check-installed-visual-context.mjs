// Reuse the owner's exact geometry probe and check real in-app SVG renders.
// Isolated visual preview, no clinical efficacy claim or deployment.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
import {startInstalledConsentServer} from "./installed-consent-server.mjs";
const root=process.env.BFIT_COMBINED_CANDIDATE_ROOT,reading=root==="combined-reading-upgrade-preview",dir=root+"/candidate";
assert(["combined-visual-preview","combined-reading-upgrade-preview"].includes(root));
const raw=readFileSync(dir+"/app/package-inventory.json"),meta=JSON.parse(readFileSync(root+"/review.json")),sha=b=>createHash("sha256").update(b).digest("hex");assert.equal(sha(raw),meta.candidateSeal);
const index=new Map(JSON.parse(raw).entries.map(e=>[e.path,e]));
const read=p=>{const b=readFileSync(join(dir,p)),e=index.get(p);assert.equal(e.sha256,sha(b));assert.equal(e.bytes,b.length);return b;};
if(!reading){
 const probe=resolve("visual-source/scripts/instructional-visual-geometry.mjs");
 assert.equal(execFileSync("git",["hash-object","scripts/instructional-visual-geometry.mjs"],{cwd:"visual-source",encoding:"utf8"}).trim(),"34b4b720502d56e2ee9225b8cf87da3b1de42355");
 const tmp=mkdtempSync(join(tmpdir(),"bfit-geometry-"));
 try{
  // Only for the unchanged owner probe's file lookup, alias the actual native
  // controllers to its original website filenames. No source modification.
  for(const p of ["milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/guide-preview.js","guides/50-plus/example-week.html","guides/50-plus/index.html","guides/mobility/example-week.html","guides/foundation/example-week.html"]){
   const src=/first-(push|pull)-up\/index.html$/.test(p)?p.replace("index.html","native-transaction-controller.js"):p;
   const f=join(tmp,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,read(src));
  }
  execFileSync(process.execPath,[probe],{cwd:tmp,stdio:"inherit"});
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
const active=[
 ["push","milestones/first-push-up/index.html#setup",".position-diagrams svg",3],
 ["pull","milestones/first-pull-up/index.html#start",'svg[aria-label^="Front view of the pull-up"]',1],
 ["pistol","milestones/first-pistol-squat/index.html#learn",'[data-bfit-visual="supported-single-leg-squat"] svg',1],
 ["hinge","guides/foundation/example-week.html#strength-lessons",'[data-bfit-visual="squat-vs-hip-hinge"] svg',1],
 ["hips","guides/mobility/example-week.html#ninety",'[data-bfit-visual="ninety-hip-rotation"] svg',1],
 ["overhead","guides/mobility/example-week.html#overhead-squat",'[data-bfit-visual="unloaded-overhead-squat"] svg',1],
 ["chair","guides/50-plus/example-week.html#week",'[data-bfit-visual="chair-rise-positions"] svg',1],
 ["bone","guides/50-plus/index.html",'svg[aria-labelledby="bone-title bone-desc"]',1],
 ["bone-example","guides/50-plus/example-week.html#learn",'svg[aria-labelledby="bone-title bone-desc"]',1]
];
const readingState=reading?JSON.parse(readFileSync(dir+"/offline/reading-cohort-manifest.json","utf8")):null;\nconst successor=reading?(readingState.nextSuccessor||readingState.successor):null;
const successorId=successor?.id;
if(reading)assert(/^app-reading-\d+$/.test(successorId||""));
const specs=reading?active.filter(x=>["hinge","hips","overhead","chair","bone-example"].includes(x[0])).map(([n,p,s,c])=>[n,"offline/releases/"+successorId+"/"+p,s,c]):active;
const screenshotDir="visual-review-screenshots";mkdirSync(screenshotDir,{recursive:true});
const server=await startInstalledConsentServer(),base=server.base;
let renders=0;const metrics=[];
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch(),ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"}),p=await ctx.newPage();
 try{
  await server.install(p);const fingerprint=await server.cacheFingerprint(p);
  const snap=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  const initial=await snap();
  if(reading){
   await p.goto(base+"offline/pilot.html");await p.locator("#choices:not([disabled])").waitFor();
   for(const id of ["foundation","mobility","keep-moving"])await p.locator("#resource-options input[value="+id+"]").check();
   await p.getByRole("button",{name:"Download selected",exact:true}).click();
   await p.getByRole("link",{name:"Open Mobility",exact:true}).waitFor();
   assert((await p.getByRole("link",{name:"Open Mobility",exact:true}).getAttribute("href")).includes(successorId));
  }
  await ctx.setOffline(true);server.disconnect(true);
  for(const [name,path,selector,count] of specs){
   for(const width of [320,390,768,1200]){
    await p.setViewportSize({width,height:844});const errors=[];const listener=e=>errors.push(e.message);p.on("pageerror",listener);
    try{
     await p.goto(base+path,{waitUntil:"load"});
     if(name==="pull"&&!reading){
      // The native route opens setup for a fresh record; the figure belongs
      // to the actual assisted starting check, not a website-only start page.
      const existing=p.locator(selector);
      const method=p.locator('#setup [name="method"][value="machine"]');
      await existing.first().or(method).first().waitFor({state:"attached",timeout:10000});
      if(!await existing.count()){
       await method.check();
       await p.locator("#setting").fill("70 lb assistance");
       await p.locator('#setup [name="mode"][value="solo"]').check();
       await p.locator('#setup [name="days"][value="2"]').check();
       await p.locator('#setup [name="pain"][value="no"]').check();
       await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
      }
     }
     const loc=p.locator(selector);await loc.first().waitFor({state:"attached",timeout:10000});assert.equal(await loc.count(),count,engine+" "+name);
     if(reading)await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==="paused");
     for(let i=0;i<count;i++){
      const svg=loc.nth(i);await svg.evaluate(e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;});
      await svg.scrollIntoViewIfNeeded();assert(await svg.isVisible(),engine+" "+name);
      const g=await svg.evaluate(e=>{
       const b=e.viewBox.baseVal,r=e.getBoundingClientRect(),labels=[...e.querySelectorAll("text")].map(t=>{const q=t.getBBox();return {x:q.x,y:q.y,w:q.width,h:q.height,text:t.textContent};});
       return {width:r.width,height:r.height,left:r.left,right:r.right,role:e.getAttribute("role"),label:e.getAttribute("aria-label")||e.getAttribute("aria-labelledby"),labelTargets:(e.getAttribute("aria-labelledby")||"").split(/\s+/).filter(Boolean).every(id=>!!document.getElementById(id)),outside:labels.filter(t=>t.x< b.x-.5||t.y<b.y-.5||t.x+t.w>b.x+b.width+.5||t.y+t.h>b.y+b.height+.5),overlap:labels.flatMap((a,i)=>labels.slice(i+1).filter(b=>Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>3&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>3).map(b=>[a.text,b.text])),scroll:document.documentElement.scrollWidth};
      });
      assert.equal(g.role,"img");assert(g.label&&g.labelTargets&&g.width>0&&g.height>0);
      assert(g.left>=-2&&g.right<=width+2&&g.scroll<=width+2,engine+" "+name+" "+width+" viewport "+JSON.stringify(g));
      assert.deepEqual(g.outside,[],engine+" "+name+" clipped labels");assert.deepEqual(g.overlap,[],engine+" "+name+" overlapping labels");assert.deepEqual(errors,[]);
      if(engine==="chromium"&&width===390)await p.screenshot({path:join(screenshotDir,(reading?"reading-":"visual-")+name+".png"),fullPage:true});
      metrics.push({engine,name,width,renderWidth:Math.round(g.width),renderHeight:Math.round(g.height)});renders++;
     }
    }finally{p.off("pageerror",listener);}
   }
  }
  if(reading){await p.goto(base+"app/index.html#today");await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();assert.deepEqual(await snap(),initial,"reading figures cannot mutate native authority");}
  assert.deepEqual(await server.cacheFingerprint(p),fingerprint);
 }finally{await ctx.setOffline(false);server.disconnect(false);await ctx.close();await browser.close();}
}}finally{await server.close();}
assert.equal(renders,reading?60:132);
console.log(JSON.stringify({audit:"installed-approved-visual-context",candidateSeal:meta.candidateSeal,reading,renders,engines:3,widths:[320,390,768,1200],metrics,releaseAdmission:false}));
