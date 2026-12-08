// Shared build-time source lock. Not a runtime or release authority.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const raw=JSON.parse(readFileSync(new URL("./local-app-build-contract.json",import.meta.url),"utf8"));
export function validateBuildContract(c){
 assert.equal(c.schema,1);
 assert.equal(c.scope,"sealed local-first diagnostic build only");
 assert.deepEqual(Object.keys(c.sourcePins),["main-source","paid-source","5k-source","offline-source"]);
 for(const sha of Object.values(c.sourcePins))assert.match(sha,/^[a-f0-9]{40}$/);
 assert(Array.isArray(c.steps)&&c.steps.length>1);
 assert.deepEqual(c.steps[0],["assemble-local-app.mjs"]);
 assert.deepEqual(c.steps.at(-1),["check-local-package-seal.mjs","consolidated-app-audit"]);
 const seen=new Set();
 for(const [i,step] of c.steps.entries()){
  assert(Array.isArray(step)&&step.every(x=>typeof x==="string"));
  if(i>0&&i<c.steps.length-1){assert.equal(step.length,1);assert.match(step[0],/^build-[a-z0-9-]+\.mjs$/);}
  assert(!seen.has(step[0]),"Duplicate build step");seen.add(step[0]);
 }
 return c;
}
validateBuildContract(raw);
export const sourcePins=Object.freeze({...raw.sourcePins});
export const buildSteps=Object.freeze(raw.steps.map(s=>Object.freeze([...s])));
