// Review candidate preview assets without writing packages, cache or service worker.
import assert from "node:assert/strict";
import {readFileSync,lstatSync} from "node:fs";
import {resolve,relative,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
const root=fileURLToPath(new URL("../../",import.meta.url));
const manifest=JSON.parse(readFileSync(new URL("./offline-preview-assets.json",import.meta.url),"utf8"));
assert.equal(manifest.status,"diagnostic-only");assert.equal(manifest.releaseAdmission,false);
const allowed=new Set(manifest.assets),used=new Set(),pending=[...manifest.entries],inventory=[];
assert.equal(allowed.size,manifest.assets.length);
function dep(from,s){
 assert.ok(s.startsWith("./")||s.startsWith("../"),"Nonlocal runtime dependency "+s);
 const p=relative(root,resolve(root,dirname(from),s)).split("\\").join("/");
 assert.ok(allowed.has(p),"Missing allowlist dependency "+p);
 if(!used.has(p))pending.push(p);
}
while(pending.length){
 const p=pending.pop();if(used.has(p))continue;
 assert.ok(allowed.has(p));assert.ok(!/(?:\.test\.|\.draft\.|backup-review|local-adapter|storage-contract|private|secret|\.xlsx)/i.test(p));
 const f=resolve(root,p),st=lstatSync(f);assert.ok(st.isFile()&&!st.isSymbolicLink());
 const b=readFileSync(f),s=b.toString("utf8");used.add(p);
 inventory.push({path:p,bytes:b.length,gzipBytes:gzipSync(b).length,sha256:createHash("sha256").update(b).digest("hex")});
 if(p.endsWith(".html")){
  for(const m of s.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi))dep(p,m[1]);
  for(const m of s.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi))dep(p,m[1]);
 }else if(p.endsWith(".mjs")){
  for(const m of s.matchAll(/(?:from\s*|import\(\s*|fetch\(\s*)["']([^"']+)["']/g))dep(p,m[1]);
  assert.ok(!/serviceWorker\.register|localStorage\.|indexedDB\.open|caches\.open|XMLHttpRequest|sendBeacon/.test(s),"Unexpected storage/network API "+p);
 }
}
assert.deepEqual([...used].sort(),[...allowed].sort());
assert.ok(!inventory.some(e=>e.bytes>2000000));
const stats={files:inventory.length,rawBytes:inventory.reduce((n,e)=>n+e.bytes,0),gzipBytesEstimate:inventory.reduce((n,e)=>n+e.gzipBytes,0)};
console.log("NUTRITION PREVIEW INVENTORY "+JSON.stringify(stats));
console.log(JSON.stringify(inventory.sort((a,b)=>a.path.localeCompare(b.path))));
console.log("Static closure checked; not an offline-install or production release test.");
