// Build-only candidate, not a deployable endpoint. Keep the validated Node
// reviewer unchanged. Extract the qualified replay blocks for isolated
// runtime comparison; never mutate shared Date, TZ, location or global state.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,lstatSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {buildStrengthReplayModule} from "./strength-replay-source.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP);
const root="combined-guest-release2-source",out=join(process.env.RUNNER_TEMP,"bfit-portable-increment-replay-candidate");
const hash=b=>createHash("sha256").update(b).digest("hex");
const seal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564";
const raw=readFileSync(join(root,"app/package-inventory.json"));assert.equal(hash(raw),seal);
const inventory=JSON.parse(raw).entries;assert.equal(inventory.length,95);
const manifest=new Map();
for(const e of inventory){
 assert(typeof e.path==="string"&&e.path.split("/").every(s=>s&&s!=="."&&s!=="..")&&!e.path.includes("\\")&&!e.path.includes(":")&&!manifest.has(e.path));
 const p=join(root,e.path),st=lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink()&&st.size===e.bytes);
 const b=readFileSync(p);assert.equal(hash(b),e.sha256);manifest.set(e.path,b);
}
const read=p=>{assert(manifest.has(p),"unsealed source");return manifest.get(p).toString("utf8");};
const from=readFileSync("technical/provider-sandbox/hosted-native-increment-review.mjs","utf8");
const sub=(s,a,b)=>{assert.equal(s.split(a).length,2,"expected unique extraction anchor");return s.replace(a,b);};
const begin=' if(["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(key)){';
const end=' }else assert(runningObservation===undefined,"unexpected running observation");';
const i=from.indexOf(begin),j=from.indexOf(end,i);assert(i>=0&&j>i);
let blocks=from.slice(i,j+end.length);
const genStart='  const strengthPath=join(temp,"strength-replay.mjs");',genEnd='  const {replayStrength}=await import(pathToFileURL(strengthPath).href);';
const a=blocks.indexOf(genStart),b=blocks.indexOf(genEnd,a);assert(a>=0&&b>a);
blocks=blocks.slice(0,a)+blocks.slice(b+genEnd.length);
blocks=sub(blocks,"const journal=globalThis.BFitPistolJournal;","const journal=engines.pistol;");
blocks=sub(blocks,"const engine=globalThis.BFit5K;","const engine=engines.running;");
blocks=sub(blocks,"const d=new Date(fixtureNow),today=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);","const parts=dayParts(fixtureNow),today=Math.floor(Date.UTC(+parts.year,+parts.month-1,+parts.day)/86400000);");
blocks=blocks.replace(/^\s*console\.error\("INDEPENDENT_[^\n]+\n/gm,"\n");
assert(!/\b(?:process|readFileSync|writeFileSync|globalThis|pathToFileURL|console)\b/.test(blocks.replace(/^\s*\/\/.*$/gm,"")));
let strength=buildStrengthReplayModule(read);
strength=sub(strength,'const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");','const day=d=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};');
const pre=`// GENERATED: isolated fixture comparison only, never authorizes writes.
import {reviewMilestoneTransition} from "./milestone-transition-review.fixture.mjs";
import {replayStrength} from "./strength-replay.mjs";
const assert=(v)=>{if(!v)throw Error("replay review required");};
assert.equal=(a,b)=>assert(a===b);
const dayParts=n=>Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(n)).map(x=>[x.type,x.value]));
export async function compareMilestoneReplay({base,next,key,fixtureNow,runningObservation},{engines,reviewNative}={}){
 try{
  assert(Number.isSafeInteger(fixtureNow)&&typeof reviewNative==="function"&&engines&&base?.quarantined===false&&next?.quarantined===false&&next.revision===base.revision+1&&base.subject===next.subject&&/^fixture-[a-z0-9-]{1,80}$/.test(base.subject));
  assert(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"].includes(key));
  assert(Array.isArray(base.rows)&&Array.isArray(next.rows)&&base.rows.length===9&&next.rows.length===9&&new TextEncoder().encode(JSON.stringify([base,next])).length<=524288);
  assert(base.rows.every(([k],i)=>k===next.rows[i][0])&&new Set(base.rows.map(([k])=>k)).size===9);
  const changed=next.rows.filter(([k,v])=>new Map(base.rows).get(k)!==v);assert(changed.length===1&&changed[0][0]===key);
`;
const post=`
  return {status:"fixture-portable-milestone-replayed",key,releaseAdmission:false,uploadAuthorized:false};
 }catch{return {status:"review-required",releaseAdmission:false,uploadAuthorized:false};}
}
`;
mkdirSync(out,{recursive:false});
const files=new Map([["replay.mjs",pre+blocks+post],["strength-replay.mjs",strength],["milestone-transition-review.fixture.mjs",readFileSync("technical/app-integration/milestone-transition-review.fixture.mjs","utf8")]]);
for(const [p,s] of files)writeFileSync(join(out,p),s,{flag:"wx"});
// Explicitly surface any remaining implicit clock dependence in the native
// source closure for human review, rather than patching the global Date object.
// Count only code lines; this is an inventory, not a parser/security proof.
const timeUses=[...manifest].filter(([p])=>/\.(m?js)$/.test(p)).flatMap(([path,b])=>b.toString("utf8").split("\n").flatMap((line,i)=>/\b(?:Date\.now\s*\(|new Date\s*\(\s*\)|getFullYear\s*\(|getMonth\s*\(|getDate\s*\()/.test(line)?[{path,line:i+1}]:[]));
const report={sourceSeal:seal,nodeReviewerSha256:hash(from),fixtureOnly:true,deploy:false,releaseAdmission:false,files:[...files].map(([path,s])=>({path,sha256:hash(s),bytes:Buffer.byteLength(s)})),timeUses};
writeFileSync(join(out,"replay-inventory.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({audit:"portable-increment-replay-candidate",files:files.size,clockReviewLocations:timeUses.length,sourceSeal:seal,deploy:false}));
