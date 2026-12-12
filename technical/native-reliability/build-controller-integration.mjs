// Private controller integration. No deployment, no customer authority, no live writes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,cpSync} from "node:fs";
import {join} from "node:path";
const source="app-assembled",root="production-controller-rehearsal";
assert(!existsSync(root),"Refuse to replace prior candidate");
const inventory=JSON.parse(readFileSync(join(source,"app/package-inventory.json"),"utf8"));
assert.equal(inventory.releaseAdmission,false);
cpSync(source,root,{recursive:true,errorOnExist:true});
const base="/bfit/app-rehearsal/",origin="https://vtrackstar.github.io";
const admitted='(globalThis.isSecureContext===true&&location.origin==='+JSON.stringify(origin)+'&&location.pathname.startsWith('+JSON.stringify(base)+')&&!/[\\\\%]/.test(location.pathname))';
const change=(path,a,b)=>{
 const raw=readFileSync(join(root,path),"utf8");
 assert.equal(raw.split(a).length,2,path+" exact anchor "+a);
 writeFileSync(join(root,path),raw.replace(a,b));
};
const writer=readFileSync("production-writer-preview/authority-handoff-rehearsal.mjs","utf8");
assert(writer.includes("const REHEARSAL=true;")&&writer.includes("const PUBLIC_WRITE_ADMITTED=false;"));
assert(writer.includes('const DB="bfit-local-public-writer-rehearsal-v1"'));
assert(writer.includes("async function mutateUnwrapped")&&writer.includes("async function capture()"));
writeFileSync(join(root,"runtime/common-transaction.fixture.mjs"),writer+
 '\nexport {initializeAuthority as initializeFixture,mutateAuthority as mutateFixture,inspectAuthority as inspectFixture,exportAuthority as exportFixture,stageQuarantinedAuthority as stageQuarantinedFixture};\n');
change("runtime/native-snapshot-workout-runtime.mjs",'location.hostname!=="127.0.0.1"','!'+admitted);
change("runtime/common-5k-lifecycle.fixture.mjs",'location.hostname!=="127.0.0.1"','!'+admitted);
change("runtime/pistol-action-recovery.fixture.mjs",'globalThis.location?.hostname!=="127.0.0.1"||location.protocol!=="http:"','!'+admitted);
change("runtime/pistol-action-recovery.fixture.mjs",'bfit-fictional-action-recovery-v1','bfit-local-public-rehearsal-unconfirmed-v1');
change("runtime/5k-page-lock.fixture.mjs",'bfit-fictional-5k-page-owner-v1','bfit-local-public-rehearsal-5k-owner-v1');
change("runtime/local-record-backup.fixture.mjs",'location.origin!=="http://127.0.0.1:8765"','!'+admitted);
change("app/native-recovery-review.mjs",'location.origin!=="http://127.0.0.1:8765"','!'+admitted);
// Do not carry the original package's now-stale inventory into the rehearsal.
const paths=inventory.entries.map(e=>e.path);
const {createHash}=await import("node:crypto");
const entries=paths.map(path=>{const b=readFileSync(join(root,path));return {path,bytes:b.length,sha256:createHash("sha256").update(b).digest("hex")};});
writeFileSync(join(root,"app/package-inventory.json"),JSON.stringify({scope:"private HTTPS controller rehearsal; not deployable",releaseAdmission:false,entries},null,2));
console.log(JSON.stringify({scope:"private controller rehearsal",paths:entries.length,releaseAdmission:false,deploy:false}));
