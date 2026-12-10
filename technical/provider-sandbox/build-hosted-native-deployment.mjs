// Prepare exact deployable file list, but do not deploy from CI.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,lstatSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1");
const dir=join(process.env.RUNNER_TEMP,"bfit-portable-native-review");
const seal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564";
const hash=b=>createHash("sha256").update(b).digest("hex");
const inventory=JSON.parse(readFileSync(join(dir,"review-inventory.json"),"utf8"));
assert.equal(inventory.seal,seal);assert.equal(inventory.releaseAdmission,false);
const files=[],seen=new Set();
function add(name,b){assert(!seen.has(name)&&name.split("/").every(s=>s&&s!=="."&&s!=="..")&&!name.includes("\\")&&!name.includes(":"));seen.add(name);assert(b.length<=8000000);files.push({name,content:b.toString("utf8"),sha256:hash(b),bytes:b.length});}
for(const e of inventory.entries){
 assert(typeof e.path==="string"&&e.path.split("/").every(s=>s&&s!=="."&&s!=="..")&&!e.path.includes("\\")&&!e.path.includes(":"));
 const path=join(dir,e.path),st=lstatSync(path);assert(st.isFile()&&!st.isSymbolicLink()&&st.size<=8000000);
 const b=readFileSync(path);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);add("native/"+e.path,b);
}
const source="technical/provider-sandbox/hosted-history-preflight";
for(const name of ["preflight.mjs","provider-auth-http.mjs"])add(name,readFileSync(join(source,name)));
add("index.ts",readFileSync(join(source,"index-native-candidate.ts")));
const total=files.reduce((n,e)=>n+e.bytes,0);assert(total<=4000000);
writeFileSync(join(process.env.RUNNER_TEMP,"bfit-hosted-native-deployment-candidate.json"),JSON.stringify({sourceSeal:seal,entrypoint:"index.ts",verifyJwt:true,files,deploy:false,releaseAdmission:false}),{flag:"wx",mode:0o600});
console.log(JSON.stringify({audit:"hosted-native-deployment-candidate",files:files.length,bytes:total,sourceSeal:seal,deploy:false}));
