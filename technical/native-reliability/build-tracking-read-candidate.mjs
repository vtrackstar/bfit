// Private exact-live projection experiment. No production changes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {registry} from "./training-read-model.mjs";
const src="tracking-live-source",out="tracking-read-candidate",sha=b=>createHash("sha256").update(b).digest("hex"),manifest="app/package-inventory.json";
assert(!existsSync(out));const raw=readFileSync(src+"/"+manifest);assert.equal(sha(raw),"d0ebf13cae7892b9c36b1aa4d89aede58d11222da7850fcbc2b411ad68b6ec6e");
const inv=JSON.parse(raw);assert.equal(inv.entries.length,89);
for(const e of inv.entries){const b=readFileSync(src+"/"+e.path);assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,e.path);}
cpSync(src,out,{recursive:true,errorOnExist:true});
const path="runtime/common-transaction.fixture.mjs",s=readFileSync(src+"/"+path,"utf8"),anchor='const shellKeys=new Set(["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1"]);';
assert.equal(s.split(anchor).length,2);
const patched=s.replace(anchor,"const shellKeys=new Set("+JSON.stringify(registry.map(x=>x.key))+");");
writeFileSync(out+"/"+path,patched);
for(const file of ["training-read-model.mjs","training-focus.mjs","training-focus-store.mjs","training-display-copy.mjs"])writeFileSync(out+"/app/"+file,readFileSync(new URL("./"+file,import.meta.url)));
const changed=inv.entries.filter(e=>sha(readFileSync(out+"/"+e.path))!==e.sha256).map(e=>e.path);assert.deepEqual(changed,[path]);
console.log(JSON.stringify({parent:sha(raw),changed,added:["app/training-read-model.mjs","app/training-focus.mjs","app/training-focus-store.mjs","app/training-display-copy.mjs"],scope:"private candidate, original inventory deliberately not resealed",deploy:false}));
