import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildMobileCohort} from "./build-mobile-cohort.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
const required=["app/index.html","app/shell.mjs","app/empty-records.json","runtime/common-transaction.fixture.mjs"];
const fixture=(paths=required)=>{
 const files=new Map(paths.map(p=>[p,Buffer.from("fixture:"+p)]));
 const inventory=Buffer.from(JSON.stringify({releaseAdmission:false,entries:paths.map(path=>({path,bytes:files.get(path).length,sha256:hash(files.get(path))}))}));
 return {inventory,inventorySha256:hash(inventory),review:{inventorySha256:hash(inventory),releaseAdmission:false,paths:[...paths]},readBytes:p=>files.get(p)};
};
let checks=0;
const ok=(v,m)=>{assert(v,m);checks++;};
const reject=(opts,pattern)=>{assert.throws(()=>buildMobileCohort(opts),pattern);checks++;};
const f=fixture(),a=buildMobileCohort(f),b=buildMobileCohort({...f,review:{...f.review,paths:[...required].reverse()}});
ok(a.id===b.id&&JSON.stringify(a.entries)===JSON.stringify(b.entries),"deterministic ordering");
ok(a.entries.length===4&&a.releaseAdmission===false,"exact required cohort");
ok(a.bytes===required.reduce((n,p)=>n+f.readBytes(p).length,0),"exact bytes");
reject({...f,inventorySha256:"0".repeat(64)},/Unreviewed inventory/);
reject({...f,review:{...f.review,releaseAdmission:true}},/Unreviewed inventory/);
reject({...f,review:{...f.review,paths:required.slice(1)}},/Missing required/);
reject({...f,review:{...f.review,paths:[...required,required[0]]}},/duplicate/);
reject({...f,review:{...f.review,paths:[...required,"missing.html"]}},/Invalid cohort entry/);
reject({...f,readBytes:()=>Buffer.from("corrupt")},/integrity mismatch/);
reject({...f,maxBytes:1},/byte budget/);
for(const p of ["../outside.html","app/../outside.html","app//shell.mjs","app/shell.mjs?x=1","app/shell.mjs#x","app/%2e%2e/a.html","/app/index.html","private/data.json","paid/data.json","offline/pilot.html","account/session.json","provider/response.json","app/coaching.html","app/package-inventory.json","app/video-review.html","secret.exe"]){
 reject(fixture([...required,p]),/Unreviewed or duplicate cohort path/);
}
const workbook="guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx";
ok(buildMobileCohort(fixture([...required,workbook])).entries.some(e=>e.path===workbook),"exact educational workbook admitted");
reject(fixture([...required,"guides/understanding-macros/other.xlsx"]),/Unreviewed or duplicate cohort path/);
console.log(JSON.stringify({checks,releaseAdmission:false,scope:"synthetic build-time boundary; not browser qualification"}));
