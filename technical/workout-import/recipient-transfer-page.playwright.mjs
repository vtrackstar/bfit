import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, webkit } from "playwright";

const root=resolve("artifacts/personal-import-package/candidate");
assert(statSync(root).isDirectory(),"sealed Personal candidate must be downloaded before recipient page qualification");
const moduleAt=path=>import(pathToFileURL(resolve(root,path)).href);
const [{createProgramContractCandidate},{createApprovedProgramRelease,createRecipientTransferPackage,encodeRecipientTransferPackage}]
  =await Promise.all([
    moduleAt("shared/workout-import/program-contract-candidate.mjs"),
    moduleAt("shared/workout-import/program-lifecycle-candidate.mjs")
  ]);

const draft={
  version:"bfit-import-draft-v1",requiresReview:true,requiresSessionBoundaryReview:false,
  unassignedRows:[],blankRows:[],sourceKind:"catalog",
  catalogSource:{catalogKey:"general-fitness-4wk",catalogRevision:2},sourceNotes:[],
  sessions:[{
    sourceContext:{phase:null,week:"1",day:"Monday",date:null},
    sourceSessionLabel:"Week 1 - Day 1",dayType:"training",
    sourceRows:[{sourceRow:2,sourceId:null,source:[{column:1,header:"Exercise",raw:"Back squat"}],dayType:"training"}],
    movements:[{sourceRow:2,exercise:"Back squat",metric:null,role:"main",kind:"strength",group:null,dayType:"training",
      prescription:{sets:3,reps:5,load:{value:100,unit:"lb"},loadBasis:"combined",sideBasis:"total",rest:{value:2,unit:"min"}}}]
  }]
};
const imported=createProgramContractCandidate(draft,{name:"Recipient UI Test Program"});
assert.equal(imported.status,"REVIEW_REQUIRED");
const release=createApprovedProgramRelease(imported,{
  approved:true,coachId:"coach_opaque_ref_001",approvedAt:"2026-12-17T20:00:00.000Z",
  reviewRevision:"review-7",nativeCompatibilityReviewed:true,heldItemsResolved:true
});
const packageResult=createRecipientTransferPackage(release,{
  releaseRef:"release_opaque_ref_001",assignmentRef:"assignment_opaque_ref_001",
  recipientRef:"recipient_opaque_ref_001",recipientContentReviewed:true,sourceContentPrivacyReviewed:true
});
const encoded=encodeRecipientTransferPackage(packageResult);
assert.equal(encoded.status,"TRANSFER_PACKAGE_ENCODED");

const server=createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  const path=resolve(root,"."+pathname);
  if(path!==root&&!path.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  try{
    const bytes=readFileSync(path);
    const extension=extname(path).toLowerCase();
    const type=extension===".mjs"||extension===".js"?"text/javascript; charset=utf-8":
      extension===".html"?"text/html; charset=utf-8":
      extension===".json"?"application/json; charset=utf-8":
      extension===".css"?"text/css; charset=utf-8":"application/octet-stream";
    res.writeHead(200,{"content-type":type,"cache-control":"no-store"});res.end(bytes);
  }catch{res.writeHead(404);res.end("not found");}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const address=server.address(),url="http://127.0.0.1:"+address.port+"/app/transfer.html";
const browserName=process.env.BFIT_IMPORT_BROWSER==="webkit"?"webkit":"chromium";
const browser=await (browserName==="webkit"?webkit:chromium).launch({headless:true});
try{
  const page=await browser.newPage();
  const errors=[],consoleErrors=[];
  page.on("pageerror",error=>errors.push(String(error)));
  page.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text());});
  await page.goto(url);
  await page.waitForFunction(()=>document.documentElement.dataset.transferReady==="true",{timeout:10000}).catch(()=>{});
  assert.equal(await page.locator("#transfer-file").count(),1,"recipient transfer page did not render");
  assert.equal(await page.locator("#transfer-file").isVisible(),true);
  assert.equal(await page.locator("#review-transfer").isDisabled(),true);
  await page.locator("#transfer-file").setInputFiles({
    name:"coach-program.bfitprogram",mimeType:"application/vnd.bfit.program+json",
    buffer:Buffer.from(encoded.text,"utf8")
  });
  await page.waitForFunction(()=>!document.querySelector("#review-transfer")?.disabled,{timeout:5000})
    .catch(()=>{throw new Error("File selection did not enable Review. Page errors: "+errors.join(" | ")+"; console errors: "+consoleErrors.join(" | "));});
  await page.locator("#review-transfer").click();
  await page.locator("#review-panel").waitFor({state:"visible"});
  await page.getByText("Recipient UI Test Program",{exact:true}).waitFor();
  assert.equal(await page.locator("#prepare-transfer").isDisabled(),true);
  await page.locator("#movement-review select").selectOption("repetitions");
  await page.locator("#recipient-acceptance").check();
  assert.equal(await page.locator("#prepare-transfer").isDisabled(),false);
  await page.locator("#prepare-transfer").click();
  await page.locator("#save-panel").waitFor({state:"visible"});
  assert.match(await page.locator("#status").textContent(),/Press Save to add this workout to My workouts/);
  assert.equal(await page.locator("#save-transfer").isVisible(),true);
  assert.equal(await page.locator("#save-transfer").isEnabled(),true);
  assert.deepEqual(errors,[], "browser page errors: "+errors.join(" | "));
  assert.deepEqual(consoleErrors,[], "browser console errors: "+consoleErrors.join(" | "));
  console.log(browserName+" recipient transfer page review, recipient consent, explicit metric mapping and explicit-save boundary passed.");
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
