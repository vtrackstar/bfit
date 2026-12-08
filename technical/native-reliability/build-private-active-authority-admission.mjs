// Private, intercepted test candidate only. Never copied to a host package.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const src="consolidated-app-audit",out="private-active-authority-admission",seal="44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd",hash=x=>createHash("sha256").update(x).digest("hex");
assert(!existsSync(out));assert.equal(hash(readFileSync(src+"/app/package-inventory.json")),seal);
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",src],{stdio:"inherit"});
const path="runtime/common-transaction.fixture.mjs",original=readFileSync(src+"/"+path,"utf8");
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
let s=original.replaceAll('"https://vtrackstar.github.io"','"https://bfit-active-authority-fixture.invalid"');
s=once(s,'const DB="bfit-local-public-writer-rehearsal-v1"','const DB="bfit-active-admission-test-only-v1"');
s=once(s,"async function run(idb,fn,{write=true,create=write}={}){","async function run(idb,fn,{write=true,create=write,bootstrap=false}={}){");
s=once(s,"const os=t.objectStore(STORE),r=os.get(KEY);","const os=t.objectStore(STORE),r=os.get(KEY),a=os.get(ADMISSION),c=os.get(CONFLICT);");
s=once(s,"r.onsuccess=()=>{try{value=fn(r.result,os);}catch(e){error=e;t.abort();}};",`let n=0;const done=()=>{if(++n!==3)return;try{
   if(r.result===undefined){
    if(a.result!==undefined||c.result!==undefined||write&&!bootstrap)fail("No admitted authority");
   }else{valid(r.result);verifyAdmission(r.result,a.result,c.result);if(bootstrap)fail("Existing admission");}
   value=fn(r.result,os,a.result,c.result);
  }catch(e){error=e;t.abort();}};
  r.onsuccess=a.onsuccess=c.onsuccess=done;`);
s=once(s,"const relevant=k=>/^bfit(?:[-.:_]|$)/i.test(k);",'const relevant=k=>/^bfit(?:[-.:_]|$)/i.test(k)||["foundation-prototype-v1","foundation-chapter-history","gamerGuideSkillTreeV2","bfit-ui","bfit-completed","bfit-session-notes","bfit-performance-v2"].includes(k);');
s+="\n"+readFileSync("technical/native-reliability/native-fresh-admission-core.txt","utf8");
mkdirSync(out);writeFileSync(out+"/common-transaction.fixture.mjs",s,{flag:"wx"});
execFileSync(process.execPath,["--check",out+"/common-transaction.fixture.mjs"],{stdio:"inherit"});
const report={sourceSeal:seal,sourceSha256:hash(original),outputSha256:hash(s),scope:"intercepted fresh authority admission and durable conflict rehearsal only",productionWrites:false,releaseAdmission:false,deploy:false};
writeFileSync(out+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify(report));
