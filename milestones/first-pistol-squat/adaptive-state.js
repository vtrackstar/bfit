/* Private adaptive state layer, increment 2. Pure transactions; no browser persistence.
 * Existing coaching defaults are candidate settings, not owner-approved scientific cutoffs.
 * Build authority: CORRECTIVE_SPEC.md, PASS1_SPEC.md and ACCEPTANCE_TESTS.md.
 */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./engine.js"));else root.BFitPistolState=factory(root.BFitPistolEngine);})(typeof globalThis!=="undefined"?globalThis:this,function(E){
"use strict";
const sides=["left","right"], clone=x=>JSON.parse(JSON.stringify(x)), obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const err=error=>({ok:false,error}), ok=(state,extra={})=>({ok:true,state,...extra});
const involves=(r,s)=>r.side===s||r.side==="both";
const dateNumber=d=>{if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;const t=Date.parse(d+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d?t/86400000:null;};
const weekday=d=>(dateNumber(d)+3)%7; // Monday = 0, for supported modern dates.
const symptom=s=>obj(s)&&(s.pain===true||s.unsure===true||s.urgent===true||s.emergency===true);
const safe=s=>obj(s)&&s.pain===false&&s.unsure===false&&!symptom(s)&&s.recovery==="normal"&&s.safeExit===true;
const SAFETY_COPY=Object.freeze({referral:"Stop your workout if you experience pain or are unsure what you are feeling. Contact a qualified healthcare professional before returning to the affected exercise.",recovery:"If you feel unusually tired or sore, postpone this session or choose easier work when recovered.",urgent:"Seek prompt medical attention for severe symptoms or inability to bear weight.",emergency:"Seek emergency medical care now if you have emergency symptoms."});
const observed=s=>obj(s)&&typeof s.pain==="boolean"&&typeof s.unsure==="boolean"&&["normal","unusual","unknown"].includes(s.recovery)&&typeof s.safeExit==="boolean"&&["urgent","emergency"].every(k=>s[k]===undefined||typeof s[k]==="boolean");
const clean=r=>r&&r.pain===false&&r.unsure===false&&["controlled","easy"].includes(r.quality)&&r.controlled===r.attempted&&r.controlled>0;
const emptyLeg=()=>({paused:false,referralRequired:false,needsCheck:false,lastExposure:null,streak:0,readyDate:null,earlyDate:null,setupKey:null,best:null,noGain:0,proposal:null});
const invalidate=(l,reason)=>({...l,streak:0,readyDate:null,earlyDate:null,needsCheck:true,proposal:null,reason});
const key=x=>JSON.stringify([x.exercise,x.side,x.support,x.depth,x.seatCm,x.wedgeCm,x.weightKg,x.freeLeg,x.tempoSeconds]);
function validSetup(x,row){
 if(!obj(x)||x.exercise!==row.exercise||x.side!==row.side||!["two-hands","one-hand","light-touch","none"].includes(x.support)||typeof x.depth!=="string"||!x.depth.trim()||x.depth.length>80||!["bent","near-straight","not-applicable"].includes(x.freeLeg)||x.tempoSeconds!==row.tempoSeconds)return false;
 for(const k of ["seatCm","wedgeCm","weightKg"])if(!(x[k]===null||typeof x[k]==="number"&&Number.isFinite(x[k])&&x[k]>=0&&x[k]<=300))return false;
 const ex=E.EX[row.exercise];if(ex.support&&x.support==="none")return false;
 if(ex.seat?(x.seatCm===null||x.seatCm<=0):x.seatCm!==null)return false;
 if(ex.wedge?(x.wedgeCm===null||x.wedgeCm<=0):x.wedgeCm!==null)return false;
 if(ex.weight?(x.weightKg===null||x.weightKg<=0):x.weightKg!==null)return false;
 if(row.exercise==="pistol"&&x.support!=="none")return false;
 return true;
}
function create(profile){
 const p=E.buildPlan(profile);if(!p.ok)return err(p.errors.join("; "));
 return ok({schemaVersion:1,profile:clone(profile),plan:p.plan,activeSession:null,history:[],legProgress:Object.fromEntries(sides.map(s=>[s,{...emptyLeg(),paused:profile.legs[s].pain||profile.legs[s].unsure,needsCheck:profile.legs[s].pain||profile.legs[s].unsure,referralRequired:profile.legs[s].pain||profile.legs[s].unsure}])),safetyEvents:[],review:{primarySince:null,foundationSince:null,lightSince:null},dailyChecks:[],achievements:{left:null,right:null}});
}
function currentDate(st,date){const d=dateNumber(date);if(d===null||d<0)return false;const all=[...st.history.map(h=>h.date),...st.dailyChecks.map(h=>h.date),...(st.safetyEvents||[]).map(h=>h.date),...(st.activeSession?[st.activeSession.date]:[])];return all.every(x=>dateNumber(x)!==null&&dateNumber(x)<=d);}
function pause(st,s,reason){st.legProgress[s]={...invalidate(st.legProgress[s],reason),paused:true,referralRequired:true};}
function safetyEvent(n,date,affected,level,reason){
 const e={id:date+"|safety|"+(n.safetyEvents.length+1),date,sides:[...affected],level,reason};
 n.safetyEvents.push(e);for(const s of affected)pause(n,s,reason);
 // A symptomatic session cannot create readiness on either side.
 for(const s of sides.filter(x=>!affected.includes(x)))n.legProgress[s]=invalidate(n.legProgress[s],"session-safety");
 if(n.activeSession){n.activeSession.interrupted=true;n.activeSession.safetyEvent=e;}
 return e;
}
function reportSafety(st,date,affected,status){
 if(!currentDate(st,date)||!Array.isArray(affected)||!affected.length||new Set(affected).size!==affected.length||!affected.every(s=>sides.includes(s))||!symptom(status))return err("Report the affected side and current pain or safety uncertainty.");
 if(st.activeSession&&st.activeSession.date!==date)return err("Resolve the active workout date first.");
 const n=clone(st),level=status.emergency===true?"emergency":status.urgent===true?"urgent":"referral";
 safetyEvent(n,date,affected,level,"reported-symptom");
 return ok(n,{stopped:true,referralRequired:true,guidance:SAFETY_COPY[level]});
}
function resumeAfterReferral(st,date,side,confirmation,status){
 if(st.activeSession||!currentDate(st,date)||!sides.includes(side))return err("Finish the active workout first or select a valid side/date.");
 const l=st.legProgress[side];if(!l.referralRequired||!l.paused)return err("No active referral pause on this side.");
 if(!obj(confirmation)||confirmation.consultedProfessional!==true||confirmation.returnConsistentWithAdvice!==true||confirmation.explicitChoice!==true||!safe(status)||status.safeSupported!==true)return err("Contact a healthcare professional and confirm your return is consistent with their advice before resuming.");
 const n=clone(st);
 n.safetyEvents.push({id:date+"|safety|"+(n.safetyEvents.length+1),date,sides:[side],level:"return-confirmed",reason:"participant-confirmation"});
 n.legProgress[side]={...invalidate(l,"return-after-referral"),paused:false,referralRequired:false,needsCheck:true,best:null,noGain:0,setupKey:null};
 return ok(n,{requiresReduced:true,requiresPlanReview:!n.plan.sessions.some(q=>q.sets.some(r=>r.kind==="skill"&&r.side===side))});
}
function begin(st,date,sessionId,status,{confirmReduced=false}={}){
 if(st.activeSession)return err("Finish or leave the current workout first.");
 if(!currentDate(st,date))return err("Invalid or earlier local date.");
 if(st.history.some(h=>h.date===date&&h.kind!=="light"))return err("A personal workout is already recorded for this date.");
 const template=st.plan.sessions.find(x=>x.id===sessionId);
 if(!template||template.day!==weekday(date))return err("Select a workout scheduled for this day; changes need a revised plan.");
 if(!obj(status)||!sides.every(s=>observed(status[s])))return err("Current safety and recovery status is required on each side.");
 const n=clone(st), newSymptoms=sides.filter(s=>symptom(status[s]));
 if(newSymptoms.length){const level=newSymptoms.some(s=>status[s].emergency)?"emergency":newSymptoms.some(s=>status[s].urgent)?"urgent":"referral";safetyEvent(n,date,newSymptoms,level,"pre-workout");return ok(n,{started:false,stopped:true,referralRequired:true,guidance:SAFETY_COPY[level]});}
 const affected=sides.filter(s=>n.legProgress[s].paused||n.legProgress[s].referralRequired);
 for(const s of sides){
  if(!safe(status[s]))n.legProgress[s]=invalidate(n.legProgress[s],"recovery-or-exit");
 }
 // A workout must not involve a paused opposite leg unless a separately verified
 // supported route can be entered/exited without that leg; no bilateral fallback.
 const rows=template.sets.filter(r=>{
  if(sides.some(s=>involves(r,s)&&(!safe(status[s])||n.legProgress[s].paused||n.legProgress[s].referralRequired)))return false;
  if(affected.length&&!(r.side!=="both"&&["supported-partial","modified-free"].includes(r.exercise)&&status[r.side].safeWithOtherPaused===true))return false;
  return true;
 });
 const reduced=sides.filter(s=>rows.some(r=>r.kind==="skill"&&involves(r,s))&&(n.legProgress[s].needsCheck||n.legProgress[s].lastExposure!==null&&dateNumber(date)-dateNumber(n.legProgress[s].lastExposure)>=14));
 for(const s of reduced)n.legProgress[s]=invalidate(n.legProgress[s],"return-check");
 if(reduced.length&&!confirmReduced)return ok(n,{started:false,requiresReduced:reduced});
 let setRows=rows;
 if(reduced.length){
  // A fresh reduced check uses one existing skill slot, not extra work.
  const used=new Set();
  setRows=rows.flatMap(r=>{if(!reduced.some(s=>involves(r,s)))return [r];if(r.kind!=="skill"||r.side==="both"||used.has(r.side)||!n.profile.equipment.support||status[r.side].safeSupported!==true)return [];used.add(r.side);
    return [{...r,exercise:"supported-partial",unit:"reps",target:Math.min(3,r.target),tempoSeconds:3,referenceStatus:"draft-unapproved",reason:"Recheck comfortable control with hand support.",setup:{...r.setup,exercise:"supported-partial",support:true,seat:false,wedge:false,weight:false,depth:"comfortable controlled range",tempoSeconds:3}}];});
 }
 if(!setRows.length)return ok(n,{started:false,reason:"No safe prescribed work today."});
 // Removed slots shown are only those actually retained. Bilateral unused capacity
 // requires original explicit permission; otherwise withhold the remaining row.
 const pool=n.profile.existingSets;
 let changed=true;
 while(changed){changed=false;for(const r of template.removed){if(r.side!=="both")continue;const actual=sides.filter(s=>setRows.some(x=>x.replacementIds.includes(r.id)&&involves(x,s)));const source=pool.find(x=>x.id===r.id);if(actual.length===1&&source?.allowUnusedOpposite!==true){setRows=setRows.filter(x=>!x.replacementIds.includes(r.id));changed=true;}}}
 if(!setRows.length)return ok(n,{started:false,reason:"No confirmed replacement sets remain."});
 const removed=template.removed.flatMap(r=>{const allocated=sides.filter(s=>setRows.some(x=>x.replacementIds.includes(r.id)&&involves(x,s)));return allocated.length?[{...r,allocated,unused:r.side==="both"?sides.filter(s=>!allocated.includes(s)):[]}]:[];});
 const kind=setRows.some(r=>r.kind==="skill")?"primary":setRows.some(r=>r.kind==="foundation")?"foundation":"light";
 n.activeSession={id:date+"|"+template.id,date,templateId:template.id,kind,sets:clone(setRows),removed,records:[],status:clone(status),reduced:reduced.filter(s=>setRows.some(r=>r.kind==="skill"&&r.side===s)),interrupted:false};
 return ok(n,{started:true});
}
function logSet(st,input){
 const a=st.activeSession;
 if(!a||!obj(input))return err("No active workout or invalid set.");
 const row=a.sets.find(r=>r.id===input.setId);
 if(!row||a.records.some(r=>r.setId===row.id))return err("Unknown or already recorded set.");
 if(a.interrupted)return err("Workout stopped. Save the work already recorded.");
 if(sides.some(s=>involves(row,s)&&st.legProgress[s].paused))return err("Affected leg is paused.");
 if(typeof input.pain!=="boolean"||typeof input.unsure!=="boolean")return err("Report current pain or uncertainty.");
 // Safety feedback is immediate even if other fields are missing.
 if(symptom(input)){const n=clone(st),level=input.emergency===true?"emergency":input.urgent===true?"urgent":"referral";safetyEvent(n,a.date,sides.filter(s=>involves(row,s)),level,"during-workout");n.activeSession.safetyEvent.setId=row.id;return ok(n,{stopped:true,referralRequired:true,guidance:SAFETY_COPY[level]});}
 if(!int(input.attempted,0,row.target)||!int(input.controlled,0,input.attempted)||!["easy","controlled","early-loss","late-loss","unable"].includes(input.quality)||!validSetup(input.setup,row))return err("Enter actual performance and the setup used.");
 if(["easy","controlled"].includes(input.quality)&&input.controlled!==input.attempted||input.quality==="unable"&&input.controlled!==0)return err("Conflicting rep and technique report.");
 const flags=["full","minimal","flat","clear","up","freeKneeStraight","safeExit"];
 if(input.readiness!==undefined&&(!obj(input.readiness)||!flags.every(k=>typeof input.readiness[k]==="boolean")))return err("Readiness observations are incomplete.");
 const n=clone(st);n.activeSession.records.push({setId:row.id,attempted:input.attempted,controlled:input.controlled,quality:input.quality,pain:false,unsure:false,setup:clone(input.setup),readiness:input.readiness?clone(input.readiness):null});return ok(n);
}
function completedRow(row,r){return clean(r)&&r.controlled===row.target;}
function eligibleAssisted(row,r){return row.kind==="skill"&&row.exercise==="assisted-full"&&completedRow(row,r)&&r.setup.support==="light-touch"&&r.setup.wedgeCm===null&&r.setup.weightKg===null&&r.setup.seatCm===null&&r.setup.freeLeg==="near-straight"&&["full","minimal","flat","clear","up","freeKneeStraight","safeExit"].every(k=>r.readiness?.[k]===true);}
function finish(st,recovery,{savePartial=false}={}){
 const a=st.activeSession;if(!a)return err("No active workout.");
 if(!obj(recovery)||!sides.every(s=>observed(recovery[s])))return err("Report actual recovery and safety.");
 const n=clone(st), rec=Object.fromEntries(a.records.map(r=>[r.setId,r]));
 const required=a.sets.filter(E.demand), applicable=required.length?required:a.sets.filter(r=>r.kind==="light");
 const postSymptoms=sides.filter(s=>symptom(recovery[s]));
 if(postSymptoms.length){const level=postSymptoms.some(s=>recovery[s].emergency)?"emergency":postSymptoms.some(s=>recovery[s].urgent)?"urgent":"referral";safetyEvent(n,a.date,postSymptoms,level,"post-workout");}
 const complete=!a.interrupted&&!postSymptoms.length&&applicable.length>0&&applicable.every(row=>completedRow(row,rec[row.id]))&&sides.filter(s=>applicable.some(r=>involves(r,s))).every(s=>safe(recovery[s]));
 if(!complete&&!savePartial&&!a.interrupted&&!postSymptoms.length)return err("Workout incomplete or recovery uncertain. Save as incomplete.");
 // A complete workout is distinct from a qualifying primary date and readiness.
 const qualifies=complete&&a.kind==="primary"&&required.some(r=>r.kind==="skill")&&!n.history.some(h=>h.date===a.date&&h.qualified);
 const history={id:a.id,date:a.date,kind:a.kind,complete,qualified:qualifies,sets:clone(a.sets),removed:clone(a.removed),records:clone(a.records),recovery:clone(recovery),reduced:clone(a.reduced),safetyEvent:n.activeSession.safetyEvent||null};
 for(const s of sides){
  let l=n.legProgress[s], rows=required.filter(r=>r.kind==="skill"&&r.side===s);
  if(postSymptoms.includes(s)){continue;}
  if(!rows.length)continue;
  if(!safe(recovery[s])||a.interrupted||!rows.every(r=>completedRow(r,rec[r.id]))||!complete){n.legProgress[s]=invalidate(l,"incomplete-or-recovery");continue;}
  if(a.reduced.includes(s)){n.legProgress[s]={...invalidate(l,"reduced-return"),needsCheck:false,lastExposure:a.date,best:null,noGain:0,setupKey:null};continue;}
  const keys=rows.map(r=>key(rec[r.id].setup));
  const comparable=keys.every(k=>k===keys[0]);
  if(!comparable){n.legProgress[s]={...invalidate(l,"mixed-setups"),lastExposure:a.date};continue;}
  const same=l.setupKey===keys[0], actual=rows.reduce((sum,r)=>sum+rec[r.id].controlled,0);
  // Compare like slot counts; do not infer improvement from extra set opportunities.
  const comparison=same&&l.best&&l.best.count===rows.length;
  const improved=comparison&&actual>l.best.total;
  const noGain=comparison?(improved?0:l.noGain+1):0;
  const best={count:rows.length,total:comparison?Math.max(actual,l.best.total):actual};
  const consecutive=same&&l.lastExposure!==null&&dateNumber(a.date)-dateNumber(l.lastExposure)<14&&!l.needsCheck;
  const eligible=rows.every(r=>eligibleAssisted(r,rec[r.id]));
  const streak=eligible?(consecutive?l.streak+1:1):0;
  let proposal=null;
  if(noGain>=3)proposal={type:"review",reason:"Review what is limiting the movement."};
  else if(rows.every(r=>rec[r.id].quality==="easy"))proposal={type:"choose-one-change",reason:"The current setup is comfortable; keep it or try one small change."};
  else if(rows.every(r=>r.unit==="reps")&&rows.some(r=>r.target<5)&&rows.every(r=>r.exercise!=="pistol")){const r=rows.slice().sort((x,y)=>x.target-y.target)[0];proposal={type:"offer-rep",exercise:r.exercise,round:r.round,target:r.target+1,setupKey:keys[0],reason:"Offer one more controlled rep, or keep the current target."};}
  n.legProgress[s]={...l,needsCheck:false,lastExposure:a.date,setupKey:keys[0],best,noGain,streak,readyDate:streak>=2?a.date:null,earlyDate:eligible?a.date:null,proposal};
 }
 n.history.push(history);n.activeSession=null;
 return ok(n,{record:history,review:reviewStatus(n)});
}
function reviewStatus(st){
 const count=(kind,since)=>new Set(st.history.filter(h=>h.kind===kind&&h.complete&&(kind!=="primary"||h.qualified)&&(!since||dateNumber(h.date)>dateNumber(since))).map(h=>h.date)).size;
 const primary=count("primary",st.review.primarySince),foundation=count("foundation",st.review.foundationSince),light=count("light",st.review.lightSince);
 return {primary,foundation,light,primaryDue:primary>=8,foundationDue:foundation>=3,lightDue:light>=3};
}
function readiness(st,side,date,status,setup,{early=false}={}){
 if(!sides.includes(side)||!currentDate(st,date)||!safe(status)||!obj(setup))return false;
 const l=st.legProgress[side],d=dateNumber(date),when=dateNumber(early?l.earlyDate:l.readyDate);
 return !l.paused&&!l.referralRequired&&!l.needsCheck&&!st.achievements[side]&&when!==null&&d-when>=0&&d-when<14&&dateNumber(l.lastExposure)!==null&&d-dateNumber(l.lastExposure)<14&&key(setup)===l.setupKey;
}
return Object.freeze({create,begin,logSet,finish,reviewStatus,readiness,dateNumber,validSetup,reportSafety,resumeAfterReferral,SAFETY_COPY});
});
