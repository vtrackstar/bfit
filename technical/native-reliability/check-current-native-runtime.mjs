// Current local release runtime qualification. Reuse the historical browser
// harness, keeping its original sealed source and default behavior unchanged.
// No provider calls, database writes, uploads, or account activation.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync,cpSync} from "node:fs";
import {spawnSync} from "node:child_process";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP);
assert(process.env.BFIT_CUSTOMER_SUBSET_SQL!=="1");
const src="technical/native-reliability/check-connected-release2-native-browser.mjs",temp="technical/native-reliability/.current-native-runtime.mjs";
const old="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564",current="c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619";
let s=readFileSync(src,"utf8");
assert.equal(s.split(old).length,2);
s=s.replace(old,current);
const anchor='   console.log("BFIT_CUSTOMER_SINGLE_PROGRAM_SOURCE_PASS; browser=chromium; actual_native=true; one_row_fixture=true; denials=7; releaseAdmission=false");';
assert.equal(s.split(anchor).length,2);
// Prove the existing workout-only reviewer fails closed for an actual mixed
// guest snapshot, without stripping nutrition or modifying the native records.
// This is a known boundary, not a claim that mixed synchronization is supported.
s=s.replace(anchor,`   await go(p,"nutrition/full-session-preview.html");
   const diary=p.frameLocator("#diary-frame");
   await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
   await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
   await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
   await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
   const mixed=await getSnapshot(p);
   assert(mixed.rows.some(([k,v])=>k.startsWith("bfit-nutrition-v1:")&&v.includes("Bananas, raw")));
   assert([...addedRows].every(([k,v])=>new Map(mixed.rows).get(k)===v));
   const mixedProof=await reviewCustomerNativeSource({subject,snapshot:mixed,reviewNative:createRequestSnapshotReview(await p.evaluate(()=>Date.now())).reviewNative});
   assert.equal(mixedProof.status,"review-required");
   assert.equal(mixedProof.uploadAuthorized,false);assert.equal(mixedProof.restoreAuthorized,false);
   assert.deepEqual(await getSnapshot(p),mixed);
   console.log("BFIT_CURRENT_MIXED_SOURCE_HOLD_PASS; actual food record retained; workout-only review rejects mixed snapshot; no upload");
`+anchor);
cpSync("combined-guest-release2-source","account-release2-source",{recursive:true,force:false,errorOnExist:true});
writeFileSync(temp,s,{flag:"wx"});
try{
 const run=spawnSync(process.execPath,[temp],{stdio:"inherit",env:{...process.env,BFIT_CUSTOMER_SUBSET_SOURCE:"1"}});
 assert.equal(run.status,0,"Current native runtime qualification");
}finally{unlinkSync(temp);}
