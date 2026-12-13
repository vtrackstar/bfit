// Reuse the nine native browser journeys against the immutable, reviewed
// isolated-origin host archive. No rebuild, provider connection or sync claim.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
assert.equal(process.env.CI,"true");
for(const k of ["BFIT_NATIVE_DURABLE_REHEARSAL","BFIT_COMBINED_DURABLE_HTTP","BFIT_COMBINED_OFFLINE_CONSENT","BFIT_CUSTOMER_SUBSET_SOURCE"])assert.notEqual(process.env[k],"1");
const source=resolve("technical/native-reliability/check-connected-release2-native-browser.mjs"),tmp=resolve("technical/native-reliability/.isolated-native-family-fixture.mjs");
const root=resolve(process.argv[2],"assets/bfit/app"),seal="6a6daccbe1b8abdba480cff9b7805c2984778f36c677f7c4d0e86f1b74e59a2e";
const origin="https://bfit-connected-qa.trainwithbfit.workers.dev";
const raw=readFileSync(source);
assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),"7c962d5ec226dc922fce34275b6ed19fb8988891");
function exact(s,a,b){assert.equal(s.split(a).length,2,"Pinned browser source changed");return s.replace(a,b);}
let t=raw.toString("utf8");
t=exact(t,'const root="account-release2-source",base=local?.base??"https://bfit-app.trainwithbfit.workers.dev/bfit/app/";','const root='+JSON.stringify(root)+',base='+JSON.stringify(origin+"/bfit/app/")+';');
t=exact(t,'assert.equal(digest(rawManifest),"b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564");','assert.equal(digest(rawManifest),'+JSON.stringify(seal)+');');
t=exact(t,'Object.entries(subsetOnly?{chromium}:{chromium,firefox,webkit})','Object.entries({chromium})');
const tail='if(subsetOnly)assert.deepEqual(passed,["chromium:first-push-up"]);\nelse try{for(const [name,kind] of Object.entries(durable||httpDurable?{chromium}:{chromium,firefox,webkit}))await aggregate(name,kind);}finally{if(local)await local.close();}';
t=exact(t,tail,'assert.equal(cases.length,9);assert.deepEqual(passed,cases.map(c=>"chromium:"+c.id));console.log("BFIT_EXACT_ISOLATED_NINE_FAMILY_BROWSER_PASS; all nine actual native journeys; sealed isolated origin; dashboard and native review parity; no provider, no write, no physical device or complete account journey claim");');
t=exact(t,'exact Release 2 native UI and account review boundary; no provider, upload or restore','exact isolated-origin native UI and account review boundary; no provider, upload or restore');
try{writeFileSync(tmp,t,{flag:"wx"});await import(pathToFileURL(tmp).href);}finally{try{unlinkSync(tmp);}catch(e){if(e.code!=="ENOENT")throw e;}}
