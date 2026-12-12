// Diagnostic packaging only. No production manifest admission, no unreviewed pruning.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,readdirSync,mkdirSync,lstatSync} from "node:fs";
import {join,relative,dirname,posix} from "node:path";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
const prefix="/technical/native-reliability/";
const runtimeNames=["common-transaction.fixture.mjs","native-snapshot-workout-runtime.mjs","pistol-action-recovery.fixture.mjs","coalesced-draft-queue.fixture.mjs","common-5k-lifecycle.fixture.mjs","5k-page-lock.fixture.mjs","common-pistol-adapter.fixture.mjs","local-record-backup.fixture.mjs"];
const modules=new Set(runtimeNames);
const entryNames=["app/shell.mjs","milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/guide-preview.js","milestones/first-5k/workout.js"];
const digest=b=>createHash("sha256").update(b).digest("hex");
function walk(root,dir=root){
 const out=[];
 for(const name of readdirSync(dir).sort()){
  const p=join(dir,name),st=lstatSync(p);
  assert(!st.isSymbolicLink(),"Symbolic link not admitted: "+p);
  if(st.isDirectory())out.push(...walk(root,p));else{assert(st.isFile(),"Non-file: "+p);out.push(relative(root,p).split("\\").join("/"));}
 }return out;
}
export function packageLocalRuntime(out,source){
 mkdirSync(join(out,"runtime"),{recursive:false});
 const used=new Set();
 for(const path of entryNames){
  let contents=readFileSync(join(out,path),"utf8");
  contents=contents.replace(/\/technical\/native-reliability\/([a-z0-9.-]+\.mjs)/g,(_,name)=>{
   assert(modules.has(name),"Unknown diagnostic runtime dependency "+name);used.add(name);
   return posix.relative(posix.dirname(path),"runtime/"+name);
  });
  assert(!contents.includes(prefix),"Unresolved repository dependency "+path);
  writeFileSync(join(out,path),contents);
 }
 for(const name of runtimeNames){
  const raw=readFileSync(join(source,name),"utf8");
  assert(!raw.includes(prefix),"Unexpected absolute dependency "+name);
  for(const m of raw.matchAll(/(?:from\s*|import\(\s*)["']([^"']+)["']/g)){
   if(name==="local-record-backup.fixture.mjs"&&m[1]==="../app/native-recovery-review.mjs")continue; // exact generated lazy native review
   assert(m[1].startsWith("./")&&modules.has(m[1].slice(2)),"Non-allowlisted transitive dependency "+name+" "+m[1]);used.add(m[1].slice(2));
  }
  writeFileSync(join(out,"runtime",name),raw);
 }
 assert.deepEqual([...used].sort(),[...modules].sort(),"Review unused or missing runtime modules");
}
export function inventoryLocalPackage(out){
 const paths=walk(out),entries=[],byDigest=new Map();
 for(const path of paths){
  assert(!/(^|\/)(technical|private|secrets|credentials|node_modules|\.git)(\/|$)/i.test(path),"Forbidden directory "+path);
  assert(!/\.(pem|key|env|sqlite|zip)$/i.test(path),"Forbidden file "+path);
  assert(!/^app\/(personalized|video-review|coaching)\.(mjs|html)$/.test(path),"Deferred entry "+path);
  const b=readFileSync(join(out,path)),sha256=digest(b);
  const gzipBytes=gzipSync(b,{level:6}).length;
  entries.push({path,bytes:b.length,gzipBytes,sha256});
  const group=byDigest.get(sha256)||[];group.push(path);byDigest.set(sha256,group);
 }
 // Verify direct generated HTML script/style dependencies. Internal navigation and
 // dynamically loaded modules are covered separately by isolated browser checks.
 const inventoryPaths=new Set(paths);
 for(const path of paths.filter(p=>p.endsWith(".html"))){
  const html=readFileSync(join(out,path),"utf8");
  for(const match of html.matchAll(/<(script|link)\b[^>]*>/gi)){
   const tag=match[0],script=match[1].toLowerCase()==="script";
   if(!script&&!/\brel\s*=\s*["']stylesheet["']/i.test(tag))continue;
   const m=tag.match(script?/\bsrc\s*=\s*["']([^"']+)["']/i:/\bhref\s*=\s*["']([^"']+)["']/i);
   if(!m||m[1].startsWith("data:"))continue;
   const target=new URL(m[1],"http://127.0.0.1:8765/app-assembled/"+path);
   assert(target.origin==="http://127.0.0.1:8765"&&target.pathname.startsWith("/app-assembled/"),"Non-local runtime dependency "+path+" "+m[1]);
   assert(inventoryPaths.has(target.pathname.slice("/app-assembled/".length)),"Missing script/style "+path+" "+m[1]);
  }
 }
 const duplicateGroups=[...byDigest.values()].filter(g=>g.length>1);
 const byPath=new Map(entries.map(e=>[e.path,e]));
 const stats={files:entries.length,bytes:entries.reduce((a,e)=>a+e.bytes,0),gzipBytesEstimate:entries.reduce((a,e)=>a+e.gzipBytes,0),identicalDuplicateBytes:duplicateGroups.reduce((a,g)=>a+(g.length-1)*byPath.get(g[0]).bytes,0),runtimeFiles:entries.filter(e=>e.path.startsWith("runtime/")).length};
 // Inventory itself is excluded from the inventory to avoid recursive hashes.
 const result={scope:"loopback diagnostic inventory; not an approved public allowlist",releaseAdmission:false,stats,entries,duplicateGroups};
 writeFileSync(join(out,"app","package-inventory.json"),JSON.stringify(result,null,2));
 console.log("LOCAL-PACKAGE "+JSON.stringify(stats));
 console.log("LOCAL-PACKAGE-LARGEST "+JSON.stringify([...entries].sort((a,b)=>b.bytes-a.bytes).slice(0,12)));
 console.log("LOCAL-PACKAGE-DUPLICATES "+JSON.stringify(duplicateGroups.map(paths=>({paths,bytesPerFile:byPath.get(paths[0]).bytes})).sort((a,b)=>b.bytesPerFile*(b.paths.length-1)-a.bytesPerFile*(a.paths.length-1)).slice(0,12)));
 return result;
}
