// Private staged release candidate. Never copy into main, Pages, or a public upload.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,cpSync,readdirSync,lstatSync,mkdirSync} from "node:fs";
import {join,relative,sep} from "node:path";
import {createHash} from "node:crypto";
import {renderWebsiteEntry} from "./website-entry-bridge.mjs";
import {productionBoundary as boundary} from "../app-integration/local-production-isolation.mjs";
const source="production-controller-rehearsal",root="production-release-candidate";
assert(!existsSync(root),"Refuse to replace an existing candidate");
const inventory=JSON.parse(readFileSync(join(source,"app/package-inventory.json"),"utf8"));
assert.equal(inventory.releaseAdmission,false);
const sha=b=>createHash("sha256").update(b).digest("hex");
for(const e of inventory.entries){
 const b=readFileSync(join(source,e.path));assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,e.path);
}
cpSync(source,root,{recursive:true,errorOnExist:true});
const put=(p,s)=>writeFileSync(join(root,p),s);
const change=(p,a,b)=>{const s=readFileSync(join(root,p),"utf8");assert.equal(s.split(a).length,2,p+" "+a);put(p,s.replace(a,b));};
const writer=readFileSync("production-writer-preview/authority.mjs","utf8");
assert(writer.includes("const REHEARSAL=false;")&&writer.includes("const PUBLIC_WRITE_ADMITTED=false;")&&writer.includes('const DB="'+boundary.authorityDB+'"'));
put("runtime/common-transaction.fixture.mjs",writer+'\nexport {initializeAuthority as initializeFixture,mutateAuthority as mutateFixture,inspectAuthority as inspectFixture,exportAuthority as exportFixture,stageQuarantinedAuthority as stageQuarantinedFixture};\n');
for(const path of ["runtime/native-snapshot-workout-runtime.mjs","runtime/common-5k-lifecycle.fixture.mjs","runtime/pistol-action-recovery.fixture.mjs","runtime/local-record-backup.fixture.mjs","app/native-recovery-review.mjs"]){
 change(path,'"/bfit/app-rehearsal/"',JSON.stringify(boundary.basePath));
}
// Even preparing an unconfirmed action is a write. Block the separate draft
// store before it can open, and do not acquire timer ownership in this build.
change("runtime/pistol-action-recovery.fixture.mjs",'bfit-local-public-rehearsal-unconfirmed-v1',boundary.draftDB);
change("runtime/pistol-action-recovery.fixture.mjs",'async function run(idb,key,fn){','async function run(idb,key,fn){\n throw Error("Production cutover not admitted");');
change("runtime/5k-page-lock.fixture.mjs",'bfit-local-public-rehearsal-5k-owner-v1',boundary.timerLock);
change("runtime/5k-page-lock.fixture.mjs",'export async function acquireTimerPageLock(locks){','export async function acquireTimerPageLock(locks){\n return null; // Production cutover not admitted.');
// Root entry fixes the nested shell path, without redirecting to a writer.
put("index.html",readFileSync("production-authority-preview/index.html","utf8"));
put("maintenance.mjs",readFileSync("production-authority-preview/maintenance.mjs","utf8"));
put("authority.mjs",readFileSync("production-authority-preview/authority.mjs","utf8"));
// Exact main sources are not replaced; preserve education and original URLs
// until the owner admits one coordinated transition.
const guides=["first-push-up","first-pull-up","first-pistol-squat","first-5k"];
const sourceManifest=JSON.parse(readFileSync(join(root,"app/source-manifest.json"),"utf8"));
const routes=guides.map(guide=>{
 const path="milestones/"+guide+"/index.html";
 assert(sourceManifest.files[path]);
 return {legacyPath:"/bfit/"+path,sourceBlob:sourceManifest.files[path],canonicalPath:boundary.basePath+path,action:"retain-live-until-admitted"};
});
const entryPaths=guides.map(guide=>{
 const path="handoff-preview/milestones/"+guide+"/index.html";
 mkdirSync(join(root,"handoff-preview/milestones",guide),{recursive:true});
 put(path,renderWebsiteEntry(guide,{productionCandidate:true}));
 return path;
});
const handoff={version:1,entryPreviews:entryPaths,origin:boundary.origin,basePath:boundary.basePath,rootEntry:boundary.basePath+"index.html",shell:boundary.basePath+"app/index.html",routes,legacySafetyWriters:"not-retired",productionWrites:false,deploy:false};
put("app/route-handoff.json",JSON.stringify(handoff,null,2));
const paths=[...inventory.entries.map(e=>e.path),"index.html","maintenance.mjs","authority.mjs","app/route-handoff.json",...entryPaths];
assert.equal(new Set(paths).size,paths.length);
const entries=paths.map(path=>{const b=readFileSync(join(root,path));return {path,bytes:b.length,sha256:sha(b)};});
const stats={files:entries.length,bytes:entries.reduce((s,e)=>s+e.bytes,0)};
put("app/package-inventory.json",JSON.stringify({scope:"private production-path candidate; writes disabled; never deploy",releaseAdmission:false,stats,entries},null,2));
const actual=[];function scan(d){for(const n of readdirSync(d)){const p=join(d,n),s=lstatSync(p);assert(!s.isSymbolicLink());if(s.isDirectory())scan(p);else actual.push(relative(root,p).split(sep).join("/"));}}
scan(root);assert.deepEqual(actual.sort(),[...paths,"app/package-inventory.json"].sort());
console.log(JSON.stringify({scope:"private exact production path candidate",stats,inventorySha256:sha(readFileSync(join(root,"app/package-inventory.json"))),routes:routes.length,releaseAdmission:false,deploy:false}));
