// Synthetic per-bout projection only; mappings are fictional reviewed inputs, not authorization or parser inference.
import * as attempt from "./attempt-contract.mjs";
function buildProjection(attempt){
 const units={strength_direct_sets:"sets",hypertrophy_direct_sets:"sets",isometric_sets:"sets",isometric_hold:"seconds",mobility_active:"repetitions",mobility_static:"seconds",plyometric_contacts:"contacts",acceleration_distance:"meters",max_velocity_fast_zone:"meters",sprint_run_in:"meters",braking_trials:"trials",planned_cuts:"cuts",reactive_agility:"trials",aerobic_qualifying_time:"seconds",conditioning_work:"seconds",conditioning_rest:"seconds",power_repetitions:"repetitions",throw_repetitions:"repetitions",skill_practice:"repetitions",carry_distance:"meters",carry_duration:"seconds"};
 // Explicit reviewed mapping only; missing counts remain unknown, never inferred from completion.
 const rules={strength_direct_sets:["strength_direct_set",["strength"]],hypertrophy_direct_sets:["hypertrophy_direct_set",["strength"]],isometric_sets:["isometric_set",["isometric"]],braking_trials:["braking_trial",["agility"]],planned_cuts:["planned_cut_count",["agility"]],reactive_agility:["reactive_trial",["agility"]],isometric_hold:["hold",["isometric"]],mobility_active:["reps",["mobility"]],mobility_static:["hold",["mobility"]],plyometric_contacts:["contacts",["plyometric","jump"]],acceleration_distance:["distance",["sprint"]],max_velocity_fast_zone:["timed_zone",["sprint"]],sprint_run_in:["run_in",["sprint"]],aerobic_qualifying_time:["elapsed",["endurance"]],conditioning_work:["elapsed",["endurance","circuit"]],conditioning_rest:["rest",["endurance","circuit"]],power_repetitions:["reps",["strength","other"]],throw_repetitions:["reps",["throw"]],skill_practice:["reps",["skill"]],carry_distance:["distance",["strength","other"]],carry_duration:["elapsed",["strength","other"]]};
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
 const deny=reason=>({status:"review",reason,writeAuthorized:false,trainingAuthorized:false});
 const wholeUnit=u=>!["meters","seconds"].includes(u);
 const quantity=(v,u)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e9&&(!wholeUnit(u)||Number.isSafeInteger(v));
 const key=r=>JSON.stringify([r.plan,r.session,r.line,r.bout]);
 function project(input){
  try{
   const {scope,plan,revision,from,to,rows,observations,complete,extraLines=[]}=input??{};
   if(!exact(scope,["tenant","subject"])||!id(scope.tenant)||!id(scope.subject)||!id(plan)||!Number.isSafeInteger(revision)||revision<1||!date(from)||!date(to)||from>to||complete!==true||!Array.isArray(rows)||rows.length>10000||!Array.isArray(observations)||!Array.isArray(extraLines)||extraLines.length>10000)return deny("invalid fixture snapshot");
   const extras=new Map();for(const e of extraLines){if(!e||!id(e.sessionId)||!id(e.line?.id)||!id(e.line?.protocol)||!Number.isSafeInteger(e.line?.bouts)||e.line.bouts<1||!["extra-set","extra-exercise","substitution"].includes(e.reason)||extras.has(e.line.id))return deny("invalid extra line registry");extras.set(e.line.id,e);}
   const heads=attempt.observationHeads(observations,scope),actuals=new Map(heads.map(a=>[key(a),a]));
   const seen=new Set(),ids=new Set(),lineMeta=new Map(),sessionDates=new Map(),bins=new Map(),daily=new Map(),sessions=new Map(),details=[],held=[];
   const getBin=(map,k,r)=>{let b=map.get(k);if(!b){b={measure:r.measure,unit:r.unit,context:r.context,role:r.role,protocol:r.protocol,basis:r.basis,kind:r.kind,planned:0,externalReported:0,actualKnownSubtotal:null,plannedRows:0,externalRows:0,comparableRows:0,unloggedRows:0,noncomparableRows:0,unsupportedActualRows:0,precisionHeldRows:0,extraRows:0,extraComparableRows:0,extraKnownSubtotal:null,extraUnloggedRows:0,extraNoncomparableRows:0};map.set(k,b);}return b;};
   for(const r of rows){
    if(!exact(r,["id","tenant","subject","plan","revision","session","line","bout","date","measure","unit","amount","role","context","source","kind","basis","protocol","mapping","actualMetric"])||![r.id,r.session,r.line,r.protocol,r.mapping,r.context].every(id)||r.tenant!==scope.tenant||r.subject!==scope.subject||r.plan!==plan||r.revision!==revision||!Number.isSafeInteger(r.bout)||r.bout<1||!date(r.date)||r.date<from||r.date>to||!Object.hasOwn(units,r.measure)||units[r.measure]!==r.unit||(r.source==="actual-only"?r.amount!==null:!quantity(r.amount,r.unit)||r.amount===0)||!["develop","maintain","practice"].includes(r.role)||!["planned","external","actual-only"].includes(r.source)||!["strength","sprint","endurance","jump","plyometric","mobility","isometric","throw","skill","circuit","agility","other"].includes(r.kind)||!["total","per-side","left","right","not-applicable"].includes(r.basis)||ids.has(r.id))return deny("invalid exposure or duplicate id");
    ids.add(r.id);
    const physical=key(r),measureKey=JSON.stringify([physical,r.measure]);
    if(seen.has(measureKey))return deny("duplicate physical exposure");
    seen.add(measureKey);
    const meta=JSON.stringify([r.date,r.kind,r.basis,r.protocol,r.source]);
    if(lineMeta.has(physical)&&lineMeta.get(physical)!==meta)return deny("conflicting physical context");lineMeta.set(physical,meta);
    if(sessionDates.has(r.session)&&sessionDates.get(r.session)!==r.date)return deny("session date conflict");sessionDates.set(r.session,r.date);
    const extra=extras.get(r.line);
    if(r.source==="actual-only"?(!extra||extra.sessionId!==r.session||extra.line.protocol!==r.protocol||extra.line.kind!==r.kind||extra.line.basis!==r.basis||r.bout>extra.line.bouts||r.actualMetric===null):Boolean(extra))return deny("extra line requires actual-only reviewed mapping");
    const rule=rules[r.measure];
    if(r.source!=="actual-only"&&r.actualMetric!==null&&["strength_direct_sets","hypertrophy_direct_sets","isometric_sets","braking_trials","reactive_agility"].includes(r.measure)&&r.amount!==1)return deny("qualifying set or trial must be one explicit physical bout");
    if(r.actualMetric!==null&&(!rule||r.actualMetric!==rule[0]||!rule[1].includes(r.kind)))return deny("unreviewed metric adapter");
    if(r.source==="external"&&r.actualMetric!==null)return deny("external actual link requires separate review");
    const actual=actuals.get(physical);
    if(r.source==="external"&&actual)return deny("external overlaps recorded attempt");
    const k=JSON.stringify([r.measure,r.unit,r.context,r.role,r.protocol,r.basis,r.kind]);
    if(!daily.has(r.date))daily.set(r.date,new Map());if(!sessions.has(r.session))sessions.set(r.session,new Map());
    const targets=[getBin(bins,k,r),getBin(daily.get(r.date),k,r),getBin(sessions.get(r.session),k,r)];
    let actualStatus="not-applicable",actualAmount=null;
    if(r.source==="planned"||r.source==="actual-only"){
     if(r.actualMetric===null)actualStatus="unsupported";
     else if(!actual)actualStatus="unlogged";
     else if(actual.revision!==revision||actual.protocol!==r.protocol||actual.basis!==r.basis||actual.kind!==r.kind||!["completed","partial"].includes(actual.status))actualStatus="noncomparable";
     else {const value=attempt.metricValue(actual,r.actualMetric);if(value===null)actualStatus="unlogged";else if(!quantity(value,r.unit))actualStatus="noncomparable";else {actualStatus="comparable";actualAmount=value;}}
    }
    const precisionHeld=(r.amount!==null&&!Number.isSafeInteger(r.amount))||(actualAmount!==null&&!Number.isSafeInteger(actualAmount));
    if(precisionHeld)held.push(r.id);
    for(const b of targets){
     if(r.source==="external"){b.externalReported+=r.amount;b.externalRows++;}
     else if(r.source==="actual-only"){b.extraRows++;if(actualStatus==="comparable"){b.extraComparableRows++;b.extraKnownSubtotal=(b.extraKnownSubtotal??0)+actualAmount;}else if(actualStatus==="unlogged")b.extraUnloggedRows++;else b.extraNoncomparableRows++;}
     else {b.planned+=r.amount;b.plannedRows++;if(actualStatus==="comparable"){b.comparableRows++;b.actualKnownSubtotal=(b.actualKnownSubtotal??0)+actualAmount;}else if(actualStatus==="unlogged")b.unloggedRows++;else if(actualStatus==="unsupported")b.unsupportedActualRows++;else b.noncomparableRows++;}
     if(precisionHeld)b.precisionHeldRows++;
    }
    details.push({id:r.id,session:r.session,date:r.date,measure:r.measure,source:r.source,plannedAmount:r.source==="planned"?r.amount:null,externalAmount:r.source==="external"?r.amount:null,actualStatus,actualAmount,extraReason:extra?.reason??null,legacyPrecisionHeld:precisionHeld});
   }
   const finish=m=>[...m.values()].map(b=>({...b,coverage:b.plannedRows===0?"no-planned-rows":b.comparableRows===b.plannedRows?"all-mapped-rows-observed":b.comparableRows?"partial":"none",actualCompleteTotal:b.plannedRows>0&&b.comparableRows===b.plannedRows?b.actualKnownSubtotal:null,extraCoverage:b.extraRows===0?"no-extra-rows":b.extraComparableRows===b.extraRows?"all-mapped-rows-observed":b.extraComparableRows?"partial":"none",extraCompleteTotal:b.extraRows>0&&b.extraComparableRows===b.extraRows?b.extraKnownSubtotal:null}));
   return {status:"fixture-projection",plan,revision,from,to,metrics:finish(bins),daily:[...daily.entries()].map(([date,m])=>({date,metrics:finish(m)})),sessions:[...sessions.entries()].map(([session,m])=>({session,metrics:finish(m)})),details,precisionHeldCount:held.length,unmatchedObservationCount:heads.filter(a=>!lineMeta.has(key(a))).length,writeAuthorized:false,trainingAuthorized:false,legacyAdmissionAuthorized:false};
  }catch{return deny("invalid observation history or projection");}
 }
 return {units,project};
}
export const {units,project}=buildProjection(attempt);
function testProjection(c){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-03-01";
 const mk=(measure,i,extra={})=>({id:`fixture-exp-${i}`, ...scope,plan,revision,session:"fixture-session",line:`fixture-line-${i}`,bout:1,date,measure,unit:c.units[measure],amount:10,role:"develop",context:"fixture-context",source:"planned",kind:"other",basis:"total",protocol:"fixture-protocol",mapping:"fixture-map",actualMetric:null,...extra});
 const obs=(r,metric,value,unit,extra={})=>({id:`fixture-obs-${r.line.slice(13)}`,...scope,plan,revision,session:r.session,line:r.line,bout:r.bout,kind:r.kind,status:"completed",basis:r.basis,protocol:r.protocol,metrics:[{key:metric,value,unit}],supersedes:null,...extra});
 const run=(rows,observations=[],extra={})=>c.project({scope,plan,revision,from:date,to:date,rows,observations,complete:true,...extra});
 let n=0;const ok=x=>{if(!x)throw Error("assertion "+n);n++;};
 const all=Object.keys(c.units).map((m,i)=>mk(m,i));const a=run(all);ok(a.status==="fixture-projection"&&a.metrics.length===21);
 ok(a.metrics.every(m=>m.actualKnownSubtotal===null&&m.unsupportedActualRows===1));ok(!a.legacyAdmissionAuthorized&&!a.trainingAuthorized);
 const hill=mk("acceleration_distance",1,{kind:"sprint",context:"fixture-hill",amount:60,actualMetric:"distance"});
 const sled=mk("acceleration_distance",2,{kind:"sprint",context:"fixture-sled",amount:60,actualMetric:"distance",session:"fixture-session-two"});
 const h=obs(hill,"distance",50,"m"),s=obs(sled,"distance",60,"m");
 const p=run([hill,sled],[h,s]);ok(p.status==="fixture-projection"&&p.metrics.length===2&&p.sessions.length===2&&p.daily.length===1);
 ok(p.metrics[0].actualKnownSubtotal===50&&p.metrics[1].actualKnownSubtotal===60);ok(p.metrics[0].protocol===hill.protocol&&p.metrics[0].basis==="total"&&p.metrics[0].kind==="sprint");
 ok(p.metrics.every(m=>m.coverage==="all-mapped-rows-observed"));
 const missing=run([hill,sled],[h]);ok(missing.metrics[1].actualCompleteTotal===null&&missing.metrics[1].unloggedRows===1);
 const same=mk("acceleration_distance",3,{...hill,id:"fixture-exp-3",line:"fixture-line-3",amount:40});
 const partial=run([hill,same],[h]);ok(partial.metrics[0].planned===100&&partial.metrics[0].actualKnownSubtotal===50&&partial.metrics[0].actualCompleteTotal===null&&partial.metrics[0].coverage==="partial");
 const correction={...h,id:"fixture-corrected",supersedes:h.id,metrics:[{key:"distance",value:55,unit:"m"}]};
 ok(run([hill],[h,correction]).metrics[0].actualKnownSubtotal===55);
 ok(run([hill],[correction]).status==="review");
 ok(run([hill],[h,{...h}]).status==="review");
 ok(run([hill,{...hill,id:"fixture-dup"}],[h]).status==="review");
 ok(run([hill,{...hill,id:"fixture-dup",source:"external",actualMetric:null}],[h]).status==="review");
 ok(run([{...hill,source:"external",actualMetric:null}],[h]).status==="review");
 const ext={...sled,source:"external",actualMetric:null};ok(run([hill,ext],[h]).metrics[1].externalReported===60&&run([hill,ext],[h]).metrics[1].planned===0);
 ok(run([hill],[{...h,protocol:"fixture-other"}]).metrics[0].noncomparableRows===1);
 ok(run([hill],[{...h,revision:2}]).metrics[0].noncomparableRows===1);
 ok(run([hill],[{...h,status:"skipped",metrics:[]}]).metrics[0].actualKnownSubtotal===null);
 ok(run([hill],[{...h,metrics:[{key:"distance",value:0,unit:"m"}]}]).metrics[0].actualKnownSubtotal===0);
 ok(run([hill],[{...h,status:"partial"}]).metrics[0].comparableRows===1);
 ok(run([hill],[{...h,metrics:[{key:"distance",value:9.144,unit:"m"}]}]).precisionHeldCount===1);
 ok(run([{...hill,amount:9.144}],[h]).metrics[0].planned===9.144);
 ok(run([{...hill,actualMetric:"timed_zone"}],[h]).status==="review");
 ok(run([{...hill,unit:"seconds"}]).status==="review");
 ok(run([{...hill,subject:"fixture-other"}]).status==="review");
 ok(run([{...hill,revision:2}]).status==="review");
 ok(run([hill],[{...h,subject:"fixture-other"}]).status==="review");
 ok(run([hill],[h],{complete:false}).status==="review");
 ok(run([mk("plyometric_contacts",2,{amount:1.5})]).status==="review");
 ok(run([hill,{...sled,date:"2027-03-02",session:hill.session}],[],{to:"2027-03-02"}).status==="review");
 ok(run([hill],[s]).unmatchedObservationCount===1);
 const fly=mk("max_velocity_fast_zone",4,{kind:"sprint",actualMetric:"timed_zone",amount:10});
 const runIn={...fly,id:"fixture-exp-run-in",measure:"sprint_run_in",actualMetric:"run_in",amount:20};
 const f=obs(fly,"timed_zone",10,"m",{metrics:[{key:"timed_zone",value:10,unit:"m"},{key:"run_in",value:20,unit:"m"}]});
 ok(run([fly,runIn],[f]).metrics.length===2);
 ok(run([fly,runIn],[f]).metrics[1].actualKnownSubtotal===20);
 const iso=mk("isometric_hold",5,{kind:"isometric",actualMetric:"hold",amount:30,context:"fixture-mvc-70"});const iso95=mk("isometric_hold",6,{kind:"isometric",actualMetric:"hold",amount:5,context:"fixture-mvc-95"});
 ok(run([iso,iso95]).metrics.length===2);
 return n;
}
export const runSyntheticTests=()=>testProjection({units,project});
