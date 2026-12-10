// CI-only adaptation of hash-checked generated milestone replay.
// Do not modify the already-qualified original reviewer or its output.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,lstatSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP);
const root=join(process.env.RUNNER_TEMP,"bfit-portable-increment-replay-candidate"),out=join(process.env.RUNNER_TEMP,"bfit-request-clock-milestone-replay-candidate");
const hash=b=>createHash("sha256").update(b).digest("hex");
const inv=JSON.parse(readFileSync(join(root,"replay-inventory.json"),"utf8"));
assert.equal(inv.sourceSeal,"b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564");
assert.equal(inv.fixtureOnly,true);assert.equal(inv.releaseAdmission,false);assert.equal(inv.deploy,false);
const names=["replay.mjs","strength-replay.mjs","milestone-transition-review.fixture.mjs"],files=new Map();
assert.equal(inv.files.length,names.length);
for(const e of inv.files){
 assert(names.includes(e.path)&&!files.has(e.path));
 const p=join(root,e.path),st=lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink()&&st.size===e.bytes);
 const raw=readFileSync(p);assert.equal(hash(raw),e.sha256);files.set(e.path,raw.toString("utf8"));
}
const original=files.get("strength-replay.mjs"),begin="const push=(()=>{",end="const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);";
assert.equal(original.split(begin).length,2);assert.equal(original.split(end).length,2);
const a=original.indexOf(begin),b=original.indexOf(end,a);assert(a>=0&&b>a);
let cores=original.slice(a,b);
const replace=(s,old,next)=>{assert.equal(s.split(old).length,2,"exact strength clock adaptation anchor");return s.replace(old,next);};
cores=replace(cores,"Date.parse(s.milestoneDate)<=Date.now()","Date.parse(s.milestoneDate)<=now");
const today=cores.split("\n").filter(l=>l.startsWith("const today=()=>{const d=new Date();"));
assert.equal(today.length,1);
cores=replace(cores,today[0],"const today=()=>day(new Date(now));");
let code=original.slice(0,a)+original.slice(b);
const open="export function replayStrength(key,prior,r,now){\n try{\n";
code=replace(code,open,open+cores);
assert(!/\b(?:Date\.now\s*\(|new Date\s*\(\s*\)|getFullYear\s*\(|getMonth\s*\(|getDate\s*\(|globalThis\.Date)/.test(code.replace(/^\s*\/\/.*$/gm,"")),"unreviewed implicit strength clock");
files.set("strength-replay.mjs",code);
mkdirSync(out,{recursive:false});
for(const [p,s] of files)writeFileSync(join(out,p),s,{flag:"wx"});
writeFileSync(join(out,"request-clock-replay-inventory.json"),JSON.stringify({sourceSeal:inv.sourceSeal,originalStrengthSha256:hash(original),candidateStrengthSha256:hash(code),files:[...files].map(([path,s])=>({path,bytes:Buffer.byteLength(s),sha256:hash(s)})),fixtureOnly:true,deploy:false,releaseAdmission:false},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({audit:"request-clock-milestone-replay-candidate",modules:files.size,explicitStrengthClock:true,deploy:false,releaseAdmission:false}));
