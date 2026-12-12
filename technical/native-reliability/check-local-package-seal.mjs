import assert from "node:assert/strict";
import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {join,relative,resolve,sep} from "node:path";
import {createHash} from "node:crypto";
const root=resolve(process.argv[2]||"app-assembled"),manifestPath="app/package-inventory.json";
const hash=b=>createHash("sha256").update(b).digest("hex");
assert(lstatSync(root).isDirectory()&&!lstatSync(root).isSymbolicLink(),"Expected generated directory");
const raw=readFileSync(join(root,manifestPath));
const inventory=JSON.parse(raw);
assert.equal(inventory.releaseAdmission,false,"Diagnostic inventory only");
const paths=[];
function scan(dir){for(const n of readdirSync(dir).sort()){
 const full=join(dir,n),st=lstatSync(full);
 assert(!st.isSymbolicLink(),"Unexpected link "+full);
 if(st.isDirectory())scan(full);else{assert(st.isFile(),"Unexpected filesystem entry "+full);paths.push(relative(root,full).split(sep).join("/"));}
}}
scan(root);
const declared=inventory.entries.map(x=>x.path);
assert.equal(new Set(declared).size,declared.length,"Duplicate inventory path");
assert(!declared.includes(manifestPath),"Manifest cannot hash itself");
assert.deepEqual(paths.sort(),[...declared,manifestPath].sort(),"Exact file set must match generated inventory");
let bytes=0;
for(const e of inventory.entries){
 assert(typeof e.path==="string"&&e.path.split("/").every(p=>p&&p!=="."&&p!=="..")&&!e.path.includes("\\"),"Unsafe path");
 assert(!/(^|\/)(technical|private|secrets|credentials|node_modules|\.git)(\/|$)/i.test(e.path),"Forbidden path");
 const b=readFileSync(join(root,e.path));assert.equal(b.length,e.bytes,e.path);assert.equal(hash(b),e.sha256,e.path);bytes+=b.length;
}
assert.equal(bytes,inventory.stats.bytes);
assert.equal(declared.length,inventory.stats.files);
assert(declared.includes("app/native-recovery-review.mjs"),"Native recovery review missing");
console.log(JSON.stringify({scope:"exact diagnostic package integrity; not public approval",files:paths.length,bytesIncludingManifest:bytes+raw.length,inventorySha256:hash(raw),releaseAdmission:false}));
