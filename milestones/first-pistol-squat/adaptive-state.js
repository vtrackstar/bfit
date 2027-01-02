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
// Use validated calendar-day indices for spacing and history; reject impossible dates rather than normalizing them.
const dateNumber=d=>{if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;const t=Date.parse(d+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d?t/86400000:null;};
const weekday=d=>(dateNumber(d)+3)%7; // Monday = 0, for supported modern dates.
// Pain, uncertainty and urgent/emergency reports are distinct from ordinary training fatigue.
const symptom=s=>obj(s)&&(s.pain===true||s.unsure===true||s.urgent===true||s.emergency===true);
const safe=s=>obj(s)&&s.pain===false&&s.unsure===false&&!symptom(s)&&s.recovery==="normal"&&s.safeExit===true;
const SAFETY_COPY=Object.freeze({referral:"Stop your workout if you experience pain or are unsure what you are feeling. Contact a qualified healthcare professional before returning to the affected exercise.",recovery:"If you feel unusually tired or sore, postpone this session or choose easier work when recovered.",urgent:"Seek prompt medical attention for severe symptoms or inability to bear weight.",emergency:"Seek emergency medical care now if you have emergency symptoms."});
const observed=s=>obj(s)&&typeof s.pain==="boolean"&&typeof s.unsure==="boolean"&&["normal","unusual","unknown"].includes(s.recovery)&&typeof s.safeExit==="boolean"&&["urgent","emergency"].every(k=>s[k]===undefined||typeof s[k]==="boolean");
const clean=r=>r&&r.pain===false&&r.unsure===false&&["controlled","easy"].includes(r.quality)&&r.controlled===r.attempted&&r.controlled>0;
// Maintain independent readiness and progression state for each limb; achievements are stored separately.
const emptyLeg=()=>({paused:false,referralRequired:false,needsCheck:false,lastExposure:null,streak:0,readyDate:null,earlyDate:null,setupKey:null,best:null,noGain:0,proposal:null});
const invalidate=(l,reason)=>({...l,streak:0,readyDate:null,earlyDate:null,needsCheck:true,proposal:null,reason});
// Comparability includes movement, limb, assistance, depth, equipment dimensions, free-leg position and tempo.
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
// Create adaptive state from the validated planner contract, not from an assumed workout template.
function create(profile){
 const p=E.buildPlan(profile);if(!p.ok)return err(p.errors.join("; "));
 return ok({schemaVersion:1,profile:clone(profile),plan:p.plan,activeSession:null,history:[],legProgress:Object.fromEntries(sides.map(s=>[s,{...emptyLeg(),paused:profile.legs[s].pain||profile.legs[s].unsure,needsCheck:profile.legs[s].pain||profile.legs[s].unsure,referralRequired:profile.legs[s].pain||profile.legs[s].unsure}])),safetyEvents:[],planChanges:[],reviewEvents:[],review:{primarySince:null,foundationSince:null,lightSince:null},dailyChecks:[],achievements:{left:null,right:null}});
}
function currentDate(st,date){const d=dateNumber(date);if(d===null||d<0)return false;const all=[...st.history.map(h=>h.date),...st.dailyChecks.map(h=>h.date),...(st.safetyEvents||[]).map(h=>h.date),...(st.planChanges||[]).map(h=>h.date),...(st.reviewEvents||[]).map(h=>h.date),...(st.activeSession?[st.activeSession.date]:[])];return all.every(x=>dateNumber(x)!==null&&dateNumber(x)<=d);}
function pause(st,s,reason){st.legProgress[s]={...invalidate(st.legProgress[s],reason),paused:true,referralRequired:true};}
function safetyEvent(n,date,affected,level,reason){
 // Urgent and emergency concerns cannot be inferred to affect only one limb.
 if(level==="urgent"||level==="emergency")affected=sides.slice();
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
// Return after a referral is explicit and conditional on current safety and healthcare advice; it is not automatic clearance.
function resumeAfterReferral(st,date,side,confirmation,status){
 if(st.activeSession||!currentDate(st,date)||!sides.includes(side))return err("Finish the active workout first or select a valid side/date.");
 const l=st.legProgress[side];if(!l.referralRequired||!l.paused)return err("No active referral pause on this side.");
 if(!obj(confirmation)||confirmation.consultedProfessional!==true||confirmation.returnConsistentWithAdvice!==true||confirmation.explicitChoice!==true||!safe(status)||status.safeSupported!==true)return err("Contact a healthcare professional and confirm your return is consistent with their advice before resuming.");
 const n=clone(st);
 n.safetyEvents.push({id:date+"|safety|"+(n.safetyEvents.length+1),date,sides:[side],level:"return-confirmed",reason:"participant-confirmation"});
 n.legProgress[side]={...invalidate(l,"return-after-referral"),paused:false,referralRequired:false,needsCheck:true,best:null,noGain:0,setupKey:null};
 return ok(n,{requiresReduced:true,requiresPlanReview:!n.plan.sessions.some(q=>q.sets.some(r=>r.kind==="skill"&&r.side===side))});
}
function symptomToday(st,date){return st.safetyEvents.some(e=>e.date===date&&["referral","urgent","emergency"].includes(e.level));}
// Count reserved checks by date and limb, including pending attempts, rather than only successful results.
function checkCount(st,date,side){const today=st.dailyChecks.filter(x=>x.date===date);return {total:today.length,side:today.filter(x=>x.side===side).length};}
function checkAllowed(st,date,side){const c=checkCount(st,date,side);return c.total<3&&c.side<2;}
// Reserve a unique check identity and bind a training check to the active session and assigned slot.
function reserve(n,date,side,mode,slotId=null){
 const item={id:date+"|check|"+(checkCount(n,date,side).total+1),date,side,mode,slotId,sessionId:n.activeSession?.id||null,status:"pending",outcome:null,criteria:null};
 n.dailyChecks.push(item);return item;
}
// Opening a session must re-evaluate current safety, schedule, workload and prior exposure; a plan is not proof of attendance.
function begin(st,date,sessionId,status,{confirmReduced=false}={}){
 if(st.activeSession)return err("Finish or leave the current workout first.");
 if(st.dailyChecks.some(c=>c.status==="pending"))return err("Resolve the open formal check before starting a workout.");
 if(!currentDate(st,date))return err("Invalid or earlier local date.");
 if(st.history.some(h=>h.date===date))return err("A personal workout is already recorded for this date.");
 const template=st.plan.sessions.find(x=>x.id===sessionId);
 if(!template||template.day!==weekday(date))return err("Select a workout scheduled for this day; changes need a revised plan.");
 if(!obj(status)||!sides.every(s=>observed(status[s])))return err("Current safety and recovery status is required on each side.");
 const n=clone(st), newSymptoms=sides.filter(s=>symptom(status[s]));
 if(newSymptoms.length){const level=newSymptoms.some(s=>status[s].emergency)?"emergency":newSymptoms.some(s=>status[s].urgent)?"urgent":"referral";safetyEvent(n,date,newSymptoms,level,"pre-workout");return ok(n,{started:false,stopped:true,referralRequired:true,guidance:SAFETY_COPY[level]});}
 if(symptomToday(n,date))return ok(n,{started:false,stopped:true,guidance:SAFETY_COPY.referral});
 if(sides.some(s=>n.legProgress[s].voluntaryPause))return ok(n,{started:false,reason:"Your routine is paused. Confirm when you are ready to return."});
 const affected=sides.filter(s=>n.legProgress[s].paused||n.legProgress[s].referralRequired);
 // Urgent/emergency events remain broad holds until return confirmation covers the affected limbs.
 const broadHold=n.safetyEvents.some((e,i)=>["urgent","emergency"].includes(e.level)&&sides.some(s=>!n.safetyEvents.slice(i+1).some(r=>r.level==="return-confirmed"&&r.sides.includes(s))));
 if(broadHold)return ok(n,{started:false,stopped:true,referralRequired:true,guidance:"Resolve the urgent or emergency safety concern with an appropriate healthcare professional before returning to any practice."});
 for(const s of sides){
  if(!safe(status[s]))n.legProgress[s]=invalidate(n.legProgress[s],"recovery-or-exit");
 }
 // A workout must not involve a paused opposite leg unless a separately verified
 // supported route can be entered/exited without that leg; no bilateral fallback.
 let rows=template.sets.filter(r=>{
  if(sides.some(s=>involves(r,s)&&(!safe(status[s])||n.legProgress[s].paused||n.legProgress[s].referralRequired)))return false;
  if(affected.length&&!(r.side!=="both"&&["supported-partial","modified-free"].includes(r.exercise)&&status[r.side].safeWithOtherPaused===true))return false;
  return true;
 });
 // Revisions and skipped dates cannot create back-to-back demanding exposures.
 const yesterday=st.history.some(h=>dateNumber(date)-dateNumber(h.date)===1&&h.sets.some(r=>E.demand(r)&&h.records.some(x=>x.setId===r.id&&x.attempted>0)));
 if(yesterday)rows=rows.filter(r=>!E.demand(r));
 // Current weekly allocation and actual existing-day schedule remain authoritative.
 const monday=dateNumber(date)-weekday(date),weekHistory=st.history.filter(h=>dateNumber(h.date)>=monday&&dateNumber(h.date)<monday+7);
 for(const side of sides){const past=weekHistory.reduce((n,h)=>n+h.sets.filter(r=>E.demand(r)&&involves(r,side)&&h.records.some(x=>x.setId===r.id&&x.attempted>0)).length,0);
  let room=Math.max(0,8-past);rows=rows.filter(r=>!E.demand(r)||!involves(r,side)||room-->0);}
 // Count actual demanding exposures from recorded attempts, including interrupted sessions.
 const demandingDates=new Set(weekHistory.filter(h=>h.sets.some(r=>E.demand(r)&&h.records.some(x=>x.setId===r.id&&x.attempted>0))).map(h=>h.date));
 if(demandingDates.size>=2)rows=rows.filter(r=>!E.demand(r));
 // Recheck eligibility is limb-specific after a gap or invalidated setup/readiness state.
 const reduced=sides.filter(s=>rows.some(r=>r.kind==="skill"&&involves(r,s))&&(n.legProgress[s].needsCheck||n.legProgress[s].lastExposure!==null&&dateNumber(date)-dateNumber(n.legProgress[s].lastExposure)>=14));
 for(const s of reduced)n.legProgress[s]=invalidate(n.legProgress[s],"return-check");
 if(reduced.length&&!confirmReduced)return ok(n,{started:false,requiresReduced:reduced});
 let setRows=rows;
 if(reduced.length){
  // A fresh reduced check uses one existing skill slot, not extra work.
  const used=new Set();
  setRows=rows.flatMap(r=>{if(!reduced.some(s=>involves(r,s)))return [r];if(r.kind!=="skill"||r.side==="both"||used.has(r.side)||!n.profile.equipment.support||status[r.side].safeSupported!==true)return [];used.add(r.side);
    const reset={...r};delete reset.confirmedSetup;return [{...reset,exercise:"supported-partial",unit:"reps",target:Math.min(3,r.target),tempoSeconds:3,referenceStatus:"draft-unapproved",reason:"Recheck comfortable control with hand support.",setup:{...r.setup,exercise:"supported-partial",support:true,seat:false,wedge:false,weight:false,depth:"comfortable controlled range",tempoSeconds:3}}];});
 }
 if(!setRows.length)return ok(n,{started:false,reason:"No safe prescribed work today."});
 // Removed slots shown are only those actually retained. Bilateral unused capacity
 // requires original explicit permission; otherwise withhold the remaining row.
 const pool=n.profile.existingSets;
 let changed=true;
 while(changed){changed=false;for(const r of template.removed){if(r.side!=="both")continue;const actual=sides.filter(s=>setRows.some(x=>x.replacementIds.includes(r.id)&&involves(x,s)));const source=pool.find(x=>x.id===r.id);if(actual.length===1&&source?.allowUnusedOpposite!==true){setRows=setRows.filter(x=>!x.replacementIds.includes(r.id));changed=true;}}}
 setRows=setRows.filter(r=>r.kind!=="control"||setRows.some(x=>E.demand(x)&&involves(x,r.forWorkingSide||r.side)));
 if(!setRows.length)return ok(n,{started:false,reason:"No confirmed replacement sets remain."});
 const removed=template.removed.flatMap(r=>{const allocated=sides.filter(s=>setRows.some(x=>x.replacementIds.includes(r.id)&&involves(x,s)));return allocated.length?[{...r,allocated,unused:r.side==="both"?sides.filter(s=>!allocated.includes(s)):[]}]:[];});
 const kind=setRows.some(r=>r.kind==="skill")?"primary":setRows.some(r=>r.kind==="foundation")?"foundation":"light";
 n.activeSession={id:date+"|"+template.id,date,templateId:template.id,kind,sets:clone(setRows),removed,records:[],status:clone(status),reduced:reduced.filter(s=>setRows.some(r=>r.kind==="skill"&&r.side===s)),interrupted:false};
 if(n.activeSession.reduced.some(s=>!checkAllowed(n,date,s))||checkCount(n,date,"left").total+n.activeSession.reduced.length>3){n.activeSession=null;return ok(n,{started:false,reason:"Daily check limit reached; choose another day."});}
 for(const s of n.activeSession.reduced){const row=n.activeSession.sets.find(r=>r.kind==="skill"&&r.side===s);reserve(n,date,s,"reduced-return",row.id);}
 return ok(n,{started:true});
}
function logSet(st,input){
 const a=st.activeSession;
 if(!a||!obj(input))return err("No active workout or invalid set.");
 // Bind actual performance to an existing prescribed set; arbitrary rows cannot earn progression credit.
 const row=a.sets.find(r=>r.id===input.setId);
 if(!row)return err("Unknown set.");
 if(typeof input.pain!=="boolean"||typeof input.unsure!=="boolean")return err("Report current pain or uncertainty.");
 // Safety feedback is immediate even if other fields are missing.
 if(symptom(input)){const n=clone(st),level=input.emergency===true?"emergency":input.urgent===true?"urgent":"referral";safetyEvent(n,a.date,sides.filter(s=>involves(row,s)),level,"during-workout");n.activeSession.safetyEvent.setId=row.id;return ok(n,{stopped:true,referralRequired:true,guidance:SAFETY_COPY[level]});}
 if(a.interrupted)return err("Workout stopped. Save the work already recorded.");
 // Prevent duplicate set records, while the earlier safety path still accepts new symptom reports.
 if(a.records.some(r=>r.setId===row.id))return err("Set already recorded.");
 if(st.dailyChecks.some(c=>c.sessionId===a.id&&c.status==="pending"&&["training-attempt","comparison"].includes(c.mode)))return err("Record the result of your open check first.");
 if(sides.some(s=>involves(row,s)&&st.legProgress[s].paused))return err("Affected leg is paused.");
 if(st.dailyChecks.some(c=>c.date===a.date&&c.mode==="training-attempt"&&c.side===row.side&&c.status==="recorded"&&c.outcome!=="met")&&E.demand(row)&&!row.afterFailedCheck)return err("Use the confirmed easier option or save the remaining work as incomplete.");
 // A confirmed setup is part of the prescription contract; changed setups require review rather than silent equivalence.
 if(row.confirmedSetup&&(!obj(input.setup)||key(input.setup)!==key(row.confirmedSetup)))return err("Record the confirmed setup, or stop and review the changed movement.");
 // Attempted and controlled counts are bounded by the assigned target and must agree with the qualitative report.
 if(!int(input.attempted,0,row.target)||!int(input.controlled,0,input.attempted)||!["easy","controlled","early-loss","late-loss","unable"].includes(input.quality)||!validSetup(input.setup,row))return err("Enter actual performance and the setup used.");
 if(["easy","controlled"].includes(input.quality)&&input.controlled!==input.attempted||input.quality==="unable"&&input.controlled!==0)return err("Conflicting rep and technique report.");
 const flags=["full","minimal","flat","clear","up","freeKneeStraight","safeExit"];
 if(input.readiness!==undefined&&(!obj(input.readiness)||!flags.every(k=>typeof input.readiness[k]==="boolean")))return err("Readiness observations are incomplete.");
 const n=clone(st);n.activeSession.records.push({setId:row.id,attempted:input.attempted,controlled:input.controlled,quality:input.quality,pain:false,unsure:false,setup:clone(input.setup),readiness:input.readiness?clone(input.readiness):null});return ok(n);
}
// Completion checks depend on the prescribed row type; formal attempts and ordinary practice use distinct evidence.
function completedRow(row,r){return r?.formalAttempt===true?r.safeRecorded===true:clean(r)&&r.controlled===row.target&&(row.kind!=="light"||r.quality==="easy");}
// Readiness requires actual full assisted practice with light touch, no added aids, and explicit technique/exit criteria.
function eligibleAssisted(row,r){return row.kind==="skill"&&row.exercise==="assisted-full"&&completedRow(row,r)&&r.setup.support==="light-touch"&&r.setup.wedgeCm===null&&r.setup.weightKg===null&&r.setup.seatCm===null&&r.setup.freeLeg==="near-straight"&&["full","minimal","flat","clear","up","freeKneeStraight","safeExit"].every(k=>r.readiness?.[k]===true);}
function finish(st,recovery,{savePartial=false,forceIncomplete=false}={}){
 const a=st.activeSession;if(!a)return err("No active workout.");
 if(!obj(recovery)||!sides.every(s=>observed(recovery[s])))return err("Report actual recovery and safety.");
 const n=clone(st), rec=Object.fromEntries(a.records.map(r=>[r.setId,r]));
 const required=a.sets.filter(E.demand), applicable=required.length?required:a.sets.filter(r=>r.kind==="light");
 const postSymptoms=sides.filter(s=>symptom(recovery[s]));
 if(postSymptoms.length){const level=postSymptoms.some(s=>recovery[s].emergency)?"emergency":postSymptoms.some(s=>recovery[s].urgent)?"urgent":"referral";safetyEvent(n,a.date,postSymptoms,level,"post-workout");}
 const complete=!forceIncomplete&&!a.interrupted&&!postSymptoms.length&&applicable.length>0&&applicable.every(row=>completedRow(row,rec[row.id]))&&sides.filter(s=>applicable.some(r=>involves(r,s))).every(s=>safe(recovery[s]));
 if(!complete&&!savePartial&&!forceIncomplete&&!a.interrupted&&!postSymptoms.length)return err("Workout incomplete or recovery uncertain. Save as incomplete.");
 // A complete workout is distinct from a qualifying primary date and readiness.
 for(const c of n.dailyChecks.filter(c=>c.sessionId===a.id&&c.status==="pending")){
  c.status=c.mode==="reduced-return"&&complete&&completedRow(a.sets.find(r=>r.id===c.slotId),rec[c.slotId])?"recorded":"abandoned";
  c.outcome=c.status==="recorded"?"recheck-completed":"incomplete";
 }
 // Only a complete, unreduced primary skill date earns primary-review credit, once per day.
 const qualifies=complete&&a.kind==="primary"&&a.reduced.length===0&&required.some(r=>r.kind==="skill")&&!n.history.some(h=>h.date===a.date&&h.qualified);
 const history={id:a.id,date:a.date,kind:a.kind,complete,qualified:qualifies,sets:clone(a.sets),removed:clone(a.removed),records:clone(a.records),recovery:clone(recovery),reduced:clone(a.reduced),safetyEvent:n.activeSession.safetyEvent||null,checkIds:n.dailyChecks.filter(c=>c.sessionId===a.id).map(c=>c.id)};
 for(const s of sides){
  let l=n.legProgress[s], rows=required.filter(r=>r.kind==="skill"&&r.side===s);
  if(postSymptoms.includes(s)){continue;}
  if(!rows.length)continue;
  if(!safe(recovery[s])||a.interrupted||!rows.every(r=>completedRow(r,rec[r.id]))||!complete){
   let next=invalidate(l,"incomplete-or-recovery");
   // A specific control-loss report can justify an easier option, not automatic progression.
   if(safe(recovery[s])&&!a.interrupted&&!postSymptoms.length&&rows.some(r=>["early-loss","late-loss","unable"].includes(rec[r.id]?.quality)))next.proposal={type:"offer-easier",reason:"Use a smaller movement or fewer controlled reps.",exercise:rows[0].exercise};
   n.legProgress[s]=next;continue;
  }
  if(rows.some(r=>rec[r.id]?.formalAttempt)){n.legProgress[s]={...invalidate(l,"attempt-recorded"),needsCheck:false,lastExposure:a.date,best:null,noGain:0,setupKey:null};continue;}
  if(a.reduced.includes(s)){n.legProgress[s]={...invalidate(l,"reduced-return"),needsCheck:false,lastExposure:a.date,best:null,noGain:0,setupKey:null};continue;}
  if(rows.some(r=>r.comparisonCheckId)){n.legProgress[s]={...invalidate(l,"comparison-recorded"),needsCheck:false,lastExposure:a.date,best:null,noGain:0,setupKey:null};continue;}
  // Multiple actual setups within a limb's session invalidate comparison and readiness accumulation.
  const keys=rows.map(r=>key(rec[r.id].setup));
  const comparable=keys.every(k=>k===keys[0]);
  if(!comparable){n.legProgress[s]={...invalidate(l,"mixed-setups"),lastExposure:a.date};continue;}
  const same=l.setupKey===keys[0], actual=rows.reduce((sum,r)=>sum+rec[r.id].controlled,0);
  // Compare like slot counts; do not infer improvement from extra set opportunities.
  const comparison=same&&l.best&&l.best.count===rows.length;
  const improved=comparison&&actual>l.best.total;
  const noGain=comparison?(improved?0:l.noGain+1):0;
  const best={count:rows.length,total:comparison?Math.max(actual,l.best.total):actual};
  // Readiness credit carries across comparable exposures only within the stated gap and without a recheck requirement.
  const consecutive=same&&l.lastExposure!==null&&dateNumber(a.date)-dateNumber(l.lastExposure)<14&&!l.needsCheck;
  const eligible=rows.every(r=>eligibleAssisted(r,rec[r.id]));
  const streak=eligible?(consecutive?l.streak+1:1):0;
  // Offer review or one small change; proposals do not directly rewrite the prescribed plan.
  let proposal=null;
  if(noGain>=3)proposal={type:"review",reason:"Review what is limiting the movement."};
  else if(rows.every(r=>rec[r.id].quality==="easy"))proposal={type:"choose-one-change",reason:"The current setup is comfortable; keep it or try one small change."};
  else if(rows.every(r=>r.unit==="reps")&&rows.some(r=>r.target<5)&&rows.every(r=>r.exercise!=="pistol")){const r=rows.slice().sort((x,y)=>x.target-y.target)[0];proposal={type:"offer-rep",exercise:r.exercise,round:r.round,target:r.target+1,setupKey:keys[0],reason:"Offer one more controlled rep, or keep the current target."};}
  n.legProgress[s]={...l,needsCheck:false,lastExposure:a.date,setupKey:keys[0],best,noGain,streak,readyDate:streak>=2?a.date:null,earlyDate:eligible?a.date:null,proposal};
 }
 // Owner-approved milestone policy: an actual successful repetition can earn
 // recognition even when the rest of the workout is incomplete for unrelated
 // reasons. Require actual reserved-slot evidence and safe final status.
 // Stale/forced incomplete, interrupted, symptomatic or uncertain sessions
 // cannot generate a fresh achievement. Qualification remains independent.
 if(!forceIncomplete&&!a.interrupted&&!postSymptoms.length&&!symptomToday(n,a.date)&&sides.every(x=>safe(recovery[x])))for(const c of n.dailyChecks.filter(c=>c.sessionId===a.id&&c.mode==="training-attempt"&&c.status==="recorded"&&c.outcome==="met")){
  const actual=rec[c.slotId];
  if(!n.achievements[c.side]&&!n.legProgress[c.side].referralRequired&&actual?.formalAttempt===true&&actual.checkId===c.id&&actual.controlled===1&&actual.safeRecorded===true&&MILESTONE_FIELDS.every(k=>c.criteria?.[k]===true)&&sides.every(x=>safe(c.recovery?.[x])))n.achievements[c.side]={date:a.date,checkId:c.id,source:"training-attempt",selfRecorded:true};
 }
 n.history.push(history);n.activeSession=null;
 return ok(n,{record:history,review:reviewStatus(n)});
}
// Count distinct completed dates separately by session type; primary reviews additionally require qualification.
function reviewStatus(st){
 const count=(kind,since)=>new Set(st.history.filter(h=>h.kind===kind&&h.complete&&(kind!=="primary"||h.qualified)&&(!since||dateNumber(h.date)>dateNumber(since))).map(h=>h.date)).size;
 const primary=count("primary",st.review.primarySince),foundation=count("foundation",st.review.foundationSince),light=count("light",st.review.lightSince);
 return {primary,foundation,light,primaryDue:primary>=8,foundationDue:foundation>=3,lightDue:light>=3};
}
function readiness(st,side,date,status,setup,{early=false}={}){
 if(!sides.includes(side)||!currentDate(st,date)||!safe(status)||!obj(setup))return false;
 const l=st.legProgress[side],d=dateNumber(date),when=dateNumber(early?l.earlyDate:l.readyDate);
 return !l.paused&&!l.referralRequired&&!l.voluntaryPause&&!l.needsCheck&&!st.achievements[side]&&when!==null&&d-when>=0&&d-when<14&&dateNumber(l.lastExposure)!==null&&d-dateNumber(l.lastExposure)<14&&key(setup)===l.setupKey;
}

const MILESTONE_FIELDS=["standingStart","fullDepth","wholeFootPlanted","freeLegClear","freeKneeNearStraight","controlled","standingFinish","unassisted","levelGround","noBounce"];
function startAttempt(st,date,side,status,options={}){
 if(!sides.includes(side)||!currentDate(st,date)||!obj(status)||!sides.every(s=>observed(status[s])))return err("Current status, side and local date are required.");
 const symptoms=sides.filter(s=>symptom(status[s]));if(symptoms.length){const level=symptoms.some(s=>status[s].emergency)?"emergency":symptoms.some(s=>status[s].urgent)?"urgent":"referral";const n=clone(st);safetyEvent(n,date,symptoms,level,"before-check");return ok(n,{started:false,stopped:true,guidance:SAFETY_COPY[level]});}
 if(symptomToday(st,date)||!sides.every(s=>safe(status[s])&&!st.legProgress[s].paused&&!st.legProgress[s].referralRequired&&!st.legProgress[s].voluntaryPause)||!checkAllowed(st,date,side)||st.achievements[side]||options.explicitChoice!==true||options.prepared!==true||options.fixedSupportNearby!==true)return err("A fresh, safe check is not available right now.");
 if(st.dailyChecks.some(c=>c.status==="pending"&&c.mode!=="reduced-return"))return err("Record the open check before starting another.");
 if(st.dailyChecks.some(c=>c.date===date&&c.side===side&&["training-attempt","existing-ability"].includes(c.mode)&&c.status!=="pending"&&c.outcome!=="met"))return err("No further independent attempts on this side today.");
 const mode=options.mode;
 if(mode==="training-attempt"){
  const a=st.activeSession;
  if(!a||a.date!==date||a.interrupted||a.reduced.length||a.records.some(r=>!r.formalAttempt)||!readiness(st,side,date,status[side],options.setup,{early:options.early===true}))return err("Use a fresh eligible primary workout before demanding sets.");
  const row=a.sets.find(r=>r.id===options.slotId&&r.kind==="skill"&&r.side===side);
  if(!row||a.records.some(r=>r.setId===row.id)||st.dailyChecks.some(c=>c.sessionId===a.id&&c.slotId===row.id))return err("Choose an unused assigned skill slot.");
  const n=clone(st),check=reserve(n,date,side,mode,row.id);return ok(n,{started:true,check:clone(check)});
 }
 if(mode==="existing-ability"){
  if(st.activeSession||options.currentIndependentControl!==true||st.legProgress[side].needsCheck)return err("Use this check only if you currently control the independent movement.");
  const n=clone(st),check=reserve(n,date,side,mode);return ok(n,{started:true,check:clone(check)});
 }
 return err("Choose a valid independent check.");
}
function recordAttempt(st,checkId,input){
 const c=st.dailyChecks.find(x=>x.id===checkId);
 if(!c||c.status!=="pending"||!currentDate(st,c.date)||!["training-attempt","existing-ability"].includes(c.mode)||!obj(input)||!obj(input.status)||!sides.every(s=>observed(input.status[s])))return err("No matching open independent check or current status.");
 const n=clone(st),check=n.dailyChecks.find(x=>x.id===checkId),affected=sides.filter(s=>symptom(input.status[s]));
 if(affected.length){const level=affected.some(s=>input.status[s].emergency)?"emergency":affected.some(s=>input.status[s].urgent)?"urgent":"referral";safetyEvent(n,c.date,affected,level,"during-check");check.status="recorded";check.outcome="stopped";return ok(n,{stopped:true,guidance:SAFETY_COPY[level]});}
 if(symptomToday(n,c.date)||n.legProgress[c.side].paused||n.activeSession?.interrupted){check.status="abandoned";check.outcome="stopped";return ok(n,{award:false});}
 if(!["met","not-met","unsure","cancelled"].includes(input.outcome))return err("Report the actual result.");
 if(input.outcome==="met"&&(!obj(input.criteria)||!MILESTONE_FIELDS.every(k=>input.criteria[k]===true)))return err("Confirm each actual successful-repetition criterion; otherwise record practice or uncertainty.");
 const recovered=sides.every(s=>safe(input.status[s]));
 check.status="recorded";check.outcome=!recovered?"recovery-uncertain":input.outcome;
 check.criteria=input.outcome==="met"?Object.fromEntries(MILESTONE_FIELDS.map(k=>[k,input.criteria[k]])):null;
 check.recovery=Object.fromEntries(sides.map(s=>[s,{pain:input.status[s].pain,unsure:input.status[s].unsure,recovery:input.status[s].recovery,safeExit:input.status[s].safeExit}]));
 if(c.mode==="training-attempt"){
  const a=n.activeSession;if(!a||a.id!==c.sessionId||a.records.some(r=>r.setId===c.slotId))return err("The reserved workout slot is no longer available.");
  if(recovered&&input.outcome!=="cancelled")a.records.push({setId:c.slotId,formalAttempt:true,checkId:c.id,attempted:1,controlled:check.outcome==="met"?1:0,safeRecorded:true,pain:false,unsure:false,outcome:check.outcome});
  if(!recovered)a.interrupted=true;
  return ok(n,{award:false,recorded:true});
 }
 if(recovered&&check.outcome==="met"&&!n.achievements[c.side]){n.achievements[c.side]={date:c.date,checkId:c.id,source:"existing-ability",selfRecorded:true};n.legProgress[c.side]={...invalidate(n.legProgress[c.side],"achievement"),needsCheck:false};return ok(n,{award:true});}
 n.legProgress[c.side]=invalidate(n.legProgress[c.side],"check-not-met");return ok(n,{award:false,recorded:true});
}
function chooseEasierAfterAttempt(st,side,slotId,status,confirmed){
 const a=st.activeSession;
 if(!a||a.interrupted||confirmed!==true||!sides.includes(side)||!safe(status)||status.safeSupported!==true||!st.profile.equipment.support||st.legProgress[side].paused||symptomToday(st,a.date))return err("A safe confirmed easier practice option is required.");
 if(!st.dailyChecks.some(c=>c.sessionId===a.id&&c.side===side&&c.mode==="training-attempt"&&c.status==="recorded"&&["not-met","unsure"].includes(c.outcome)))return err("No failed independent check to adjust.");
 const row=a.sets.find(r=>r.id===slotId&&r.side===side&&r.kind==="skill");
 if(!row||a.records.some(r=>r.setId===slotId)||st.dailyChecks.some(c=>c.sessionId===a.id&&c.slotId===slotId))return err("Choose a remaining unused skill slot.");
 const n=clone(st),r=n.activeSession.sets.find(r=>r.id===slotId);
 delete r.confirmedSetup;Object.assign(r,{exercise:"supported-partial",unit:"reps",target:Math.min(3,r.target),tempoSeconds:3,afterFailedCheck:true,referenceStatus:"draft-unapproved",reason:"Use a comfortable smaller movement with hand help.",setup:{...r.setup,exercise:"supported-partial",support:true,seat:false,wedge:false,weight:false,depth:"comfortable controlled range",tempoSeconds:3}});
 return ok(n);
}


function canEdit(st,date){return currentDate(st,date)&&!st.activeSession&&!st.dailyChecks.some(c=>c.status==="pending");}
function planSummary(plan){return {weekly:clone(plan.weekly),sessions:plan.sessions.map(q=>({day:q.day,kind:q.kind,sets:q.sets.map(r=>({id:r.id,exercise:r.exercise,side:r.side,kind:r.kind,target:r.target,unit:r.unit,replacementIds:clone(r.replacementIds)})),duration:clone(q.duration),removed:clone(q.removed)}))};}
function refreshPlan(plan){
 plan.weekly=Object.fromEntries(sides.map(s=>[s,plan.sessions.flatMap(q=>q.sets).filter(r=>E.demand(r)&&involves(r,s)).length]));
 for(const q of plan.sessions)q.duration=E.estimate(q);
}
function proposalToken(st,side){return JSON.stringify([st.plan.id,st.planChanges.length,st.history.length,st.safetyEvents.length,st.legProgress[side].proposal,st.legProgress[side].setupKey]);}
function previewAdjustment(st,date,side,request,status){
 if(!sides.includes(side)||!canEdit(st,date)||!obj(request)||!safe(status)||symptomToday(st,date))return err("Finish the current activity and confirm current recovery before changing your routine.");
 const l=st.legProgress[side];
 if(l.paused||l.referralRequired||l.voluntaryPause)return err("Resolve the pause before changing affected training.");
 const q=clone(st.plan),p=l.proposal;
 const rows=q.sessions.flatMap(s=>s.sets).filter(r=>r.kind==="skill"&&r.side===side);
 if(!rows.length)return err("No assigned skill sets for this side.");
 const changes=[];
 if(request.kind==="rep"){
  if(l.needsCheck||!p||p.type!=="offer-rep"||request.target!==p.target||!int(p.target,2,5)||request.round!==p.round||request.exercise!==p.exercise||l.setupKey!==p.setupKey||l.lastExposure===null||dateNumber(date)-dateNumber(l.lastExposure)>=14)return err("A current matching repetition recommendation is required.");
  const targets=rows.filter(r=>r.exercise===p.exercise&&r.round===p.round&&r.unit==="reps"&&r.target+1===p.target);
  if(!targets.length)return err("The recommended set no longer matches this routine.");
  for(const r of targets){changes.push({id:r.id,from:r.target,to:p.target,exercise:r.exercise});r.target=p.target;}
 }else if(request.kind==="easier"){
  if(!p||p.type!=="offer-easier"||status.safeSupported!==true||!st.profile.equipment.support)return err("Confirm a suitable supported option after the control-loss report.");
  for(const r of rows){
   const target=Math.max(1,Math.min(3,r.unit==="reps"?r.target-1:3));
   changes.push({id:r.id,from:r.exercise,to:"supported-partial",previousTarget:r.target,target});
   delete r.confirmedSetup;Object.assign(r,{exercise:"supported-partial",unit:"reps",target,tempoSeconds:3,referenceStatus:"draft-unapproved",reason:"Use a smaller controlled movement with sturdy hand support.",setup:{exercise:"supported-partial",side,support:true,seat:false,wedge:false,weight:false,depth:"comfortable controlled range",freeLeg:"as instructed",tempoSeconds:3}});
  }
  q.routes[side]="supported-partial";
 }else return err("Choose a supported recommendation; harder physical changes require a separately verified comparison.");
 refreshPlan(q);
 if(!sides.every(s=>q.weekly[s]===st.plan.weekly[s]))return err("A recommendation cannot add challenging sets.");
 return {ok:true,token:JSON.stringify([proposalToken(st,side),date,request,planSummary(q)]),side,kind:request.kind,changes,before:planSummary(st.plan),after:planSummary(q),candidate:q};
}
function applyAdjustment(st,date,side,request,status,confirmation){
 if(!obj(confirmation)||confirmation.explicitChoice!==true)return err("Review and confirm the proposed adjustment first.");
 const preview=previewAdjustment(st,date,side,request,status);
 if(!preview.ok||confirmation.token!==preview.token)return err("The recommendation changed. Review the current proposal again.");
 const n=clone(st);n.plan=preview.candidate;
 n.planChanges.push({id:date+"|change|"+(n.planChanges.length+1),date,side,kind:request.kind,changes:preview.changes});
 if(request.kind==="easier")n.legProgress[side]={...invalidate(n.legProgress[side],"easier-setup"),best:null,noGain:0,setupKey:null};
 else n.legProgress[side].proposal=null;
 return ok(n);
}
function acknowledgeReview(st,date,kind,choice,confirmed){
 if(!canEdit(st,date)||confirmed!==true||!["primary","foundation","light"].includes(kind)||!["repeat","request-adjustment","pause"].includes(choice))return err("Choose and confirm a review outcome after finishing the current activity.");
 // A check-in can be requested before the count is due, but cannot clear safety,
 // award a milestone, or mark a session complete. Pause is a voluntary pause.
 const n=clone(st),count=reviewStatus(st)[kind];
 n.review[kind+"Since"]=date;
 n.reviewEvents.push({id:date+"|review|"+(n.reviewEvents.length+1),date,kind,choice,count});
 if(choice==="pause")for(const side of sides)n.legProgress[side]={...invalidate(n.legProgress[side],"voluntary-pause"),voluntaryPause:true};
 return ok(n,{review:reviewStatus(n)});
}
function resumeVoluntary(st,date,status,confirmed){
 if(!canEdit(st,date)||confirmed!==true||!obj(status)||!sides.every(s=>safe(status[s]))||symptomToday(st,date)||sides.some(s=>st.legProgress[s].referralRequired||st.legProgress[s].paused))return err("Confirm current safe status; a healthcare referral must be resolved separately.");
 const n=clone(st);
 if(!sides.some(s=>n.legProgress[s].voluntaryPause))return err("No voluntary pause to resume.");
 for(const s of sides)if(n.legProgress[s].voluntaryPause)n.legProgress[s]={...invalidate(n.legProgress[s],"voluntary-return"),voluntaryPause:false};
 n.planChanges.push({id:date+"|change|"+(n.planChanges.length+1),date,kind:"voluntary-return"});
 return ok(n,{requiresReduced:true});
}
function previewSchedule(st,date,request){
 if(!canEdit(st,date)||!obj(request)||symptomToday(st,date)||sides.some(s=>st.legProgress[s].referralRequired||st.legProgress[s].paused||st.legProgress[s].voluntaryPause))return err("Finish the current activity and resolve any safety pause before changing your schedule.");
 const keys=["availableDays","frequency","existingDays","existingSets","load","mode"];
 if(Object.keys(request).some(k=>!keys.includes(k)))return err("Only schedule and existing-work changes belong here.");
 const p={...clone(st.profile),...clone(request)};
 // Re-evaluate existing set identities and allocations through the actual generator.
 const result=E.buildPlan(p);if(!result.ok)return err(result.errors.join("; "));
 // Preserve previously confirmed exercise and rep choices by side and round
 // wherever the same route/slot remains. New allocations require fresh recheck.
 const q=result.plan;
 for(const s of sides){
  const previous=st.plan.sessions.flatMap(x=>x.sets).filter(r=>r.kind==="skill"&&r.side===s);
  for(const r of q.sessions.flatMap(x=>x.sets).filter(r=>r.kind==="skill"&&r.side===s)){
   const prior=previous.find(x=>x.round===r.round)||previous[0];
   if(prior){for(const k of ["exercise","unit","target","tempoSeconds","referenceStatus","reason","setup"])r[k]=clone(prior[k]);if(prior.confirmedSetup)r.confirmedSetup=clone(prior.confirmedSetup);q.routes[s]=prior.exercise;}
  }
 }
 refreshPlan(q);
 const token=JSON.stringify([st.planChanges.length,st.history.length,st.safetyEvents.length,st.reviewEvents.length,st.profile,date,request,planSummary(q)]);
 return {ok:true,token,before:planSummary(st.plan),after:planSummary(q),candidate:q,profile:p};
}
function applySchedule(st,date,request,confirmation){
 const p=previewSchedule(st,date,request);
 if(!p.ok||!obj(confirmation)||confirmation.explicitChoice!==true||confirmation.token!==p.token)return err("Review the updated schedule and confirm the exact replacements.");
 const n=clone(st);n.profile=p.profile;n.plan=p.candidate;
 for(const s of sides)n.legProgress[s]={...invalidate(n.legProgress[s],"schedule-change"),best:null,noGain:0,setupKey:null};
 n.planChanges.push({id:date+"|change|"+(n.planChanges.length+1),date,kind:"schedule",before:p.before,after:p.after});
 return ok(n);
}


const SUPPORT_ORDER=["two-hands","one-hand","light-touch","none"];
const EDGES=Object.freeze({
 "supported-partial":["supported-partial","single-leg-box","assisted-full","modified-free","heel-elevated","slow-lowering","bottom-hold"],
 "single-leg-box":["single-leg-box","supported-partial"],
 "bottom-hold":["bottom-hold","bottom-stand","supported-partial"],
 "bottom-stand":["bottom-stand","assisted-full","supported-partial"],
 "slow-lowering":["slow-lowering","assisted-full","supported-partial"],
 "modified-free":["modified-free","supported-partial","assisted-full"],
 "heel-elevated":["heel-elevated","supported-partial"],
 "counterbalance":["counterbalance","supported-partial"],
 "assisted-full":["assisted-full","supported-partial"],
 "pistol":["supported-partial"]
});
function changeKeys(a,b){return ["exercise","support","depth","seatCm","wedgeCm","weightKg","freeLeg","tempoSeconds"].filter(k=>a[k]!==b[k]);}
function candidateRow(row,setup,target){
 const ex=E.EX[setup.exercise];
 if(!ex||ex.kind!=="skill"||setup.exercise==="pistol")return null;
 const unit=ex.hold?"seconds":"reps",tempo=setup.exercise==="slow-lowering"?5:3;
 if(!int(target,1,unit==="seconds"?10:3)||unit==="seconds"&&target<5)return null;
 const r={...row,exercise:setup.exercise,unit,target,tempoSeconds:tempo,reason:ex.reason,referenceStatus:"draft-unapproved",setup:clone(setup),confirmedSetup:clone(setup)};
 return validSetup(setup,r)?r:null;
}
function comparisonOption(st,side,row,request){
 const l=st.legProgress[side],a=st.activeSession;
 if(!obj(request)||request.smallChange!==true||request.safeEntryExit!==true||request.safeCandidate!==true||!obj(request.setup)||request.setup.side!==side||!Array.isArray(EDGES[row.exercise])||!EDGES[row.exercise].includes(request.setup.exercise))return null;
 const prior=st.history.flatMap(h=>h.complete&&h.qualified?h.records:[]).filter(r=>r.setup?.side===side&&r.setup.exercise===row.exercise&&clean(r)).at(-1);
 if(!prior||l.setupKey!==key(prior.setup)||l.lastExposure===null||dateNumber(a.date)-dateNumber(l.lastExposure)>=14)return null;
 const c=candidateRow(row,request.setup,request.target);if(!c)return null;
 const ex=E.EX[c.exercise];
 if(["support","seat","wedge","weight","wall"].some(k=>ex[k]&&!st.profile.equipment[k]))return null;
 const diff=changeKeys(prior.setup,request.setup);
 if(!diff.length)return null;
 // One physical variable at a time within the same exercise.
 if(prior.setup.exercise===request.setup.exercise){
  if(diff.length!==1||!["support","depth","seatCm","wedgeCm","weightKg","freeLeg"].includes(diff[0]))return null;
  if(diff[0]==="support"&&Math.abs(SUPPORT_ORDER.indexOf(prior.setup.support)-SUPPORT_ORDER.indexOf(request.setup.support))!==1)return null;
 }else{
  // A named route substitution changes the movement as one coaching choice.
  // Keep depth and assistance unchanged unless intrinsic to that route.
  const allowed=["exercise","seatCm","wedgeCm","weightKg","tempoSeconds"];
  if(c.exercise==="modified-free"||row.exercise==="modified-free")allowed.push("freeLeg");
  if(c.exercise==="supported-partial"||c.exercise==="assisted-full"||c.exercise==="bottom-hold"||c.exercise==="bottom-stand")allowed.push("depth");
  if(row.exercise==="counterbalance"&&c.exercise==="supported-partial")allowed.push("support");
  if(diff.some(k=>!allowed.includes(k)))return null;
 }
 // All comparison routes retain a safe support available nearby. Special
 // positions require explicitly demonstrated safe entry, exit and setup.
 if(!st.profile.equipment.support||request.safeFixedSupport!==true)return null;
 if(["bottom-hold","bottom-stand","slow-lowering"].includes(c.exercise)&&request.safeTwoFootExit!==true)return null;
 if(c.exercise==="assisted-full"&&request.fullRangeControlled!==true)return null;
 if(c.exercise==="counterbalance"&&request.safeWithoutSupport!==true)return null;
 if(c.exercise==="heel-elevated"&&request.secureWedge!==true)return null;
 if(c.exercise==="single-leg-box"&&request.stableSeat!==true)return null;
 return {row:c,baseline:clone(prior.setup)};
}
function startComparison(st,date,side,status,request){
 const a=st.activeSession;
 if(!sides.includes(side)||!a||a.date!==date||!currentDate(st,date)||!obj(status)||!sides.every(s=>observed(status[s])))return err("Start an assigned workout and confirm current status.");
 const affected=sides.filter(s=>symptom(status[s]));if(affected.length)return reportSafety(st,date,affected,{pain:affected.some(s=>status[s].pain),unsure:affected.some(s=>status[s].unsure),urgent:affected.some(s=>status[s].urgent),emergency:affected.some(s=>status[s].emergency)});
 if(a.interrupted||a.reduced.length||symptomToday(st,date)||!sides.every(s=>safe(status[s])&&!st.legProgress[s].paused&&!st.legProgress[s].referralRequired&&!st.legProgress[s].voluntaryPause&&!st.legProgress[s].needsCheck)||!checkAllowed(st,date,side)||a.records.length||st.dailyChecks.some(c=>c.date===date&&c.status==="pending")||st.dailyChecks.some(c=>c.date===date&&c.side===side&&c.outcome!=="met"&&c.outcome!=="comparison-completed"))return err("A fresh comparison before demanding work is required.");
 if(!obj(request)||request.explicitChoice!==true||request.prepared!==true)return err("Choose and prepare for the optional comparison.");
 const row=a.sets.find(r=>r.id===request.slotId&&r.kind==="skill"&&r.side===side);
 if(status[side].safeSupported!==true||!row||st.dailyChecks.some(c=>c.sessionId===a.id&&c.slotId===row.id))return err("Choose an unused assigned skill set.");
 const candidate=comparisonOption(st,side,row,request);if(!candidate)return err("Use a smaller supported change with a verified safe setup.");
 const n=clone(st),c=reserve(n,date,side,"comparison",row.id);
 c.baseline=candidate.baseline;c.candidate=clone(candidate.row.confirmedSetup);c.target=candidate.row.target;c.originalExercise=row.exercise;c.planVersion=st.planChanges.length;
 const i=n.activeSession.sets.findIndex(r=>r.id===row.id);
 n.activeSession.sets[i]={...candidate.row,comparisonCheckId:c.id};
 return ok(n,{started:true,check:clone(c)});
}
function recordComparison(st,checkId,input,status){
 const c=st.dailyChecks.find(x=>x.id===checkId),a=st.activeSession;
 if(!c||c.mode!=="comparison"||c.status!=="pending"||!a||a.id!==c.sessionId||!obj(status)||!sides.every(s=>observed(status[s])))return err("No open comparison or current status.");
 const affected=sides.filter(s=>symptom(status[s]));if(affected.length)return reportSafety(st,c.date,affected,{pain:affected.some(s=>status[s].pain),unsure:affected.some(s=>status[s].unsure),urgent:affected.some(s=>status[s].urgent),emergency:affected.some(s=>status[s].emergency)});
 if(symptom(input))return reportSafety(st,c.date,[c.side],input);
 if(a.interrupted||!sides.every(s=>safe(status[s])))return err("Stop the comparison and save an incomplete workout if recovery is uncertain.");
 const row=a.sets.find(r=>r.id===c.slotId);
 if(!row||!obj(input)||input.setId!==row.id||!obj(input.setup)||key(input.setup)!==key(c.candidate))return err("Record the actual comparison using its confirmed setup.");
 const n=clone(st),check=n.dailyChecks.find(x=>x.id===checkId);
 // Closing the pending entry lets the normal actual-set validator run.
 check.status="recorded";check.outcome="comparison-incomplete";
 const q=logSet(n,input);if(!q.ok)return q;
 const record=q.state.activeSession.records.find(x=>x.setId===row.id),saved=q.state.dailyChecks.find(x=>x.id===checkId);
 if(q.stopped){saved.outcome="stopped";return q;}
 saved.outcome=completedRow(row,record)?"comparison-completed":"comparison-incomplete";
 return ok(q.state,{recorded:true,comparisonCompleted:saved.outcome==="comparison-completed"});
}
function previewTransition(st,date,side,checkId,status){
 if(!canEdit(st,date)||!sides.includes(side)||!safe(status)||symptomToday(st,date)||st.legProgress[side].paused||st.legProgress[side].referralRequired||st.legProgress[side].voluntaryPause||st.legProgress[side].needsCheck)return err("Resolve current safety and recovery before changing the routine.");
 const c=st.dailyChecks.find(x=>x.id===checkId&&x.mode==="comparison"&&x.side===side&&x.status==="recorded"&&x.outcome==="comparison-completed");
 const h=c&&st.history.find(x=>x.id===c.sessionId&&x.complete&&x.qualified&&!x.safetyEvent);
 if(!c||!h||c.planVersion!==st.planChanges.length||dateNumber(date)-dateNumber(c.date)>=14||st.history.at(-1)?.id!==h.id)return err("Use a recent completed comparison from your current routine.");
 const plan=clone(st.plan),rows=plan.sessions.flatMap(s=>s.sets).filter(r=>r.kind==="skill"&&r.side===side&&r.exercise===c.originalExercise);
 if(!rows.length)return err("No matching assigned sets.");
 const changes=[];
 for(const r of rows){const candidate=candidateRow(r,c.candidate,c.target);if(!candidate)return err("Comparison setup no longer matches.");changes.push({id:r.id,from:r.exercise,to:candidate.exercise,target:candidate.target,setup:candidate.confirmedSetup});Object.assign(r,candidate);}
 plan.routes[side]=c.candidate.exercise;refreshPlan(plan);
 if(!sides.every(s=>plan.weekly[s]===st.plan.weekly[s]))return err("No extra sets may be added.");
 const token=JSON.stringify([date,side,checkId,st.planChanges.length,st.history.length,st.safetyEvents.length,changes]);
 return {ok:true,token,before:planSummary(st.plan),after:planSummary(plan),changes,candidate:plan};
}
function applyTransition(st,date,side,checkId,status,confirm){
 const p=previewTransition(st,date,side,checkId,status);if(!p.ok||!obj(confirm)||confirm.explicitChoice!==true||confirm.token!==p.token)return err("Review and confirm the exact comparison change.");
 const n=clone(st);n.plan=p.candidate;n.planChanges.push({id:date+"|change|"+(n.planChanges.length+1),date,kind:"comparison-transition",side,checkId,changes:p.changes});
 n.legProgress[side]={...invalidate(n.legProgress[side],"comparison-transition"),needsCheck:false,best:null,noGain:0,setupKey:null};
 return ok(n);
}


function abandonCheck(st,date,checkId,confirmed){
 if(!currentDate(st,date)||confirmed!==true)return err("Confirm the date and leave the check without a result.");
 const c=st.dailyChecks.find(x=>x.id===checkId&&x.status==="pending");
 if(!c)return err("No open check.");
 const n=clone(st),q=n.dailyChecks.find(x=>x.id===checkId);
 q.status="abandoned";q.outcome="incomplete";
 n.legProgress[c.side]=invalidate(n.legProgress[c.side],"unfinished-check");
 if(n.activeSession&&n.activeSession.id===q.sessionId)n.activeSession.interrupted=true;
 n.planChanges.push({id:date+"|change|"+(n.planChanges.length+1),date,kind:"abandoned-check",checkId});
 return ok(n);
}
function previewReassessment(st,date,profile,status){
 if(!canEdit(st,date)||!obj(profile)||profile.id!==st.profile.id||!obj(status)||!sides.every(x=>safe(status[x]))||symptomToday(st,date)||sides.some(x=>st.legProgress[x].paused||st.legProgress[x].referralRequired||st.legProgress[x].voluntaryPause))return err("Resolve any pause and confirm current recovery before updating your starting point.");
 if(!obj(profile.legs)||!sides.every(x=>profile.legs[x]?.pain===false&&profile.legs[x]?.unsure===false))return err("Report pain or uncertainty using the safety pathway.");
 const result=E.buildPlan(profile);if(!result.ok)return err(result.errors.join("; "));
 const p=result.plan;refreshPlan(p);
 const token=JSON.stringify([date,st.planChanges.length,st.history.length,st.safetyEvents.length,st.reviewEvents.length,profile,planSummary(p)]);
 return {ok:true,token,before:planSummary(st.plan),after:planSummary(p),candidate:p,profile:clone(profile)};
}
function applyReassessment(st,date,profile,status,confirm){
 const p=previewReassessment(st,date,profile,status);if(!p.ok||!obj(confirm)||confirm.explicitChoice!==true||confirm.token!==p.token)return err("Review and confirm the updated starting point.");
 const n=clone(st);n.profile=p.profile;n.plan=p.candidate;
 for(const x of sides)n.legProgress[x]={...invalidate(n.legProgress[x],"reassessment"),best:null,noGain:0,setupKey:null};
 n.planChanges.push({id:date+"|change|"+(n.planChanges.length+1),date,kind:"reassessment",before:p.before,after:p.after});return ok(n);
}
function startMicro(st,date,status,confirmed){
 if(!canEdit(st,date)||confirmed!==true||!obj(status)||!sides.every(x=>safe(status[x])&&!st.legProgress[x].paused&&!st.legProgress[x].referralRequired&&!st.legProgress[x].voluntaryPause&&!st.legProgress[x].needsCheck)||symptomToday(st,date)||st.profile.load==="unknown"||!st.profile.availableDays.includes(weekday(date))||st.profile.existingDays.includes(weekday(date))||st.plan.sessions.some(q=>q.day===weekday(date))||st.history.some(h=>h.date===date)||st.dailyChecks.some(c=>c.date===date))return err("Choose a separate available easy-practice day with normal recovery.");
 const mon=dateNumber(date)-weekday(date);
 if(st.history.some(h=>h.kind==="micro"&&dateNumber(h.date)>=mon&&dateNumber(h.date)<mon+7))return err("One extra easy practice per week is available.");
 const n=clone(st),sets=[];
 for(const x of sides){if(n.profile.equipment.support&&n.profile.legs[x].easySupportedVerified===true&&status[x].safeSupported===true)sets.push({id:"micro-"+x,exercise:"supported-partial",side:x,kind:"light",unit:"reps",target:3,tempoSeconds:3,restAfterSeconds:30,replacementIds:[],forWorkingSide:null,round:0,reason:"Easy shallow practice with hand support.",referenceStatus:"draft-unapproved"});}
 if(!sets.length&&sides.every(x=>n.profile.legs[x].easyBilateralVerified===true&&n.profile.legs[x].safeBilateral===true))sets.push({id:"micro-both",exercise:"BFIT-00029",side:"both",kind:"light",unit:"reps",target:3,tempoSeconds:3,restAfterSeconds:30,replacementIds:[],forWorkingSide:null,round:0,reason:"Easy shallow two-foot practice.",referenceStatus:"canonical-written"});
 if(!sets.length)return err("No verified easy movement is available.");
 n.activeSession={id:date+"|micro",date,templateId:null,kind:"micro",sets,removed:[],records:[],status:clone(status),reduced:[],interrupted:false};
 return ok(n,{started:true});
}
function previewSupportDose(st,date,side,request,status){
 if(!canEdit(st,date)||!sides.includes(side)||!safe(status)||symptomToday(st,date)||st.legProgress[side].paused||st.legProgress[side].referralRequired||st.legProgress[side].voluntaryPause||st.legProgress[side].needsCheck||!obj(request)||!["strength","hold"].includes(request.kind))return err("Current recovered training and a recent comparable performance are required.");
 const plan=clone(st.plan),match=r=>r.side===side&&(request.kind==="strength"?r.kind==="strength"&&r.unit==="reps":r.kind==="skill"&&r.unit==="seconds")&&r.exercise===request.exercise&&r.round===request.round;
 const rows=plan.sessions.flatMap(q=>q.sets).filter(match);
 if(!rows.length||!rows.every(r=>r.target===rows[0].target))return err("Choose a matching assigned set.");
 const old=rows[0].target,increment=request.kind==="strength"?1:5,max=request.kind==="strength"?8:20;
 if(request.target!==old+increment||request.target>max)return err("Choose the next small target within this practice range.");
 const prior=st.history.filter(h=>h.kind==="primary"&&h.complete&&h.qualified).slice(-2);
 if(prior.length!==2||dateNumber(date)-dateNumber(prior[1].date)>=14)return err("Two recent comparable complete workouts are required.");
 const actual=prior.map(h=>{const r=h.sets.find(match);return r&&r.target===old?h.records.find(x=>x.setId===r.id):null;});
 if(actual.some(r=>!clean(r)||r.controlled!==old||!r.setup)||key(actual[0].setup)!==key(actual[1].setup))return err("Keep the same target until two comparable sets are controlled.");
 for(const r of rows)r.target=request.target;
 refreshPlan(plan);
 const token=JSON.stringify([date,side,request,st.history.length,st.planChanges.length,st.safetyEvents.length,planSummary(plan)]);
 return {ok:true,token,before:planSummary(st.plan),after:planSummary(plan),candidate:plan};
}
function applySupportDose(st,date,side,request,status,confirm){
 const p=previewSupportDose(st,date,side,request,status);
 if(!p.ok||confirm?.explicitChoice!==true||confirm.token!==p.token)return err("Review and confirm this exact target change.");
 const n=clone(st);n.plan=p.candidate;n.planChanges.push({id:date+"|change|"+(n.planChanges.length+1),date,kind:"support-dose",side,request:clone(request)});return ok(n);
}

return Object.freeze({create,begin,logSet,finish,reviewStatus,readiness,dateNumber,validSetup,reportSafety,resumeAfterReferral,SAFETY_COPY,startAttempt,recordAttempt,chooseEasierAfterAttempt,checkCount,MILESTONE_FIELDS,previewAdjustment,applyAdjustment,acknowledgeReview,resumeVoluntary,previewSchedule,applySchedule,startComparison,recordComparison,previewTransition,applyTransition,abandonCheck,previewReassessment,applyReassessment,startMicro,previewSupportDose,applySupportDose});
});
