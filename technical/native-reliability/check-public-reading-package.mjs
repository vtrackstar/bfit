import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,rmSync,mkdtempSync,symlinkSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {verifyReadingPayload,isolateReadingPayload,publicReadingPaths} from "./public-reading-package.mjs";
const wrapper=JSON.parse(readFileSync("app-assembled/offline/reading-cohort-manifest.json","utf8"));
assert.equal(wrapper.releaseAdmission,false);
const m=wrapper.manifest,root=resolve("app-assembled/offline/releases/"+m.id),temp=mkdtempSync(join(tmpdir(),"bfit-public-reading-"));
let checks=0;const t=(v,n)=>{assert(v,n);checks++},reject=(fn,n)=>{assert.throws(fn,undefined,n);checks++};
try{
 const report=verifyReadingPayload(root,m);t(report.items.length===19&&report.total>0&&!report.releaseAdmission,"actual bytes");
 const target=join(temp,"payload");t(isolateReadingPayload(root,m,target).identity===report.identity,"isolated copy exact");
 reject(()=>isolateReadingPayload(root,m,target),"no overwrite");
 const p=publicReadingPaths[0],file=join(target,p),old=readFileSync(file);
 writeFileSync(file,Buffer.concat([old,Buffer.from("changed")]));reject(()=>verifyReadingPayload(target,m),"changed file");writeFileSync(file,old);
 writeFileSync(join(target,"unexpected.js"),"fixture");reject(()=>verifyReadingPayload(target,m),"extra file");rmSync(join(target,"unexpected.js"));
 rmSync(file);reject(()=>verifyReadingPayload(target,m),"missing file");symlinkSync(join(root,p),file);reject(()=>verifyReadingPayload(target,m),"symlink");rmSync(file);writeFileSync(file,old);
 reject(()=>verifyReadingPayload(target,{...m,files:{...m.files,"private/record.json":{bytes:1,sha256:"a".repeat(64)}}}),"manifest cannot admit extra");
 reject(()=>verifyReadingPayload(target,{...m,packs:{...m.packs,mobility:[...m.packs.mobility,"../private.json"]}}),"pack path");
 t(verifyReadingPayload(target,m).identity===report.identity,"original payload retained");
 console.log(JSON.stringify({checks,files:report.items.length,bytes:report.total,identity:report.identity,scope:report.scope,releaseAdmission:false}));
}finally{rmSync(temp,{recursive:true,force:true});}
