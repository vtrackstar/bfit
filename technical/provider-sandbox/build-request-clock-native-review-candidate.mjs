// Fixture build only. Use request-local time in the exact qualified portable
// native and routine validators. No global Date, process TZ or engine mutation.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,lstatSync,mkdirSync,copyFileSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP);
const input=join(process.env.RUNNER_TEMP,"bfit-portable-native-review");
const out=join(process.env.RUNNER_TEMP,"bfit-request-clock-native-review-candidate");
const seal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564";
const sha=b=>createHash("sha256").update(b).digest("hex");
const inv=JSON.parse(readFileSync(join(input,"review-inventory.json"),"utf8"));
assert.equal(inv.seal,seal);assert.equal(inv.releaseAdmission,false);
const sources=new Map();
for(const e of inv.entries){
 assert(typeof e.path==="string"&&e.path.split("/").every(s=>s&&s!=="."&&s!=="..")&&!e.path.includes("\\")&&!e.path.includes(":")&&!sources.has(e.path));
 const p=join(input,e.path),st=lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink()&&st.size===e.bytes);
 const raw=readFileSync(p);assert.equal(sha(raw),e.sha256);sources.set(e.path,raw.toString("utf8"));
}
const changes=[];
function change(s,old,next){assert.equal(s.split(old).length,2,"exact clock adaptation anchor");return s.replace(old,next);}
function wrap(path,s,func,exports){
 const lines=s.split("\n"),imports=[],body=[];
 for(const l of lines){if(/^import\s/.test(l)){assert(/;\s*$/.test(l),"single-line sealed import required");imports.push(l);}else body.push(l);}
 let code=body.join("\n");
 for(const name of exports)code=change(code,"export function "+name+"(","function "+name+"(");
 assert(!/^\s*(?:import|export)\s/m.test(code));
 // Reject unreviewed implicit clocks rather than allow a hidden fallback.
 assert(!/\b(?:Date\.now\s*\(|new Date\s*\(\s*\)|getFullYear\s*\(|getMonth\s*\(|getDate\s*\(|globalThis\.Date)\b/.test(code.replace(/^\s*\/\/.*$/gm,"")),"unexpected implicit clock");
 const output=imports.join("\n")+"\nimport {makeReviewClock} from \"../request-clock.mjs\";\nexport function "+func+"(epochMs){\n const clock=makeReviewClock(epochMs);\n"+code+"\n return Object.freeze({"+exports.join(",")+"});\n}\n";
 changes.push({path,originalSha256:sha(sources.get(path)),candidateSha256:sha(output)});
 sources.set(path,output);
}
const n="app/native-recovery-review.mjs",r="app/routine-record-review.mjs";
let native=sources.get(n);
native=change(native,"Date.parse(s.milestoneDate)<=Date.now()","Date.parse(s.milestoneDate)<=clock.epochMs");
const localToday= native.split("\n").filter(l=>l.startsWith("const today=()=>{const d=new Date();"));
assert.equal(localToday.length,1);
native=change(native,localToday[0],"const today=()=>clock.day;");
const nativeDay=native.split("\n").filter(l=>l.includes("const map=new Map(snapshot.rows),today=new Date(),date="));
assert.equal(nativeDay.length,1);
native=change(native,nativeDay[0]," const map=new Map(snapshot.rows),date=clock.day,day=clock.dayId;");
wrap(n,native,"createNativeSnapshotReview",["reviewNativeSnapshot"]);
let routine=sources.get(r);
routine=change(routine,"const d=new Date(),today=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000),a=appRestore(JSON.stringify(v.app),today);","const today=clock.dayId,a=appRestore(JSON.stringify(v.app),today);");
routine=change(routine,"const todayId=()=>{const d=new Date();return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);};","const todayId=()=>clock.dayId;");
wrap(r,routine,"createRoutineSnapshotReview",["reviewRoutineRecords","reviewRoutineSemantics"]);
sources.set("request-clock.mjs",readFileSync("technical/provider-sandbox/request-local-review-clock.fixture.mjs","utf8"));
sources.set("review.mjs",`import {createNativeSnapshotReview} from "./app/native-recovery-review.mjs";
import {createRoutineSnapshotReview} from "./app/routine-record-review.mjs";
import {describeConnectedNativeEvidence} from "./connected-native-family-report.mjs";
import {nativeKeys} from "./connected-family-coverage.mjs";
export function createRequestSnapshotReview(epochMs){
 const native=createNativeSnapshotReview(epochMs),routines=createRoutineSnapshotReview(epochMs);
 function reviewNative(snapshot){return {native:native.reviewNativeSnapshot(snapshot),routines:routines.reviewRoutineSemantics(snapshot)};}
 function reviewRows(rows,revision){
  try{
   const expected=[...nativeKeys].sort();
   if(!Number.isSafeInteger(revision)||revision<1||!Array.isArray(rows)||rows.length!==9||!rows.every((r,i)=>Array.isArray(r)&&r.length===2&&r[0]===expected[i]&&typeof r[1]==="string")||new TextEncoder().encode(JSON.stringify(rows)).length>262144)return false;
   const snapshot={schema:1,revision,quarantined:false,rows:structuredClone(rows)},p=reviewNative(snapshot);
   const report=describeConnectedNativeEvidence(snapshot,p.native,p.routines);
   return report.attempt==="absent"&&report.safetyRows===0&&report.families.length===9&&report.families.every(f=>f.present&&!f.recoveryRequired&&f.status===(f.validator==="native-recovery"?"native-valid":"semantic-checks-passed"));
  }catch{return false;}
 }
 return Object.freeze({reviewNative,reviewRows});
}
`);
mkdirSync(out,{recursive:false});
for(const [path,code] of sources){const dest=join(out,path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,code,{flag:"wx"});}
const report={sourceSeal:seal,changes,fixtureOnly:true,explicitClock:true,deploy:false,releaseAdmission:false,entries:[...sources].map(([path,code])=>({path,sha256:sha(code),bytes:Buffer.byteLength(code)}))};
writeFileSync(join(out,"request-clock-inventory.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({audit:"request-clock-native-review-candidate",modules:sources.size,adaptedValidators:changes.length,deploy:false,releaseAdmission:false}));
