import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";
import {comparisonPreviews} from "./plan-comparison-preview.mjs";
const engine={chromium,webkit}[process.env.BFIT_PREVIEW_BROWSER];
const browser=await engine.launch({headless:true});
try{
 const previews=comparisonPreviews();
 let reference;
 for(const [surface,html] of Object.entries(previews)){
  // No remote services, page scripts, checkout or navigation in placement tests.
  const page=await browser.newPage({javaScriptEnabled:false});
  await page.route("**/*",r=>r.abort());
  await page.setContent(html,{waitUntil:"domcontentloaded"});
  if(surface!=="app"){
   await page.locator("#personal-plans summary").focus();
   await page.keyboard.press("Enter");
  }
  const table=page.getByRole("table",{name:"Compare BFIT Personal plans"});
  await table.waitFor({timeout:4000});
  const rows=await table.locator('th[scope="row"]').allTextContents();
  assert.equal(rows.length,14);
  assert.equal(await table.locator("td").count(),28);
  assert.deepEqual(await table.locator("td .sr-only").allTextContents(),rows.flatMap((_,i)=>[i<9?"Included":"Not included","Included"]));
  reference??=await table.innerHTML();
  assert.equal(await table.innerHTML(),reference);
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:844});
   const rect=await table.boundingBox();
   assert(rect&&rect.width>0&&rect.x>=-1&&rect.x+rect.width<=width+1,surface+" "+width+" "+JSON.stringify(rect));
  }
  await page.close();
 }
 console.log("PASS identical Free/Plus pricing and 14 feature rows across private app, Hub and storefront layouts");
}finally{await browser.close()}
