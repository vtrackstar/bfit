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
code=replace(code,"document.addEventListener('visibilitychange',()=>{if(!document.hidden)keepScreenAwake()});","document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt(()=>{if(startedAt!==null){interruptClock();render();}});});");
// Persist confirmed seconds only; never infer elapsed time across reload.
code=replace(code,"function resetClock(){","function resetClock(){if(data.timerAttempt){const checkpoint=data.timerAttempt;const active=data.logs[checkpoint.week+'-1'];if(active&&!active.done){active.interrupted=true;active.interruptedSeconds=checkpoint.seconds;active.note=(active.note?active.note+'\\n':'')+'Circuit interrupted. Last confirmed timer time: '+checkpoint.seconds+' seconds.';}delete data.timerAttempt;save();}");
code=replace(code,"if(finished){ stopClock(); elapsedMs=lapMs; }","if(finished){stopClock();elapsedMs=lapMs;if(data.timerAttempt){delete data.timerAttempt;save();}}else if(startedAt!==null||data.timerAttempt){if(!data.timerAttempt||data.timerAttempt.seconds!==seconds){data.timerAttempt={week:data.w,seconds};save();}}");
code=replace(code,"startedAt=Date.now();\n   keepScreenAwake();","startedAt=Date.now();data.timerAttempt={week:data.w,seconds:lastShownSeconds};if(!save()){stopClock();return;}\n   keepScreenAwake();");
code=replace(code,"save();}resetClock();}","delete data.timerAttempt;save();}resetClock();}");

// Use monotonic elapsed time and stop on an unobserved interval. The native
// 40/20 prescription and explicit manual completion control are unchanged.
code=replace(code,"let elapsedMs=0, startedAt=null, ticker=null,lastShownSeconds=0;","let elapsedMs=0, startedAt=null, ticker=null,lastShownSeconds=0,lastTick=null;");
code=replace(code," startedAt=null;\n}"," startedAt=null;lastTick=null;\n}");
code=replace(code," const elapsed=elapsedMs+(startedAt===null?0:Date.now()-startedAt);"," const now=performance.now();\n if(startedAt!==null&&(lastTick===null||now<lastTick||now-lastTick>3000)){resetClock();render();return;}\n if(startedAt!==null)lastTick=now;\n const elapsed=elapsedMs+(startedAt===null?0:now-startedAt);");
code=replace(code,"   elapsedMs+=Date.now()-startedAt;\n   stopClock();","   const now=performance.now();if(lastTick===null||now<lastTick||now-lastTick>3000){resetClock();render();return;}\n   elapsedMs+=now-startedAt;\n   stopClock();");
code=replace(code,"startedAt=Date.now();data.timerAttempt=","startedAt=performance.now();lastTick=startedAt;data.timerAttempt=");
code=replace(code,"Interrupted for safety. Record actual work below. This visit cannot be marked complete.","Interrupted workout. Record actual work below. This visit cannot be marked complete.");
assert(code.trimEnd().endsWith("render();"));
code=code.trimEnd().slice(0,-"render();".length)+"if(data.timerAttempt){const t=data.timerAttempt;if(!t||!['1','2','3','4'].includes(String(t.week))||!Number.isInteger(t.seconds)||t.seconds<0||t.seconds>=540||!data.logs[t.week+'-1'])throw Error('Unreviewed circuit checkpoint');resetClock();}\\nrender();".replace("\\n","\n");
assert(code.trimEnd().endsWith("render();"));code=code.trimEnd()+"\nonStop(stopClock);\nreturn render;\n";
put("guides/weekend-warrior/transactional-routine.mjs",'import {startRoutine} from "../../runtime/routine-transaction-runtime.mjs";\nawait startRoutine({key:"bfit-weekend-warrior-v1",renderHost:document.querySelector("main"),initialize:(localStorage,{run,interrupt,onStop})=>{\n'+code+'}});');
put(weekend,html.replace(match[0],'<script type="module" src="./transactional-routine.mjs"></script>'));
// Extend only the consolidated migration screen. Routine records are opaque
// preservation evidence, not validated programming state or training admission.
const migrationPath="app/migration.mjs";
let migration=readFileSync(join(root,migrationPath),"utf8");
migration=replace(migration,'const keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);','const routineNames=new Map([["bfit-glutes-v1","Build Your Glutes"],["bfit-mobility-draft-v1","Build Your Mobility"],["bfit.conditioning.public.v1","Build Your Conditioning"],["bfit-50plus-v1","Keep Moving 50+"],["bfit-weekend-warrior-v1","Weekend Warrior"]]);\\nconst keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1",...routineNames.keys()]);'.replace("\\n","\n"));
migration=replace(migration,' const row=document.createElement("li");row.textContent=p.other+" other records stay on the website.";summary.append(row);',' for(const [key,name] of routineNames){if(!p.snapshot.rows.some(([k])=>k===key))continue;const item=document.createElement("li");item.textContent=name+": existing record found — protected copy only; separate routine review required.";summary.append(item);}\\n const row=document.createElement("li");row.textContent=p.other+" other records stay on the website.";summary.append(row);'.replace("\\n","\n"));
put("app/routine-record-review.mjs",readFileSync(new URL("./routine-record-review.mjs",import.meta.url),"utf8"));
migration='import {reviewRoutineRecords} from "./routine-record-review.mjs";\n'+migration;
migration=replace(migration,'const item=document.createElement("li");item.textContent=name+": existing record found — protected copy only; separate routine review required.";','const item=document.createElement("li");const q=reviewRoutineRecords(p.snapshot).records.find(r=>r.key===key);item.textContent=name+": "+(q.status==="structural-review-passed"?"Record structure reviewed":"Manual review required")+" — protected copy only; separate routine review required.";');
put(migrationPath,migration);
const original=JSON.parse(readFileSync(join(root,"app/package-inventory.json"),"utf8")),all=[...new Set([...original.entries.map(e=>e.path),...paths])];
const entries=all.map(path=>{const b=readFileSync(join(root,path));return {path,bytes:b.length,sha256:createHash("sha256").update(b).digest("hex")};});
writeFileSync(join(root,"app/package-inventory.json"),JSON.stringify({scope:"private five-routine integration; timer and migration qualification outstanding",releaseAdmission:false,entries},null,2));
console.log(JSON.stringify({scope:"five-routine consolidated candidate",files:entries.length,releaseAdmission:false}));
