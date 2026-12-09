// Copy-only overlay on the exact published guest beta. No deploy.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,cpSync} from "node:fs";
import {createHash} from "node:crypto";
import {join,resolve} from "node:path";
import {execFileSync} from "node:child_process";
const spec=JSON.parse(readFileSync(new URL("./app-language-copy.json",import.meta.url)));
const [source,out]=process.argv.slice(2);assert(source&&out&&resolve(source)!==resolve(out)&&!existsSync(out));
const manifest="app/package-inventory.json",hash=x=>createHash("sha256").update(x).digest("hex");
const original=readFileSync(join(source,manifest));assert.equal(hash(original),spec.parentSeal);
const inv=JSON.parse(original),seen=new Set();
for(const e of inv.entries){assert(!seen.has(e.path)&&!e.path.split("/").includes("..")&&!e.path.startsWith("/"));seen.add(e.path);const b=readFileSync(join(source,e.path));assert.equal(hash(b),e.sha256,e.path);assert.equal(b.length,e.bytes);}
cpSync(source,out,{recursive:true,errorOnExist:true});
const changes=[],unmatched=[];
for(const [path,edits] of Object.entries(spec.files)){
 assert(seen.has(path),path);const file=join(out,path),before=readFileSync(file,"utf8");let s=before,n=0;
 for(const [old,next] of edits){const count=s.split(old).length-1;if(!count){unmatched.push({path,old});continue;}assert(count<=3,path+" unexpected copy anchor multiplicity "+old);s=s.replaceAll(old,next);n+=count;}
 if(s!==before){writeFileSync(file,s);changes.push({path,edits:n,before:hash(before),after:hash(s)});}
 if(path.endsWith(".mjs"))execFileSync(process.execPath,["--check",file],{stdio:"inherit"});
}
assert(changes.length>0);
const entries=inv.entries.map(e=>{const b=readFileSync(join(out,e.path));const next={...e,bytes:b.length,sha256:hash(b)};if(!Object.hasOwn(spec.files,e.path))assert.deepEqual(next,e);return next;});
const stats={...inv.stats,files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
const updated=JSON.stringify({...inv,scope:"copy-only guest beta candidate; not deployment approval",releaseAdmission:false,stats,entries},null,2);
writeFileSync(join(out,manifest),updated);
console.log(JSON.stringify({scope:"copy-only candidate",parent:spec.parentSeal,seal:hash(updated),changes,unmatched,stats,deploy:false}));
if(unmatched.length)throw Error("Review unmatched copy anchors before approval");
