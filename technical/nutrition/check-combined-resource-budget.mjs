// Measure exact sealed package overhead; no cache, network or production deployment.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
const baseline=process.argv[2]||"upstream-app/consolidated-app-audit";
const combined=process.argv[3]||"consolidated-nutrition-rehearsal";
function inventory(root){
 const i=JSON.parse(readFileSync(join(root,"app/package-inventory.json"),"utf8"));
 assert.equal(i.releaseAdmission,false);
 for(const e of i.entries){const b=readFileSync(join(root,e.path));assert.equal(b.length,e.bytes);assert.equal(createHash("sha256").update(b).digest("hex"),e.sha256);}
 return i;
}
const a=inventory(baseline),b=inventory(combined),old=new Map(a.entries.map(e=>[e.path,e])),next=new Map(b.entries.map(e=>[e.path,e]));
assert.equal(next.size,b.entries.length);
const added=b.entries.filter(e=>!old.has(e.path)),changed=b.entries.filter(e=>old.has(e.path)&&old.get(e.path).sha256!==e.sha256);
assert.deepEqual(a.entries.filter(e=>!next.has(e.path)),[]);
const accountPaths=["account/connected-account-client.mjs","account/connected-account-ui.mjs","app/account.html"];
const account=added.filter(e=>accountPaths.includes(e.path));
assert.deepEqual(account.map(e=>e.path).sort(),process.env.BFIT_PACKAGE_ACCOUNT_UI==="1"?accountPaths:[]);
assert(added.every(e=>e.path.startsWith("nutrition/")||e.path==="assets/bfit-design.css"||accountPaths.includes(e.path)));
const accountBytes=account.reduce((n,e)=>n+e.bytes,0),accountGzip=account.reduce((n,e)=>n+e.gzipBytes,0);
assert(accountBytes<=12000&&accountGzip<=5000,"Account UI exceeds separate budget");
assert.deepEqual(changed.map(e=>e.path).sort(),["app/shell.mjs","runtime/common-transaction.fixture.mjs"]);
const rawDelta=b.stats.bytes-a.stats.bytes,gzipDelta=b.stats.gzipBytesEstimate-a.stats.gzipBytesEstimate;
// Provisional budget for the current 125-food test cohort, not a future catalog cap.
assert(rawDelta-accountBytes<=256000,"Nutrition overhead exceeds review budget");
assert(gzipDelta-accountGzip<=80000,"Estimated compressed overhead exceeds review budget");
const catalog=JSON.parse(readFileSync(join(combined,"nutrition/reference-candidates.json"),"utf8"));
assert.equal(catalog.foods.length,125);assert.equal(catalog.releaseAdmission,false);
const report={baseline:a.stats,combined:b.stats,rawDelta,gzipDelta,accountBytes,accountGzip,addedFiles:added.length,changedFiles:changed.map(e=>e.path),largestAdded:added.sort((x,y)=>y.bytes-x.bytes).slice(0,5),scope:"build bytes only; not device storage, energy, or offline readiness",releaseAdmission:false};
console.log("COMBINED NUTRITION RESOURCE BUDGET "+JSON.stringify(report));
