import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const baseline=JSON.parse(readFileSync(new URL("./pass4-resource-baseline.json",import.meta.url),"utf8"));
const audit=JSON.parse(readFileSync("app-resource-efficiency-audit.json","utf8"));
assert.equal(audit.scope,baseline.scope);
assert.equal(audit.releaseAdmission,false);
const comparison={};
for(const k of ["files","rawBytes","gzipBytesEstimate","brotliBytesEstimate"]){
 const now=audit.totals[k],previous=baseline.totals[k];assert(Number.isFinite(now)&&now>0&&previous>0);
 comparison[k]={previous,now,delta:now-previous,percent:100*(now/previous-1)};
 if(k==="files")assert.equal(now,previous,"No new runtime file dependencies in Pass 4");
 else assert(now<=previous*1.10,"Resource growth requires review: "+k);
}
assert.equal(audit.warnings.length,0,JSON.stringify(audit.warnings));
console.log("PASS4-RESOURCE "+JSON.stringify({comparison,scope:"sealed logical package size only; no device power or actual transfer claim",releaseAdmission:false}));
