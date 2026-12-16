// Verify and isolate the existing generated public-reading PAYLOAD, not a deployable app.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,lstatSync,readdirSync,realpathSync,existsSync} from "node:fs";
import {resolve,dirname,join,relative,sep} from "node:path";
import {createHash} from "node:crypto";
const sha=b=>createHash("sha256").update(b).digest("hex");
export const publicReadingPaths=Object.freeze([
 "app/reading-boundary.js","shared/guide-navigation.js","exercise-library/glossary.js",
 "shared/free-guide-book.css","shared/free-guide-book.js","exercise-library/app.js","exercise-library/catalog-feed.js","exercise-library/feed-config.js","guides/guide-pages.js","guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx",
 "guides/mobility/example-week.html","guides/run-strong/example-week.html","guides/understanding-macros/index.html","exercise-library/index.html","guides/foundation/example-week.html","guides/athleticism/example-week.html","guides/conditioning/example-week.html","guides/gamer-fit/walkthrough.html","guides/50-plus/example-week.html"
].sort());
const packs=["mobility","run-strong","macros","library","foundation","athleticism","conditioning","gamer-fit","keep-moving"].sort();
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join("|")===[...k].sort().join("|");
function safeFile(root,p){
 assert(publicReadingPaths.includes(p),"unapproved path");
 let current=root;
 for(const part of p.split("/")){current=join(current,part);assert(!lstatSync(current).isSymbolicLink(),"symlink refused");}
 assert(lstatSync(current).isFile()&&realpathSync(current)===resolve(root,p),"nonregular reading file");
 return readFileSync(current);
}
export function verifyReadingPayload(root,manifest){
 assert(!lstatSync(root).isSymbolicLink()&&realpathSync(root)===resolve(root),"noncanonical root");
 assert(exact(manifest,["id","seq","files","packs","queryPages"])&&manifest.id==="app-reading-1"&&manifest.seq===1,"unexpected cohort");
 assert.deepEqual(Object.keys(manifest.files).sort(),publicReadingPaths);
 assert.deepEqual(Object.keys(manifest.packs).sort(),packs);
 const referenced=new Set();
 for(const paths of Object.values(manifest.packs)){assert(Array.isArray(paths)&&paths.length>0&&new Set(paths).size===paths.length);for(const p of paths){assert(publicReadingPaths.includes(p),"pack path outside payload");referenced.add(p);}}
 assert.deepEqual([...referenced].sort(),publicReadingPaths);
 const actual=[];
 function scan(dir){for(const item of readdirSync(dir,{withFileTypes:true})){const p=join(dir,item.name);assert(!item.isSymbolicLink(),"symlink refused");if(item.isDirectory())scan(p);else{assert(item.isFile(),"nonregular file");actual.push(relative(root,p).split(sep).join("/"));}}}
 scan(root);assert.deepEqual(actual.sort(),publicReadingPaths,"unexpected or missing payload file");
 let total=0;const items=[];
 for(const p of publicReadingPaths){
  const expected=manifest.files[p],b=safeFile(root,p);
  assert(exact(expected,["bytes","sha256"])&&expected.bytes===b.length&&expected.sha256===sha(b),"byte mismatch "+p);
  total+=b.length;
  // Specific pinned public macro workbook is the sole binary exception; never generic .xlsx admission.
  if(!p.endsWith(".xlsx"))assert(!/(?:\/technical\/native-reliability\/|\/technical\/app-integration\/|bfit-fixture-(?:personalized|video|coaching)|fixture-video-client|fixture-coaching-client|BEGIN (?:RSA |EC )?PRIVATE KEY)/.test(b.toString("utf8")),"diagnostic or private marker "+p);
  items.push({path:p,bytes:b.length,sha256:sha(b)});
 }
 assert(total<=15000000);
 return {items,total,identity:sha(JSON.stringify(items)),scope:"generated reading payload only; not deployable",releaseAdmission:false};
}
export function isolateReadingPayload(root,manifest,target){
 const report=verifyReadingPayload(root,manifest);
 assert(!existsSync(target)&&!resolve(target).startsWith(resolve(root)+sep),"fresh separate target required");
 mkdirSync(target);
 for(const p of publicReadingPaths){const out=join(target,p);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,safeFile(root,p),{flag:"wx"});}
 assert.deepEqual(verifyReadingPayload(target,manifest),report);
 return report;
}
