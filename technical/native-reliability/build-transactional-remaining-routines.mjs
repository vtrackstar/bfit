// Private integrated candidate. Retain original engines; no legacy writer retirement.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
const root="transactional-all-routines-rehearsal";assert(!existsSync(root));cpSync("transactional-conditioning-rehearsal",root,{recursive:true,errorOnExist:true});
const writerPath=join(root,"runtime/common-transaction.fixture.mjs");
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
let writer=readFileSync(writerPath,"utf8");writer=replace(writer,'["bfit.conditioning.public.v1","bfit-mobility-draft-v1"','["bfit-50plus-v1","bfit-weekend-warrior-v1","bfit.conditioning.public.v1","bfit-mobility-draft-v1"');writeFileSync(writerPath,writer);
const paths=[];
function put(path,raw){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),raw);paths.push(path);}
function source(path){return readFileSync(join("main-source",path),"utf8");}
const older="guides/50-plus/keep-moving.js";
let code=source(older);
assert(code.trim().startsWith("(function(){")&&code.trim().endsWith("})();"));
code=code.trim().slice("(function(){".length,-"})();".length);
let begin=code.indexOf("if(el('restore'))el('restore').addEventListener('change',function(e){"),end=code.indexOf("if(el('weekReview'))",begin);
assert(begin>=0&&end>begin);code=code.slice(0,begin)+"if(el('restore')){el('restore').disabled=true;}\n"+code.slice(end);
begin=code.indexOf("window.addEventListener?.('storage',function(e){");end=code.indexOf("apply();update();updateReview();",begin);assert(begin>=0&&end>begin);code=code.slice(0,begin)+code.slice(end);
const targets=[["e","change"],["x","change"],["el('weekReview')","change"],["el('saveReview')","click"],["el('confirmSafetyReturn')","click"]];
for(const [node,event] of targets){const a=node+".addEventListener('"+event+"',";assert(code.includes(a),a);code=code.split(a).join("listen("+node+",'"+event+"',");}
const helper='function listen(node,type,fn){node.addEventListener(type,e=>{void run(()=>fn.call(node,e));});}\n';
put("guides/50-plus/transactional-keep-moving.mjs",'import {startRoutine} from "../../runtime/routine-transaction-runtime.mjs";\nawait startRoutine({key:"bfit-50plus-v1",renderHost:document.querySelector("main"),initialize:(localStorage,{run})=>{\n'+helper+code+'\nreturn update;\n}});');
for(const suffix of ["index.html","activities/index.html","plan/index.html","progress/index.html"]){
 const p="guides/50-plus/"+suffix,raw=source(p),prefix=suffix==="index.html"?"":"../";
 put(p,replace(raw,'<script defer src="'+prefix+'keep-moving.js"></script>','<script type="module" src="'+prefix+'transactional-keep-moving.mjs"></script>'));
}
put("guides/50-plus/keep-moving.css",source("guides/50-plus/keep-moving.css"));
const weekend="guides/weekend-warrior/index.html";let html=source(weekend),match=html.match(/<script>([\s\S]*?)<\/script>/);assert(match);code=match[1];
code=replace(code,"window.addEventListener('storage',e=>{if(e.key===key||e.key===null){storageConflict=localStorage.getItem(key)!==storedRaw;}if(e.key===key||e.key===null||e.key?.startsWith('bfit-safety-v1:'))render();});","");
code=replace(code,"sound.onchange=async()=>{","sound.onchange=()=>{");
code=replace(code,"if(data.sound){await enableAudio();cue('work')}","if(data.sound){void enableAudio().then(()=>cue('work'))}");
code=replace(code,"ticker=setInterval(paintClock,200);","ticker=setInterval(()=>{void run(()=>paintClock());},1000);");
code=replace(code,"document.addEventListener('visibilitychange',()=>{if(!document.hidden)keepScreenAwake()});","document.addEventListener('visibilitychange',()=>{if(document.hidden&&startedAt!==null){void run(()=>{interruptClock();render();});}});");
assert(code.trimEnd().endsWith("render();"));code=code.trimEnd()+"\nonStop(stopClock);\nreturn render;\n";
put("guides/weekend-warrior/transactional-routine.mjs",'import {startRoutine} from "../../runtime/routine-transaction-runtime.mjs";\nawait startRoutine({key:"bfit-weekend-warrior-v1",renderHost:document.querySelector("main"),initialize:(localStorage,{run,onStop})=>{\n'+code+'}});');
put(weekend,html.replace(match[0],'<script type="module" src="./transactional-routine.mjs"></script>'));
const original=JSON.parse(readFileSync(join(root,"app/package-inventory.json"),"utf8")),all=[...new Set([...original.entries.map(e=>e.path),...paths])];
const entries=all.map(path=>{const b=readFileSync(join(root,path));return {path,bytes:b.length,sha256:createHash("sha256").update(b).digest("hex")};});
writeFileSync(join(root,"app/package-inventory.json"),JSON.stringify({scope:"private five-routine integration; timer and migration qualification outstanding",releaseAdmission:false,entries},null,2));
console.log(JSON.stringify({scope:"five-routine consolidated candidate",files:entries.length,releaseAdmission:false}));
