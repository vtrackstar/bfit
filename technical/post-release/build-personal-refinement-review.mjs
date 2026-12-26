// Deterministic PRIVATE review assembly; no provider credentials, writes,
// release admission, or executable deployment layout. Compare every changed
// existing asset to its independently reviewed repository baseline.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync,readdirSync,lstatSync} from "node:fs";
import {resolve,join,dirname,sep} from "node:path";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
const pin=JSON.parse(read(new URL("./verified-reference-v22.json",import.meta.url)));
const baseline="0575bc1a5fd41a47f1137348207ad3e4d69d9db2";
const hash=b=>createHash("sha256").update(b).digest("hex");
const INV="app/package-inventory.json",WORKER="install-worker.js",INFO="install/download-info.json";
const safe=p=>typeof p==="string"&&p.length<=250&&p.split("/").every(part=>/^[A-Za-z0-9_.-]+$/.test(part)&&part!=="."&&part!=="..");
const [sourceArg,outArg]=process.argv.slice(2);
assert(sourceArg&&outArg,"Supply verified parent directory and new private review output directory.");
const source=resolve(sourceArg),out=resolve(outArg);
assert(source!==out&&!out.startsWith(source+sep)&&!source.startsWith(out+sep)&&!existsSync(out));
const raw=read(join(source,INV)),manifest=JSON.parse(raw);
assert.equal(hash(raw),pin.seal);
assert.equal(manifest.releaseAdmission,false);assert.equal(manifest.localBetaAdmission,true);
assert.equal(manifest.entries.length,pin.files);
const files=new Map();
for(const row of manifest.entries){
 assert(safe(row.path)&&row.path!==INV&&!files.has(row.path));
 const p=join(source,row.path);assert(lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink());
 const bytes=read(p);assert.equal(bytes.length,row.bytes);assert.equal(hash(bytes),row.sha256,row.path);
 files.set(row.path,bytes);
}
const walk=(root,relative="")=>readdirSync(join(root,relative),{withFileTypes:true}).flatMap(e=>{
 const p=relative?relative+"/"+e.name:e.name;assert(!e.isSymbolicLink()&&safe(p));return e.isDirectory()?walk(root,p):(assert(e.isFile()),[p]);
});
assert.deepEqual(new Set(walk(source)),new Set([...files.keys(),INV]));
assert.deepEqual(manifest.stats,{files:pin.files,bytes:[...files.values()].reduce((n,b)=>n+b.length,0)});
const worker=files.get(WORKER).toString(),line=worker.split("\n")[0];
assert(line.startsWith("const COHORT=")&&line.endsWith(";"));
const parent=JSON.parse(line.slice("const COHORT=".length,-1));
assert.equal(parent.id,pin.cohort);assert.equal(hash(JSON.stringify(parent.entries)),pin.cohort);
assert.equal(parent.entries.length,pin.offlineFiles);
const oldRows=new Map(manifest.entries.map(row=>[row.path,row])),oldOffline=new Map(parent.entries.map(row=>[row.path,row]));
assert.equal(oldOffline.size,pin.offlineFiles);
for(const [p,row] of oldOffline)assert.deepEqual(row,oldRows.get(p));
assert.equal(parent.entries.reduce((n,row)=>n+row.bytes,0),pin.offlineBytes);
assert.deepEqual(JSON.parse(files.get(INFO)),{files:pin.offlineFiles,bytes:pin.offlineBytes,releaseAdmission:false});
const prior=p=>execFileSync("git",["show",baseline+":"+p],{maxBuffer:8_000_000});
const replace=new Map([
 ...["import.html","import.mjs","programs.html","programs.mjs"].map(n=>["app/"+n,".github/bfit-private-app/"+n]),
 ["app/personal-progress-read-model.mjs","technical/progress/personal-progress-read-model.mjs"],
 ["shared/workout-import/manual-workout-candidate.mjs","technical/workout-import/manual-workout-candidate.mjs"]
]);
const additions=["manual-grouping-candidate.mjs","manual-set-customization-candidate.mjs","personal-interval-timer.mjs","running-session-planner.mjs","quick-timer-ui.mjs"].map(n=>"shared/workout-import/"+n);
for(const [p,src] of replace){
 assert(files.has(p)&&oldOffline.has(p),p+" must already be in production cohort");
 assert(files.get(p).equals(prior(src)),"Source baseline differs from production: "+p);
 const next=read(src);assert(!next.equals(files.get(p)),p+" expected reviewed change");
 files.set(p,next);
}
for(const p of additions){assert(!files.has(p));files.set(p,read(p.replace("shared/","technical/")));}
const library="exercise-library/index.html",marker='<main class="wrap" id="main" tabindex="-1">',link='<p><a class="bfit-nav-chip" href="../app/index.html#learn">Back to BFit App</a></p>';
function appLibrary(bytes){const html=bytes.toString();assert.equal(html.split(marker).length,2);return Buffer.from(html.replace(marker,marker+link));}
assert(files.get(library).equals(appLibrary(prior(library))),"Library baseline differs");
assert(files.get("exercise-library/app.js").equals(read("exercise-library/app.js")));
assert.deepEqual(JSON.parse(files.get("exercise-library/catalog.json")),JSON.parse(read("exercise-library/catalog.json")));
files.set(library,appLibrary(read(library)));
const updated=[...replace.keys(),library,...additions];
const row=p=>{const bytes=files.get(p);assert(Buffer.isBuffer(bytes));return {path:p,bytes:bytes.length,sha256:hash(bytes)};};
const sort=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
// Validate only explicitly changed/new files through the generic allowlist,
// plus required unchanged roots. Existing sealed restoration paths are
// carried byte-identically, never re-admitted or broadened.
const roots=["app/index.html","app/shell.mjs","app/empty-records.json","runtime/common-transaction.fixture.mjs"];
const subset=[...new Set([...roots,...updated])];
const partial=Buffer.from(JSON.stringify({releaseAdmission:false,entries:subset.map(row)}));
const checked=buildMobileCohort({inventory:partial,inventorySha256:hash(partial),review:{inventorySha256:hash(partial),releaseAdmission:false,paths:subset},readBytes:p=>files.get(p)});
const checkedBy=new Map(checked.entries.map(e=>[e.path,e]));
const cohortEntries=[...parent.entries.map(e=>updated.includes(e.path)?checkedBy.get(e.path):e),...additions.map(p=>checkedBy.get(p))].sort(sort);
assert.equal(new Set(cohortEntries.map(e=>e.path)).size,pin.offlineFiles+additions.length);
for(const e of cohortEntries)assert.deepEqual(e,row(e.path));
const cohort={id:hash(JSON.stringify(cohortEntries)),entries:cohortEntries};
const offlineBytes=cohortEntries.reduce((n,e)=>n+e.bytes,0);assert(offlineBytes<=5_000_000);
files.set(WORKER,Buffer.from("const COHORT="+JSON.stringify(cohort)+";"+worker.slice(line.length)));
files.set(INFO,Buffer.from(JSON.stringify({files:cohortEntries.length,bytes:offlineBytes,releaseAdmission:false})));
const entries=[...files.keys()].map(row).sort(sort);
assert.equal(entries.length,pin.files+additions.length);
const changed=entries.filter(e=>e.sha256!==oldRows.get(e.path)?.sha256).map(e=>e.path);
assert.deepEqual(new Set(changed),new Set([...updated,WORKER,INFO]));
const next=Buffer.from(JSON.stringify({...manifest,stats:{files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)},entries,releaseAdmission:false},null,2));
const normal=join(out,"normal"),reference=join(out,"reference-v22");
function materialize(root,values,inventory){for(const [p,b] of [...values,[INV,inventory]]){const target=join(root,p);mkdirSync(dirname(target),{recursive:true});write(target,b,{flag:"wx"});}}
materialize(normal,files,next);
materialize(reference,new Map(manifest.entries.map(e=>[e.path,read(join(source,e.path))])),raw);
const report={kind:"private-personal-refinement-review",baseline,parentSeal:pin.seal,candidateSeal:hash(next),cohort:cohort.id,files:entries.length,offlineFiles:cohortEntries.length,offlineBytes,changed,referenceSeal:pin.seal,recoveryCompatibilityQualified:false,releaseAdmission:false,deploy:false};
write(join(out,"review.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log("BFIT_PERSONAL_COMBINED_REVIEW_ASSEMBLED "+JSON.stringify(report));
