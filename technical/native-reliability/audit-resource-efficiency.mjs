// Pass 3 measurement only: no file mutations in candidate, no cache writes.
// Usage: node audit-resource-efficiency.mjs <sealed-root> [prior-report.json]
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,readdirSync,lstatSync} from "node:fs";
import {join,resolve,relative,sep} from "node:path";
import {createHash} from "node:crypto";
import {gzipSync,brotliCompressSync,constants} from "node:zlib";
const root=resolve(process.argv[2]||"consolidated-app-audit"),manifestPath="app/package-inventory.json";
const hash=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(join(root,manifestPath)),manifest=JSON.parse(raw);
assert.equal(manifest.releaseAdmission,false);
assert(Array.isArray(manifest.entries));
const declared=new Set(manifest.entries.map(e=>e.path));
assert.equal(declared.size,manifest.entries.length);
assert(!declared.has(manifestPath));
const actual=[];
function walk(dir){for(const n of readdirSync(dir).sort()){const full=join(dir,n),st=lstatSync(full);assert(!st.isSymbolicLink(),full);if(st.isDirectory())walk(full);else{assert(st.isFile(),full);actual.push(relative(root,full).split(sep).join("/"));}}}
assert(!lstatSync(root).isSymbolicLink());walk(root);
assert.deepEqual(actual.sort(),[...declared,manifestPath].sort());
const category=p=>p===manifestPath?"inventory":p.startsWith("offline/")?"offline-reading":p.startsWith("milestones/")?"milestones":p.startsWith("guides/")?"guides":p.startsWith("runtime/")?"transaction-runtime":p.startsWith("app/")?"app-shell":p.startsWith("shared/")?"shared":p.startsWith("exercise-library/")?"exercise-library":"other";
const files=[],groups=new Map(),review=[];
for(const e of [...manifest.entries,{path:manifestPath,bytes:raw.length,sha256:hash(raw)}]){
 const p=e.path;assert(typeof p==="string"&&p.split("/").every(x=>x&&x!=="."&&x!=="..")&&!p.includes("\\"),p);
 assert(!/(^|\/)(technical|private|secrets|credentials|node_modules|\.git)(\/|$)/i.test(p),p);
 const b=readFileSync(join(root,p));assert.equal(b.length,e.bytes,p);assert.equal(hash(b),e.sha256,p);
 const f={path:p,category:category(p),rawBytes:b.length,gzipBytes:gzipSync(b).length,brotliBytes:brotliCompressSync(b,{params:{[constants.BROTLI_PARAM_QUALITY]:5}}).length,sha256:e.sha256};
 files.push(f);if(!groups.has(f.sha256))groups.set(f.sha256,[]);groups.get(f.sha256).push(f);
 if(/\.(?:html|m?js)$/.test(p)){const s=b.toString("utf8"),counts={intervals:[...s.matchAll(/\bsetInterval\s*\(/g)].length,timeouts:[...s.matchAll(/\bsetTimeout\s*\(/g)].length,animationFrames:[...s.matchAll(/\brequestAnimationFrame\s*\(/g)].length,network:[...s.matchAll(/\bfetch\s*\(/g)].length,storageWrites:[...s.matchAll(/\.(?:put|add|setItem)\s*\(/g)].length,wakeLocks:[...s.matchAll(/\bwakeLock\b/g)].length};if(Object.values(counts).some(Boolean))review.push({path:p,counts});}
}
const sum=(xs,k)=>xs.reduce((n,x)=>n+x[k],0);
const totals={files:files.length,rawBytes:sum(files,"rawBytes"),gzipBytesEstimate:sum(files,"gzipBytes"),brotliBytesEstimate:sum(files,"brotliBytes")};
const byCategory=Object.fromEntries([...new Set(files.map(f=>f.category))].map(k=>{const a=files.filter(f=>f.category===k);return [k,{files:a.length,rawBytes:sum(a,"rawBytes"),gzipBytesEstimate:sum(a,"gzipBytes"),brotliBytesEstimate:sum(a,"brotliBytes")}];}));
const duplicates=[...groups.values()].filter(a=>a.length>1).map(a=>({sha256:a[0].sha256,paths:a.map(f=>f.path),potentialDuplicateRawBytes:a[0].rawBytes*(a.length-1),requiresVersionAndDependencyReview:true})).sort((a,b)=>b.potentialDuplicateRawBytes-a.potentialDuplicateRawBytes);
const uniqueRawBytes=sum([...groups.values()].map(a=>a[0]),"rawBytes");
const warnings=[];
if(totals.rawBytes>5000000)warnings.push("Provisional 5 MB raw planning target exceeded; review, do not delete required assets");
if(totals.gzipBytesEstimate>1500000)warnings.push("Provisional 1.5 MB gzip estimate target exceeded; review actual transfer");
let comparison=null;
if(process.argv[3]){const prior=JSON.parse(readFileSync(process.argv[3],"utf8"));assert(prior.scope==="sealed diagnostic package resource inventory");comparison={};for(const k of ["rawBytes","gzipBytesEstimate","brotliBytesEstimate","files"]){assert(Number.isFinite(prior.totals[k])&&prior.totals[k]>0,k);comparison[k]={prior:prior.totals[k],delta:totals[k]-prior.totals[k],percent:100*(totals[k]/prior.totals[k]-1)};if(k!=="files"&&comparison[k].percent>10)warnings.push("Review >10% increase: "+k);}}
const report={scope:"sealed diagnostic package resource inventory",inventorySha256:hash(raw),totals,byCategory,uniqueRawBytes,potentialDuplicateRawBytes:totals.rawBytes-uniqueRawBytes,duplicates,largest:files.slice().sort((a,b)=>b.rawBytes-a.rawBytes).slice(0,20),comparison,warnings,staticActivityReview:review,staticActivityLimit:"Token matches are review candidates, not actual calls or proof of dead code",measurements:{actualTransferBytes:null,installedStorageBytes:null,updatePeakBytes:null,deviceMemoryBytes:null,deviceEnergy:null},cacheWrites:false,offlineTrainingQualified:false,releaseAdmission:false};
const out=resolve("app-resource-efficiency-audit.json");assert(!out.startsWith(root+sep),"Report must be outside sealed artifact");writeFileSync(out,JSON.stringify(report,null,2));
console.log(JSON.stringify({scope:report.scope,inventorySha256:report.inventorySha256,totals,uniqueRawBytes,potentialDuplicateRawBytes:report.potentialDuplicateRawBytes,byCategory,warnings,releaseAdmission:false}));
