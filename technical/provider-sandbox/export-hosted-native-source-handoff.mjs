// Export only the public-source-derived, sealed deployment package. Never run
// in a job with account secrets or native training captures. No deploy action.
// Chunked textual handoff is for the authorized deployment connector, which
// requires individual source file strings, not a ZIP archive.
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1");
assert(!process.env.BFIT_SANDBOX_TEST_EMAIL&&!process.env.BFIT_SANDBOX_TEST_PASSWORD);
const dir=process.env.RUNNER_TEMP;
assert(!existsSync(join(dir,"bfit-native-qa-rows.json"))&&!existsSync(join(dir,"bfit-native-qa-source.json")));
const file=join(dir,"bfit-hosted-native-deployment-candidate.json");
const raw=readFileSync(file);assert(raw.length<=4000000);
const b=JSON.parse(raw);
assert(b.sourceSeal==="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564"&&b.entrypoint==="index.ts"&&b.verifyJwt===true&&b.deploy===false&&b.releaseAdmission===false);
assert(Array.isArray(b.files)&&b.files.length===25&&new Set(b.files.map(f=>f.name)).size===25);
for(const f of b.files){
 assert(/^(?:index\.ts|preflight\.mjs|provider-auth-http\.mjs|native\/[a-zA-Z0-9._/-]+)$/.test(f.name)&&f.name.split("/").every(x=>x!=="."&&x!==".."));
 assert(typeof f.content==="string"&&Buffer.byteLength(f.content)===f.bytes&&createHash("sha256").update(f.content).digest("hex")===f.sha256);
 // Source only: the build closure is fixed by the sealed guest manifest and
 // the three checked-in preflight files. Reject obvious private credentials.
 assert(!/sb_secret_[A-Za-z0-9_-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(f.content));
}
const encoded=raw.toString("base64"),chunk=2400,count=Math.ceil(encoded.length/chunk);
assert(count<=220);
const digest=createHash("sha256").update(raw).digest("hex");
console.log("BFIT_DEPLOY_SOURCE_BEGIN "+JSON.stringify({sha256:digest,bytes:raw.length,chunks:count,files:b.files.length,sourceSeal:b.sourceSeal,deploy:false}));
for(let i=0;i<count;i++)console.log("BFIT_DEPLOY_SOURCE_CHUNK "+i+" "+encoded.slice(i*chunk,(i+1)*chunk));
console.log("BFIT_DEPLOY_SOURCE_END "+digest);
