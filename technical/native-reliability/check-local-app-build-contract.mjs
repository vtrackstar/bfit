import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sourcePins,buildSteps,validateBuildContract} from "./local-app-build-contract.mjs";
const fresh=()=>JSON.parse(readFileSync(new URL("./local-app-build-contract.json",import.meta.url),"utf8"));
let n=0;const check=(fn)=>{fn();n++;};
check(()=>assert.doesNotThrow(()=>validateBuildContract(fresh())));
check(()=>assert(Object.isFrozen(sourcePins)&&Object.isFrozen(buildSteps)&&buildSteps.every(Object.isFrozen)));
for(const edit of [c=>c.schema=2,c=>c.scope="production",c=>delete c.sourcePins["5k-source"],c=>c.sourcePins["main-source"]="main",c=>c.steps[0]=["other.mjs"],c=>c.steps.pop(),c=>c.steps.splice(2,0,c.steps[1]),c=>c.steps[2]=["../build-x.mjs"],c=>c.steps[2]=["build-x.mjs","--override"]]){
 check(()=>{const c=fresh();edit(c);assert.throws(()=>validateBuildContract(c));});
}
const previous=readFileSync(new URL("../../.github/workflows/ecosystem-batch1-baseline.yml",import.meta.url),"utf8");
const old=[...previous.matchAll(/^\s+node technical\/native-reliability\/((?:assemble-local-app|build-[\w-]+|check-local-package-seal)\.mjs)(?: (consolidated-app-audit))?$/gm)].map(m=>[m[1],...(m[2]?[m[2]]:[])]);
check(()=>assert.deepEqual(buildSteps,old,"Sequence parity with qualified baseline"));
const wf=readFileSync(new URL("../../.github/workflows/ecosystem-batch2-build.yml",import.meta.url),"utf8");
for(const [dir,sha] of Object.entries(sourcePins))check(()=>assert(wf.includes("ref: "+sha+"\n          path: "+dir),"Checkout source lock drift: "+dir));
console.log(JSON.stringify({checks:n,steps:buildSteps.length,sourcePins:Object.keys(sourcePins).length,releaseAdmission:false}));
