// Fast read-only check of source extraction against the actual public guest seal.
// Full browser-origin transition qualification remains in installed-durable-http.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {buildStrengthReplayModule} from "./strength-replay-source.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1");
const root="combined-guest-release2-source",seal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564";
const hash=b=>createHash("sha256").update(b).digest("hex");
const manifest=readFileSync(join(root,"app/package-inventory.json"));assert.equal(hash(manifest),seal);
const entries=JSON.parse(manifest).entries;assert.equal(entries.length,95);
const map=new Map(entries.map(e=>[e.path,e]));assert.equal(map.size,95);
const read=p=>{
 const e=map.get(p);assert(e&&p.split("/").every(s=>s&&s!=="."&&s!=="..")&&!p.includes("\\"));
 const b=readFileSync(join(root,p));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);
 return b.toString("utf8");
};
const temp=mkdtempSync(join(tmpdir(),"bfit-strength-source-"));
try{
 const source=buildStrengthReplayModule(read),path=join(temp,"replay.mjs");
 writeFileSync(path,source,{flag:"wx"});
 const {replayStrength}=await import(pathToFileURL(path).href);
 assert.equal(typeof replayStrength,"function");
 assert.equal(replayStrength("bfit-first-pushup-v1","{}",{},Date.now()),null);
 assert.equal(replayStrength("bfit-first-pullup-v1","{}",{},Date.now()),null);
 // Exact unique extraction must reject a modified source boundary, not fall
 // back to a duplicate implementation or execute the original page script.
 assert.throws(()=>buildStrengthReplayModule(p=>p.endsWith("first-pull-up/native-transaction-controller.js")?"":read(p)));
 assert.throws(()=>buildStrengthReplayModule(p=>p==="app/native-recovery-review.mjs"?"":read(p)));
 console.log(JSON.stringify({audit:"sealed-strength-source-import-pass",sourceSeal:seal,sourceBytes:Buffer.byteLength(source),fullTransitionQualification:false,releaseAdmission:false}));
}finally{rmSync(temp,{recursive:true,force:true});}
