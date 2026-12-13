// Private static shell package, exact pinned dependency closure. Does not modify
// the existing guest cohort, account page or sealed hosted runtime.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from "node:fs";
import {resolve,dirname,posix} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const root=resolve(process.argv[2]);mkdirSync(root,{recursive:false});
const base="technical/provider-sandbox/";
const pins=JSON.parse(readFileSync("technical/backend/advanced-workout-runtime-manifest.json","utf8"));
assert.equal(pins.sourceCommit,"35793e5feb085106e4875ae6acee93d96a650d5e");assert.equal(pins.productionAdmission,false);
const files=new Map(),digest=b=>createHash("sha256").update(b).digest("hex");
const add=(p,b)=>{assert(!files.has(p)&&!p.includes("..")&&!p.startsWith("/"));files.set(p,b);};
for(const [name,src] of [["index.html","account-downloaded-workout.html"],["screen.css","account-downloaded-workout.css"],["screen.mjs","account-downloaded-workout.mjs"]])add(name,readFileSync(base+src));
const generated=resolve(root,"account-complex-offline-store.generated.mjs");
execFileSync(process.execPath,[base+"build-account-complex-offline-store.mjs",generated]);
const generatedBytes=readFileSync(generated);
const {unlinkSync}=await import("node:fs");unlinkSync(generated);
const gpath=base+"account-complex-offline-store.generated.mjs",binding=base+"account-complex-offline-binding-candidate.mjs";
function collect(path){
 if(files.has(path))return;
 const b=path===gpath?generatedBytes:readFileSync(path);
 if(path!==gpath&&path!==binding){
  assert(path.startsWith("technical/advanced-tracking/")&&Object.hasOwn(pins.files,path),path);
  assert.equal(createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"),pins.files[path],path);
 }
 add(path,b);
 for(const m of b.toString().matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g))collect(posix.normalize(posix.join(posix.dirname(path),m[1])));
}
collect(gpath);collect(base+"account-complex-offline-binding-candidate.mjs");collect("technical/advanced-tracking/complex-offline-ui.fixture.mjs");
const entries=[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:digest(b),type:path.endsWith(".mjs")?"text/javascript":path.endsWith(".css")?"text/css":"text/html"}));
assert(entries.length<40&&entries.reduce((n,e)=>n+e.bytes,0)<500000);
const manifest={format:1,scope:"private static downloaded workout shell; no release or provider admission",entries},id=digest(Buffer.from(JSON.stringify(manifest))).slice(0,24);
const worker='const ENTRIES='+JSON.stringify(entries)+';\nconst CACHE="bfit-account-downloaded-shell-'+id+'";\n'+readFileSync(base+"account-downloaded-workout-worker.js","utf8");
for(const [p,b] of files){const target=resolve(root,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,b,{flag:"wx"});}
writeFileSync(resolve(root,"worker.js"),worker,{flag:"wx"});writeFileSync(resolve(root,"review-manifest.json"),JSON.stringify({...manifest,id},null,2)+"\n",{flag:"wx"});
console.log("BFIT_PRIVATE_DOWNLOADED_SHELL_PACKAGE_PASS",JSON.stringify({id,files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),deploy:false}));
