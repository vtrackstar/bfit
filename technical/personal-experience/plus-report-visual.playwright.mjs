// Isolated visual and print qualification for the actual report renderer.
// All input is synthetic; no user records, provider access, or release admission.
import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {buildPlusReport,renderPrintableReport} from "./plus-report.mjs";
import {renderReportXlsx} from "./plus-report-xlsx.mjs";
const engine=process.env.BFIT_PREVIEW_BROWSER||"chromium";
const out=resolve("artifacts/plus-report-visual",engine);mkdirSync(out,{recursive:true});
const period={startDay:"2026-12-01",endDay:"2027-01-01"};
const entry=(date,reps,load,unit,basis="combined",side="total")=>({reps,load,loadUnit:unit,loadBasis:basis,sideBasis:side,recordedAt:date+"T11:00:00.000Z"});
const attempts=Array.from({length:12},(_,i)=>{const d="2026-12-"+String(2+i*2).padStart(2,"0");return {id:"fixture-"+i,status:i===3?"completed-with-skips":"completed",startedAt:d+"T10:00:00.000Z",completedAt:d+"T11:00:00.000Z",entries:[entry(d,5,100+i*5,"lb"),entry(d,8,30+i,"kg","per-implement","per-side")]};});
const prior={id:"fixture-prior",status:"completed",startedAt:"2026-11-09T10:00:00.000Z",completedAt:"2026-11-09T11:00:00.000Z",entries:[]};
const fixtures={populated:{status:"ready",revision:4,attempts:[...attempts,prior]},empty:{status:"ready",revision:5,attempts:[]}};
const browser=await ({chromium,webkit}[engine]).launch({headless:true});
const evidence=[];
try{
 for(const [scenario,input] of Object.entries(fixtures)){
  const report=buildPlusReport(input,period);assert.equal(report.status,"ready");
  const html=renderPrintableReport(report);
  assert(!html.includes("fixture-"));
  for(const width of [320,390,768,1440]){
   const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block"});
   const external=[],errors=[];
   await context.route("**/*",route=>{external.push(route.request().url());return route.abort();});
   const page=await context.newPage();page.on("pageerror",e=>errors.push(String(e)));
   await page.setContent(html);
   assert.equal(await page.getByRole("heading",{level:1}).count(),1);
   assert.equal(await page.locator(".highlights .metric").count(),3);
   assert.equal(await page.locator(".highlights .metric strong").first().textContent(),scenario==="populated"?"12":"0");
   assert.equal(await page.getByRole("heading",{name:"Coverage and interpretation",exact:true}).count(),1);
   assert.equal(await page.getByText("No medical or coaching assessment. Missing measurements are not zero.",{exact:true}).count(),1);
   assert.deepEqual(await page.locator(".period-comparison th[scope=col]").allTextContents(),["Recorded metric","Current","Previous"]);
   assert.equal(await page.getByText("Current and previous periods cover equal lengths of time.",{exact:true}).count(),1);
   const layout=await page.evaluate(()=>({
    overflow:document.documentElement.scrollWidth>innerWidth+1,
    clipped:[...document.querySelectorAll(".metric")].some(x=>x.scrollWidth>x.clientWidth+1),
    splitPeriodHeader:[...document.querySelectorAll(".period-comparison th[scope=col]:not(:first-child)")].some(x=>{const r=document.createRange();r.selectNodeContents(x);return r.getClientRects().length!==1||x.scrollWidth>x.clientWidth+1;}),
    wideTableReachable:document.querySelector(".wide-table")?.tabIndex===0,
    mobileWideTable:innerWidth>600||document.querySelector(".wide-table").scrollWidth>document.querySelector(".wide-table").clientWidth
   }));
   assert.equal(layout.overflow,false);assert.equal(layout.clipped,false);assert.equal(layout.splitPeriodHeader,false);assert.equal(layout.wideTableReachable,true);assert.equal(layout.mobileWideTable,true);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
   await page.screenshot({path:resolve(out,scenario+"-"+width+".png"),fullPage:true});
   evidence.push({scenario,width,...layout});
   if(engine==="chromium"&&width===768){
    const pdf=await page.pdf({format:"A4",printBackground:true,preferCSSPageSize:true,tagged:true});
    assert(pdf.length>4000&&pdf.subarray(0,5).toString()==="%PDF-");
    assert(pdf.subarray(-64).toString().includes("%%EOF"));
    writeFileSync(resolve(out,scenario+".pdf"),pdf);
    writeFileSync(resolve(out,scenario+".xlsx"),renderReportXlsx(report));
    writeFileSync(resolve(out,scenario+".html"),html);
   }
   await context.close();
  }
 }
}finally{await browser.close();}
writeFileSync(resolve(out,"report.json"),JSON.stringify({engine,evidence,releaseAdmission:false,syntheticOnly:true,pdfGenerated:engine==="chromium",limitations:"Browser-generated PDF candidate only; not an admitted report service or physical-device acceptance."},null,2));
console.log("PLUS_REPORT_VISUAL_PASS "+JSON.stringify({engine,checks:evidence.length,pdf:engine==="chromium"}));
