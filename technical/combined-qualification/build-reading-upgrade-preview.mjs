// Private successor preview; no publication or runtime authority changes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from "node:fs";
import {dirname,join} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const root="combined-visual-preview",dir=root+"/candidate",out="combined-reading-upgrade-preview",dest=out+"/candidate",manifest="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
assert(!existsSync(out));const raw=readFileSync(join(dir,manifest)),review=JSON.parse(readFileSync(root+"/review.json"));
assert.equal(hash(raw),review.candidateSeal);assert.equal(review.releaseAdmission,false);
if(!review.readingUpgradeRequired){
 mkdirSync(out,{recursive:true});cpSync(dir,dest,{recursive:true});
 const candidateSeal=hash(readFileSync(join(dest,manifest)));
 const preserved={...review,scope:"visual preview with existing offline reading v1/v2 preserved",candidateSeal,readingUpgradePreview:false,readingUpgradeRequired:false,readingVersionPreserved:"app-reading-2",releaseAdmission:false,deploy:false};
 writeFileSync(out+"/review.json",JSON.stringify(preserved,null,2)+"\n",{flag:"wx"});
 console.log(JSON.stringify({audit:"existing-reading-v2-preserved",candidateSeal,readingUpgradeRequired:false,readingVersion:"app-reading-2",releaseAdmission:false}));
 process.exit(0);
}
const files=new Map(JSON.parse(raw).entries.map(e=>{const b=readFileSync(join(dir,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b];}));
const readingState=JSON.parse(files.get("offline/reading-cohort-manifest.json"));
const v1=readingState.manifest,v2=readingState.successor,v3=JSON.parse(readFileSync(root+"/reading-successor-draft-manifest.json")).nextSuccessor;
assert.equal(v1.id,"app-reading-1");assert.equal(v2.id,"app-reading-2");assert.equal(v3.id,"app-reading-3");
assert.equal(v3.seq,v2.seq+1);assert.deepEqual(v1.packs,v2.packs);assert.deepEqual(v2.packs,v3.packs);
assert.deepEqual(v1.queryPages,v2.queryPages);assert.deepEqual(v2.queryPages,v3.queryPages);
const list=JSON.stringify([v1,v2,v3]),oldList=JSON.stringify([v1,v2]);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Reading upgrade anchor: "+a.slice(0,100));return s.replace(a,()=>b);};
const original=new Map(files),edits=new Set();
const put=(p,b)=>{files.set(p,Buffer.isBuffer(b)?b:Buffer.from(b));edits.add(p);};
for(const [p,e] of Object.entries(v3.files)){
 const b=readFileSync(join(root,"reading-successor-draft",p));assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);
 assert(!files.has("offline/releases/"+v3.id+"/"+p));put("offline/releases/"+v3.id+"/"+p,b);
}
let ui=files.get("offline/pilot-ui.js").toString("utf8"),worker=files.get("offline/advanced-worker.js").toString("utf8");
ui=once(ui,"const pilotDownloadManifests="+oldList+";","const pilotDownloadManifests="+list+";");
ui=once(ui,"const manifestFor=id=>pilotDownloadManifests.find(m=>m.id===id)||pilotDownloadManifests[0];","const newest=pilotDownloadManifests.at(-1).id;const manifestFor=id=>pilotDownloadManifests.find(m=>m.id===id)||pilotDownloadManifests.at(-1);");
const update=/el\('update'\)\.disabled=[^;]+;/g;
assert.equal([...ui.matchAll(update)].length,1);
ui=ui.replace(update,"el('update').disabled=busy||!verified||!state.active||state.active===newest||!ready.length||damaged.length>0;");
ui=once(ui,"id:state.active||'app-reading-1',packs:selected()","id:state.active||newest,packs:selected()");
ui=once(ui,"op:'update',id:'native-2',packs:state.selected","op:'update',id:newest,packs:state.selected");
ui=once(ui,"id=state.active||'app-reading-1';","id=state.active||newest;");
put("offline/pilot-ui.js",ui);
worker=once(worker,"const manifests="+oldList+";","const manifests="+list+";");
const shell={"pilot.html":hash(files.get("offline/pilot.html")),"pilot-ui.js":hash(files.get("offline/pilot-ui.js"))},shellID=hash(JSON.stringify(shell));
assert.equal([...worker.matchAll(/const shellIdentity="[^"]+";/g)].length,1);
assert.equal([...worker.matchAll(/const shellFiles=\{[^\n]+\};/g)].length,1);
worker=worker.replace(/const shellIdentity="[^"]+";/,"const shellIdentity="+JSON.stringify(shellID)+";").replace(/const shellFiles=\{[^\n]+\};/,"const shellFiles="+JSON.stringify(shell)+";");
put("offline/advanced-worker.js",worker);
put("offline/reading-cohort-manifest.json",JSON.stringify({manifest:v1,successor:v2,nextSuccessor:v3,scope:"isolated reading upgrade preview",releaseAdmission:false},null,2));
for(const [p,b] of original)if(!edits.has(p)||p.startsWith("offline/releases/")||!p.startsWith("offline/"))assert.deepEqual(files.get(p),b,p);
for(const [p,b] of files){const target=join(dest,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,b,{flag:"wx"});if(p.endsWith(".js")&&edits.has(p))execFileSync(process.execPath,["--check",target],{stdio:"inherit"});}
const entries=[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)})),stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(join(dest,manifest),JSON.stringify({scope:"isolated educational upgrade preview",releaseAdmission:false,stats,entries},null,2),{flag:"wx"});
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",dest],{stdio:"inherit"});
writeFileSync(out+"/review.json",JSON.stringify({...review,parentSeal:review.candidateSeal,candidateSeal:hash(readFileSync(join(dest,manifest))),stats,readingUpgradePreview:true,releaseAdmission:false,deploy:false},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({audit:"reading-v3-visual-upgrade-preview",v1Files:Object.keys(v1.files).length,v2Files:Object.keys(v2.files).length,v3Files:Object.keys(v3.files).length,packs:Object.keys(v2.packs).length,oldReadingExact:true,trainingCohortExact:true,releaseAdmission:false}));
