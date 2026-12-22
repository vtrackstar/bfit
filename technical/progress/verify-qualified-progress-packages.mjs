// Independent post-browser, read-only seal verification. No credentials, user data,
// provider operations or release admission. Upload only code/static package bytes.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,readdirSync,lstatSync,writeFileSync} from "node:fs";
import {join,relative} from "node:path";
const sha=b=>createHash("sha256").update(b).digest("hex");
const parse=path=>JSON.parse(read(path));
const manifestPath="app/package-inventory.json";
const source=process.env.GITHUB_SHA;assert(/^[a-f0-9]{40}$/.test(source??""),"Exact CI revision required");
const run=process.env.GITHUB_RUN_ID;assert(/^\d+$/.test(run??""));
const results={};
for(const engine of ["chromium","webkit"]){
 const base="artifacts/unified-progress/browser/"+engine;
 const core=parse(base+"/report.json"),upgrade=parse(base+"/upgrade/report.json");
 assert.equal(core.engine,engine);assert.equal(upgrade.engine,engine);
 assert.deepEqual(core.offlineFailures,[]);assert.deepEqual(core.pageErrors,[]);
 assert.equal(upgrade.compatibleRecovery,true);assert.equal(upgrade.unchangedLegacyRecords,true);assert.equal(upgrade.confirmedReload,true);
 assert.equal(core.releaseAdmission,false);assert.equal(upgrade.releaseAdmission,false);
 results[engine]={coreChecks:core.checks.length,offlineFailures:0,pageErrors:0,upgrade:true,compatibleRecovery:true};
}
const filesIn=(root,dir=root)=>readdirSync(dir).flatMap(name=>{const p=join(dir,name),s=lstatSync(p);assert(!s.isSymbolicLink(),p);if(s.isDirectory())return filesIn(root,p);assert(s.isFile(),p);return [relative(root,p).split("\\").join("/")];});
const verify=(base,expected,expectedOffline)=>{
 const root=join(base,"candidate"),review=parse(join(base,"review.json")),raw=read(join(root,manifestPath)),inv=JSON.parse(raw);
 assert.equal(sha(raw),review.candidateSeal);assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);assert.equal(review.accountSync,false);assert.equal(inv.releaseAdmission,false);
 assert.equal(inv.entries.length,expected);assert.equal(review.stats.files,expected);assert.equal(new Set(inv.entries.map(e=>e.path)).size,expected);
 const listed=new Map(inv.entries.map(e=>[e.path,e]));
 assert.deepEqual(filesIn(root).sort(),[...listed.keys(),manifestPath].sort(),"No missing or extraneous packaged files");
 for(const e of inv.entries){assert(/^[A-Za-z0-9_./-]+$/.test(e.path)&&!e.path.startsWith("/")&&!e.path.split("/").includes(".."));const b=read(join(root,e.path));assert.equal(b.length,e.bytes,e.path);assert.equal(sha(b),e.sha256,e.path);}
 assert.equal(review.stats.bytes,inv.entries.reduce((n,e)=>n+e.bytes,0));
 const first=read(join(root,"install-worker.js"),"utf8").split("\n")[0];assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
 const cohort=JSON.parse(first.slice(13,-1));assert.equal(cohort.id,review.cohort.id);assert.equal(sha(JSON.stringify(cohort.entries)),cohort.id);assert.deepEqual(cohort.entries,review.cohort.entries);assert.equal(cohort.entries.length,expectedOffline);
 for(const e of cohort.entries){const listedEntry=listed.get(e.path);assert(listedEntry);assert.equal(e.sha256,listedEntry.sha256);assert.equal(e.bytes,listedEntry.bytes);}
 const bytes=cohort.entries.reduce((n,e)=>n+e.bytes,0);assert(bytes<=5_000_000);
 const download=parse(join(root,"install/download-info.json"));assert.equal(download.files,expectedOffline);assert.equal(download.bytes,bytes);assert.equal(download.releaseAdmission,false);
 for(const p of ["exercise-library/index.html","exercise-library/catalog.json","exercise-library/app.js","exercise-library/catalog-feed.js","exercise-library/feed-config.js","exercise-library/glossary.js","nutrition/diary-core.mjs","nutrition/nutrition-local-adapter.mjs","nutrition/diary-history.mjs","shared/workout-import/personal-records.mjs","runtime/guest-record-authority.mjs"])assert(cohort.entries.some(e=>e.path===p),p);
 return {root,review,listed,seal:sha(raw),cohort:cohort.id,assets:expected,offlineAssets:expectedOffline,offlineBytes:bytes};
};
const normal=verify("artifacts/unified-progress",231,176),recovery=verify("artifacts/progress-compatible-recovery",229,174);
assert.notEqual(normal.seal,recovery.seal);assert.notEqual(normal.cohort,recovery.cohort);
for(const [path,e] of normal.listed)if(path.startsWith("nutrition/")||path.startsWith("runtime/")||path.startsWith("shared/workout-import/")||path==="exercise-library/catalog.json")assert.equal(recovery.listed.get(path)?.sha256,e.sha256,"Recovery compatibility: "+path);
const describe=x=>({seal:x.seal,cohort:x.cohort,assets:x.assets,offlineAssets:x.offlineAssets,offlineBytes:x.offlineBytes});
const record={kind:"qualified-review-only",sourceRevision:source,workflowRun:run,sourcePins:{importerArtifact:17497679127,importerRun:50942757519,library:normal.review.librarySource,catalogBlob:normal.review.libraryCatalogBlob,nutrition:"9e0f5160f1c7d8ec52d11ca7a893c9e615f02e1e"},normal:describe(normal),recovery:describe(recovery),browsers:results,releaseAdmission:false,deploy:false,physicalDeviceAcceptance:false};
for(const base of ["artifacts/unified-progress","artifacts/progress-compatible-recovery"])writeFileSync(join(base,"qualification.json"),JSON.stringify(record,null,2)+"\n");
console.log("BFIT_QUALIFIED_REVIEW_PACKAGES "+JSON.stringify(record));
