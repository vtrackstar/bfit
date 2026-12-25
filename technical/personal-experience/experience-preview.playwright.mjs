import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {createServer} from "node:http";

import {resolve} from "node:path";
const engine=process.env.BFIT_PREVIEW_BROWSER||"chromium";
const browser=await ({chromium,webkit}[engine]).launch({headless:true});
const out=resolve("artifacts/experience-preview",engine);mkdirSync(out,{recursive:true});
const reports=[];
const html=readFileSync(resolve("technical/personal-experience/experience-preview.html"));
const plusFiles=new Map(["plus-experience-preview.html","plus-membership.mjs","plus-period-review.mjs","plus-opaque-preview.mjs","plus-report-controls.mjs","plus-report-delivery.mjs","plus-report.mjs","plus-report-pdf.mjs","plus-report-xlsx.mjs","plus-set-observations.mjs","plus-comprehensive-report.mjs","plus-comprehensive-demo.mjs","plus-report-education.mjs","plus-report-charts.mjs","plus-performance-review.mjs","welcome-activity.mjs"].map(name=>["/"+name,readFileSync(resolve("technical/personal-experience",name))]));
const server=createServer((req,res)=>{
 if(req.method!=="GET"){res.writeHead(405);res.end();return;}
 const bytes=req.url==="/"?html:plusFiles.get(req.url);
 if(!bytes){res.writeHead(404);res.end();return;}
 res.writeHead(200,{"Content-Type":req.url.endsWith(".mjs")?"text/javascript; charset=utf-8":"text/html; charset=utf-8"});res.end(bytes);
});
await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
const origin="http://127.0.0.1:"+server.address().port;
try{
 for(const width of [320,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const requests=[],errors=[];
   await context.route("**/*",route=>{if(route.request().url().startsWith(origin+"/"))return route.continue();requests.push(route.request().url());return route.abort();});
   const page=await context.newPage();page.on("pageerror",e=>errors.push(String(e)));
   page.on("response",r=>{if(r.status()>=400&&r.request().resourceType()==="script")errors.push("Module "+new URL(r.url()).pathname+" returned "+r.status());});
   await page.goto(origin+"/");
   const nav=page.getByRole("navigation",{name:"App navigation"});
   const h=()=>page.locator("#screen h1");
   const check=async(name)=>{
    const result=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,small:[...document.querySelectorAll("button,select,summary")].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<44).map(e=>e.textContent.trim()),headings:document.querySelectorAll("#screen h1").length}));
    assert.equal(result.overflow,false,name+" overflow");assert.deepEqual(result.small,[],name+" touch targets");assert.equal(result.headings,1);
    await page.screenshot({path:resolve(out,width+"-"+name+".png"),fullPage:true});
    reports.push({width,screen:name,...result});
   };
   assert.equal(await nav.isVisible(),false);assert.equal(await h().innerText(),"What would you like to do today?");
   await check("welcome-new");
   await page.getByRole("button",{name:"Not right now · Open app"}).click();
   assert.equal(await h().innerText(),"Your day");assert.equal(await nav.isVisible(),true);assert.equal(await nav.locator('button[aria-current=page]').innerText(),"Today");
   assert.equal(await h().evaluate(e=>document.activeElement===e),true);
   await check("today");
   await nav.getByRole("button",{name:"Train",exact:true}).click();await check("train");
   await page.getByRole("button",{name:/Import a program/}).click();assert.equal(await h().innerText(),"Import a program");assert.equal(await page.getByText("Preview destination").isVisible(),true);
   await page.getByRole("button",{name:"Return to Train",exact:true}).click();assert.equal(await h().innerText(),"Let's train");
   await nav.getByRole("button",{name:"Progress",exact:true}).click();assert.equal(await page.getByText("Your progress starts here").isVisible(),true);await check("progress-empty");
   await nav.getByRole("button",{name:"More",exact:true}).click();await check("more");
   await page.getByText("Change preview scenario or theme").click();
   await page.getByLabel("Scenario").selectOption("program");await page.getByRole("button",{name:"Show welcome"}).click();assert.equal(await nav.isVisible(),false);assert.equal(await page.getByText("Lower body strength",{exact:true}).isVisible(),true);await check("welcome-program");
   await page.getByRole("button",{name:/Continue program/}).click();assert.equal(await h().innerText(),"Saved workout");assert.equal(await page.getByText("Preview destination").isVisible(),true);
   await page.getByLabel("Scenario").selectOption("rest");await page.getByRole("button",{name:"Show welcome"}).click();assert.equal(await page.getByText("A day to recover",{exact:true}).isVisible(),true);await page.getByLabel("Theme").selectOption("dark");await check("welcome-rest-dark");
   await page.getByRole("button",{name:"Not right now · Open app"}).click();await nav.getByRole("button",{name:"Progress",exact:true}).click();await check("progress-dark");
   // Independent Plus fixture, never included in the sealed guest package.
   await page.goto(origin+"/plus-experience-preview.html");
   const scenario=page.getByLabel("Review membership state");
   await page.getByText("Basic workout history and raw exports remain Free.",{exact:true}).waitFor().catch(e=>{throw Error("Plus preview failed to initialize: "+JSON.stringify({errors,requests})+"; "+e.message);});
   for(const state of ["guest","free","active-plus","active-coaching","expired","offline","unknown"]){
    await scenario.selectOption(state);
    await page.locator("#progress").click();
    const entitled=["active-plus","active-coaching"].includes(state);
    assert.equal(await page.getByRole("heading",{name:"Recorded workout completions",exact:true}).count(),entitled?1:0);
    assert.equal(await page.getByText("Basic workout history and raw exports remain Free.",{exact:true}).isVisible(),true);
    if(entitled)assert.equal(await page.getByText("Previous equal-length period: 1",{exact:true}).isVisible(),true);
    assert.equal(await page.getByRole("heading",{name:"Beyond workout counts",exact:true}).count(),entitled?1:0);
    assert.equal(await page.getByText("Understand your metric",{exact:true}).count(),entitled?1:0);
    assert.equal(await page.getByText("Professional coach analysis",{exact:true}).count(),entitled?1:0);
    assert.equal(await page.locator(".metric-comparison").count(),entitled?1:0);
    assert.equal(await page.locator(".history-plot svg").count(),entitled?1:0);
    if(entitled){assert((await page.locator(".history-plot svg circle").count())>=2);assert.equal(await page.locator(".history-plot svg polyline").count(),0);}
    assert.equal(await page.getByText("Included report sections and coverage",{exact:true}).count(),entitled?1:0);
    assert.equal(await page.getByRole("button",{name:"Download PDF",exact:true}).count(),entitled?1:0);
    assert.equal(await page.getByRole("button",{name:"Download Excel",exact:true}).count(),entitled?1:0);
    if(entitled&&width===390){
     for(const [label,ext,signature] of [["Download PDF",".pdf","%PDF-"],["Download Excel",".xlsx","PK"]]){
      const waiting=page.waitForEvent("download");await page.getByRole("button",{name:label,exact:true}).click();
      const file=await waiting;assert(file.suggestedFilename().endsWith(ext));const path=await file.path();const bytes=readFileSync(path);assert(bytes.subarray(0,signature.length).toString()===signature);assert(bytes.includes(Buffer.from(ext===".xlsx"?"xl/worksheets/sheet17.xml":"BFIT PERSONAL PLUS")));await page.getByText("Report prepared.",{exact:true}).waitFor();
     }
    }
    const opaque=page.locator(".locked-silhouette");
    assert.equal(await opaque.count(),["guest","free","expired"].includes(state)?1:0);
    if(await opaque.count()){assert.equal(await opaque.locator(".silhouette-bars span").count(),4);assert.equal(await opaque.innerText(),"Plus insights");assert.equal(await opaque.locator("[title],[data-value],svg,canvas").count(),0);await page.screenshot({path:resolve(out,width+"-opaque-"+state+".png"),fullPage:true});}
    await page.locator("#more").click();
    assert.equal(await page.getByText("Local records, manual backup and raw export remain available.",{exact:true}).isVisible(),true);
    assert.equal(await page.getByText("Automatic cloud backup",{exact:true}).count(),entitled?1:0);
    assert.equal(await page.getByText("10% off eligible BFIT services (proposed)",{exact:true}).count(),entitled?1:0);
    const result=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,small:[...document.querySelectorAll("button,select")].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<44).map(e=>e.textContent.trim()),headings:document.querySelectorAll("#content h1").length}));
    assert.equal(result.overflow,false);assert.deepEqual(result.small,[]);assert.equal(result.headings,1);
    await page.screenshot({path:resolve(out,width+"-plus-"+state+".png"),fullPage:true});
    reports.push({width,screen:"plus-"+state,...result});
   }
   assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>localStorage.length),0);
  }finally{await context.close();}
 }
}finally{await browser.close();await new Promise(ok=>server.close(ok));}
writeFileSync(resolve(out,"report.json"),JSON.stringify({engine,reports,releaseAdmission:false,prototypeOnly:true},null,2));
console.log(engine+": "+reports.length+" preview screen checks passed");
