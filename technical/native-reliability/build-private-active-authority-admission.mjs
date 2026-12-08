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
const fresh=JSON.parse(readFileSync(src+"/app/empty-records.json","utf8"));
assert.equal(fresh.length,2);assert.deepEqual(fresh.map(r=>r[0]).sort(),["bfit-first-pullup-v1","bfit-first-pushup-v1"]);assert(fresh.every(([k,v])=>{const q=JSON.parse(v);return q.profile===null&&q.history.length===0;}));
s+="\nconst EXACT_FRESH_ROWS="+JSON.stringify(fresh)+";\n"+readFileSync("technical/native-reliability/native-fresh-admission-core.txt","utf8");
let shell=readFileSync(src+"/app/shell.mjs","utf8");
shell=once(shell,"{initializeFixture,exportFixture,inspectShellFixture}","{admitFreshFixture,exportFixture,inspectShellFixture}");
shell=once(shell,'action(s,"Start saving workouts on this device",async()=>{if(busy)return;',`const declaration=el("label");const known=el("input");known.type="checkbox";declaration.append(known,document.createTextNode(" I have no known previous BFit training records to move or recover. This is a fresh start."));s.append(declaration);
 const start=action(s,"Start saving workouts on this device",async()=>{if(busy||!known.checked)return;`);
shell=once(shell,"await initializeFixture(indexedDB,true,seed);",'await admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training",initialRows:seed});');
shell=once(shell,'if(lean){external(s,"Review existing training records","./migration.html");action(s,"Browse educational resources",()=>navigate("Learn"),true);action(s,"Check a previously saved file",()=>navigate("More"),true);}return;',`start.disabled=true;known.onchange=()=>{start.disabled=!known.checked||busy;};
 if(lean){external(s,"Review existing training records","./migration.html");action(s,"Browse educational resources",()=>navigate("Learn"),true);action(s,"Check a previously saved file",()=>navigate("More"),true);}return;`);
mkdirSync(out);writeFileSync(out+"/common-transaction.fixture.mjs",s,{flag:"wx"});writeFileSync(out+"/shell.mjs",shell,{flag:"wx"});
execFileSync(process.execPath,["--check",out+"/common-transaction.fixture.mjs"],{stdio:"inherit"});
const report={sourceSeal:seal,sourceSha256:hash(original),outputSha256:hash(s),shellSha256:hash(shell),scope:"intercepted fresh authority admission and durable conflict rehearsal only",productionWrites:false,releaseAdmission:false,deploy:false};
writeFileSync(out+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify(report));
