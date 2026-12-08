// Automated beginner-oriented task walkthrough. Not independent novice testing.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path));
const reading=JSON.parse(readFileSync(root+"/app/reading-manifest.json","utf8"));
const mobility=reading.find(r=>r.path==="guides/mobility/example-week.html");assert(mobility);
const cases=[["chromium",chromium,320],["chromium",chromium,390],["chromium",chromium,768],["chromium",chromium,1366],["firefox",firefox,320],["webkit",webkit,320]];
let checks=0;
for(const [engine,type,width] of cases){
 const browser=await type.launch(),ck=(v,msg)=>{assert(v,engine+" "+width+" "+msg);checks++};
 try{
  const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:"reduce"});
  await ctx.route("**/*",r=>{const url=r.request().url();if(!url.startsWith(base))return r.abort();const path=new URL(url).pathname.slice(new URL(base).pathname.length);if(!paths.has(path))return r.abort();return r.fulfill({contentType:path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,path))});});
  const p=await ctx.newPage(),pageErrors=[];p.on("pageerror",e=>pageErrors.push(e.message));
  const heading=title=>p.getByRole("heading",{name:title,exact:true});
  const tab=title=>p.getByRole("button",{name:title,exact:true});
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  const fit=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  await p.goto(base+"app/index.html");
  await tab("Start saving workouts on this device").waitFor();
  ck(await p.getByRole("link",{name:"Review existing training records",exact:true}).isVisible(),"existing history has explicit route");
  ck((await read()).status==="missing","opening app does not create training records");
  await tab("Learn").focus();await p.keyboard.press("Enter");await heading("Learn").waitFor();
  // Learn intentionally renders its heading before the lazy manifest fetch completes.
  const mobilityLink=p.getByRole("link",{name:"Read "+mobility.title,exact:true});await mobilityLink.waitFor();
  ck(await mobilityLink.isVisible(),"learning is discoverable before setup");
  ck(await p.locator("#screen").getAttribute("aria-busy")===null,"reading manifest completed");
  ck((await read()).status==="missing","reading list does not require initialization");
  await p.getByRole("link",{name:"Read "+mobility.title,exact:true}).click();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).waitFor();
  ck(await p.getByRole("link",{name:"Back to BFit app",exact:true}).getAttribute("href").then(x=>x.endsWith("#learn")),"reading returns to learning intent");
  ck((await read()).status==="missing","reading guide does not start training");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await heading("Learn").waitFor();await mobilityLink.waitFor();
  ck(await fit(),"reading directory fits viewport");
  await tab("Today").click();await tab("Start saving workouts on this device").click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await tab("Train").click();await heading("What would you like to work on?").waitFor();
  ck(await p.getByText("Build stamina or recover between efforts using an activity you already know.",{exact:true}).isVisible(),"plain-language goal describes conditioning");
  ck(await p.getByText("Fit short strength and cardio sessions around a busy week.",{exact:true}).isVisible(),"busy-week goal clearly described");
  ck(await p.getByRole("button",{name:"Read a guide first",exact:true}).isVisible(),"learning optional from training");
  ck(await fit(),"training choices fit viewport");
  for(const item of ["Open Build Your Mobility","Open Keep Moving 50+","Open Weekend Warrior"]){
   const link=p.getByRole("link",{name:item,exact:true});const box=await link.boundingBox();ck(box&&box.height>=44,"touch target "+item);
  }
  const revision=(await read()).snapshot.revision;
  await tab("Progress").click();await heading("Your saved training").waitFor();ck((await read()).snapshot.revision===revision,"reviewing progress does not count a workout");
  await tab("More").click();await p.getByRole("button",{name:"Download a copy of your saved records",exact:true}).waitFor();
  ck(await p.getByRole("link",{name:"Review safety records",exact:true}).isVisible(),"safety has a distinct destination");
  ck(await p.getByRole("link",{name:"Review existing training records",exact:true}).isVisible(),"migration has a distinct destination");
  ck(await fit(),"record controls fit viewport");
  ck(await p.evaluate(()=>localStorage.length===0),"no secondary local storage writes in this walkthrough");
  ck(pageErrors.length===0,"no uncaught page errors: "+JSON.stringify(pageErrors));
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,cases:cases.length,scope:"automated beginner task walkthrough; independent novice and physical-device testing outstanding",releaseAdmission:false}));assert.equal(checks,21*cases.length);
