"use strict";
// Shared dependency-free arithmetic; equivalents are not race predictions.
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.BFitRunningCalculator=factory();})(typeof globalThis!=="undefined"?globalThis:this,function calculator(){
 const units={m:1,km:1000,mi:1609.344};
 const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
 function duration(h=0,m=0,s=0){if(![h,m,s].every(x=>Number.isInteger(x)&&x>=0)||m>=60||s>=60)throw Error("Enter valid hours, minutes and seconds");return h*3600+m*60+s;}
 function normalize(x){
 const {distance=null,timeSec=null,pace=null,speed=null,scope="unknown",timeBasis="unknown",surface="unknown"}=x;
 if(!["running-only","runwalk","whole-workout","unknown"].includes(scope)||!["elapsed","moving","unknown"].includes(timeBasis)||!["outdoor","track","treadmill","unknown"].includes(surface))throw Error("Invalid measurement context");
 let d=null,t=timeSec,p=null;
 if(distance!==null){if(!pos(distance.value)||!Object.hasOwn(units,distance.unit))throw Error("Invalid distance");d=distance.value*units[distance.unit];}
 if(t!==null&&!pos(t))throw Error("Invalid time");
 if(pace!==null){if(!pos(pace.seconds)||!["km","mi"].includes(pace.per))throw Error("Invalid pace");p=pace.seconds*1000/units[pace.per];}
 if(speed!==null){if(!pos(speed.value)||!["mph","kmh"].includes(speed.unit))throw Error("Invalid speed");const sp=3600/(speed.value*(speed.unit==="mph"?1.609344:1));if(p!==null&&Math.abs(p-sp)/p>.03)throw Error("Pace and speed disagree");p=p??sp;}
 const entered={distanceM:d,timeSec:t,paceSecKm:p,raw:{distance,timeSec,pace,speed}};
 if(d!==null&&t!==null){const calc=t*1000/d;if(p!==null&&Math.abs(calc-p)/calc>.03)throw Error("Distance, time and pace disagree; check recording scope");p=calc;}
 else if(d!==null&&p!==null)t=d*p/1000;
 else if(t!==null&&p!==null)d=t*1000/p;
 if([d,t,p].some(v=>v!==null&&!pos(v))||d===null&&t===null&&p===null)throw Error("Enter valid measurements");
 return {distanceM:d,timeSec:t,paceSecKm:p,paceSecMile:p===null?null:p*1.609344,kmh:p===null?null:3600/p,mph:p===null?null:3600/p/1.609344,scope,timeBasis,surface,entered,derived:{distance:d!==null&&entered.distanceM===null,time:t!==null&&entered.timeSec===null,pace:p!==null&&entered.paceSecKm===null},comparable:scope==="running-only"&&timeBasis==="elapsed"&&surface!=="unknown"&&d!==null&&t!==null};
 }
 function equivalents(n,distances=[200,400,800,1000,1609.344,5000,10000]){if(!pos(n.paceSecKm))return [];return distances.map(distanceM=>{if(!pos(distanceM))throw Error("Invalid split distance");return {distanceM,timeSec:n.paceSecKm*distanceM/1000};});}
 function format(s){if(!Number.isFinite(s)||s<0)return null;let n=Math.round(s);return n>=3600?`${Math.floor(n/3600)}:${String(Math.floor(n%3600/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`:`${Math.floor(n/60)}:${String(n%60).padStart(2,"0")}`;}

 // Additive Running Tools API. Do not change legacy normalization/provenance.
 // These are computational limits, not physiological limits.
 const toolsVersion="1.0.0",maxDistance=1000000,maxTime=31536000,maxRows=2000;
 const standardDistances=Object.freeze([60,100,200,300,400,600,800,1000,1500,1600,1609.344,3000,5000,8000,10000,15000,21097.5,42195]);
 function checked(v,max,label){if(!pos(v)||v>max)throw Error("Enter a valid "+label);return v;}
 const metres=v=>checked(v,maxDistance,"distance"),seconds=v=>checked(v,maxTime,"time");
 function preciseDuration(h=0,m=0,s=0){
  if(!Number.isSafeInteger(h)||h<0||!Number.isSafeInteger(m)||m<0||m>=60||!Number.isFinite(s)||s<0||s>=60)throw Error("Enter valid hours, minutes and seconds");
  return seconds(h*3600+m*60+s);
 }
 function formatPrecise(s,digits=0){
  if(!Number.isFinite(s)||s<0||s>maxTime||![0,1,2].includes(digits))throw Error("Invalid display time");
  // Round before carrying seconds into minutes/hours.
  const scale=10**digits,ticks=Math.round(s*scale),n=Math.floor(ticks/scale);
  return (n>=3600?Math.floor(n/3600)+":"+String(Math.floor(n%3600/60)).padStart(2,"0"):Math.floor(n/60))+":"+String(n%60).padStart(2,"0")+(digits?"."+String(ticks%scale).padStart(digits,"0"):"");
 }
 function calculate({distanceM=null,timeSec=null,paceSecKm=null,speedKmh=null}={}){
  if([distanceM,timeSec,paceSecKm,speedKmh].filter(v=>v!==null).length!==2||paceSecKm!==null&&speedKmh!==null)throw Error("Enter two independent measurements");
  if(distanceM!==null)metres(distanceM);if(timeSec!==null)seconds(timeSec);if(paceSecKm!==null)seconds(paceSecKm);if(speedKmh!==null)checked(speedKmh,1000000,"speed");
  const p=paceSecKm??(speedKmh===null?null:3600/speedKmh),d=metres(distanceM??1000*timeSec/p),t=seconds(timeSec??d*p/1000),pace=seconds(t*1000/d);
  const result={classification:"exact",distanceM:d,timeSec:t,paceSecKm:pace,paceSecMile:pace*1.609344,kmh:3600/pace,mph:3600/pace/1.609344};
  if(Object.values(result).some(v=>typeof v==="number"&&!Number.isFinite(v)))throw Error("Measurements exceed supported precision");
  return result;
 }
 function splitSchedule(distanceM,timeSec,segmentM){
  const d=metres(distanceM),t=seconds(timeSec),step=metres(segmentM),n=Math.ceil(d/step);
  if(step>d||n>maxRows)throw Error("Choose a valid split distance");
  // Always calculate cumulative times from full precision, not rounded laps.
  const segments=[];let prev=0,prevT=0;
  for(let i=1;i<=n;i++){
   const end=i===n?d:Math.min(d,i*step);if(end<=prev)continue;
   const ct=end===d?t:t*end/d;
   segments.push({distanceM:end-prev,timeSec:ct-prevT,cumulativeM:end,cumulativeSec:ct});prev=end;prevT=ct;
  }
  return {classification:"exact",strategy:"even",distanceM:d,timeSec:t,segments};
 }
 function customSchedule(distanceM,timeSec,segments){
  const d=metres(distanceM),t=seconds(timeSec);
  if(!Array.isArray(segments)||!segments.length||segments.length>maxRows)throw Error("Enter a valid split schedule");
  let cumulativeM=0,cumulativeSec=0;
  const rows=segments.map(row=>{const distanceM=metres(row?.distanceM),timeSec=seconds(row?.timeSec);cumulativeM+=distanceM;cumulativeSec+=timeSec;metres(cumulativeM);seconds(cumulativeSec);return {distanceM,timeSec,cumulativeM,cumulativeSec};});
  // Keep the user's pacing choices; report mismatches rather than rebalancing.
  const near=(a,b)=>Math.abs(a-b)<=Math.max(1e-8,Math.abs(b)*1e-12);
  return {classification:"exact",strategy:"user-selected",distanceM:d,timeSec:t,segments:rows,matches:near(cumulativeM,d)&&near(cumulativeSec,t),distanceDifferenceM:cumulativeM-d,timeDifferenceSec:cumulativeSec-t};
 }
 function intervalPlan(segments){
  if(!Array.isArray(segments)||!segments.length||segments.length>maxRows)throw Error("Enter a valid interval schedule");
  const rows=segments.map((row,index)=>{
   if(!row||!["work","recovery","warmup","cooldown"].includes(row.kind))throw Error("Choose a valid interval type");
   const {distanceM=null,timeSec=null,mode=null}=row;
   if(distanceM!==null&&(distanceM!==0||row.kind==="work"))metres(distanceM);
   if(timeSec!==null&&(timeSec!==0||row.kind==="work"))seconds(timeSec);
   if(row.kind==="work"&&distanceM===null&&timeSec===null)throw Error("Enter work distance or time");
   if(mode!==null&&!["run","walk","jog","standing","unknown"].includes(mode))throw Error("Choose a valid movement mode");
   if(mode==="standing"&&(row.kind!=="recovery"||distanceM!==null&&distanceM!==0))throw Error("Standing recovery cannot have distance");
   return {index,kind:row.kind,distanceM,timeSec,mode};
  });
  if(!rows.some(r=>r.kind==="work"))throw Error("Enter at least one work interval");
  // Unknown is distinct from an explicit zero. Report known subtotal + coverage.
  const aggregate=(items,key)=>{const known=items.filter(r=>r[key]!==null),sum=known.reduce((a,r)=>a+r[key],0);if(!Number.isFinite(sum)||sum>(key==="distanceM"?maxDistance:maxTime))throw Error("Interval total exceeds supported range");return {known:sum,missing:items.length-known.length,total:known.length===items.length?sum:null};};
  const group=kind=>{const items=rows.filter(r=>r.kind===kind);return {count:items.length,distance:aggregate(items,"distanceM"),time:aggregate(items,"timeSec")};};
  return {classification:"exact",source:"user-selected-plan",segments:rows,work:group("work"),recovery:group("recovery"),warmup:group("warmup"),cooldown:group("cooldown"),elapsed:aggregate(rows,"timeSec"),distance:aggregate(rows,"distanceM")};
 }
 function repeatPlan({sets=1,reps,work,recovery=null,betweenSets=null,includeFinalRecovery=false,warmup=null,cooldown=null}={}){
  if(!Number.isSafeInteger(sets)||sets<1||!Number.isSafeInteger(reps)||reps<1||sets*reps>Math.floor((maxRows-2)/2)||typeof includeFinalRecovery!=="boolean")throw Error("Enter valid sets and repetitions");
  const segment=(kind,value)=>({...(value??{}),kind}),rows=[];
  if(warmup)rows.push(segment("warmup",warmup));
  for(let s=0;s<sets;s++)for(let r=0;r<reps;r++){
   rows.push(segment("work",work));
   if(r<reps-1)rows.push(segment("recovery",recovery));
   else if(s<sets-1)rows.push(segment("recovery",betweenSets));
   else if(includeFinalRecovery)rows.push(segment("recovery",recovery));
  }
  if(cooldown)rows.push(segment("cooldown",cooldown));return intervalPlan(rows);
 }
 const modelRegistry=Object.freeze({"riegel-recreational-107-v1":Object.freeze({
  id:"riegel-recreational-107-v1",version:"1.0.0",classification:"conditional-estimate",equation:"T2=T1*(D2/D1)^k",
  defaultExponent:1.07,scenarios:Object.freeze([1.06,1.07,1.08]),distancesM:Object.freeze([5000,10000,15000,21097.5]),
  source:"Vickers AJ, Vertosick EA (2016). BMC Sports Sci Med Rehabil 8:26.",url:"https://doi.org/10.1186/s13102-016-0052-y",
  population:"Recreational endurance runners",admission:"candidate",
  limitation:"Assumes representative fitness and preparation for the target distance. Not a guarantee or training prescription. No sprint or marathon projection; 15K is an intermediate model estimate."
 })});
 function dateValue(v){
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error("Enter a valid performance date");
  const t=Date.parse(v+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==v)throw Error("Enter a valid performance date");return t;
 }
 function raceEquivalence(b,targetM,{asOf,exponent=1.07}={}){
  const m=modelRegistry["riegel-recreational-107-v1"];
  // This candidate model is not a generic distance or fitness predictor.
  if(!b||!m.distancesM.includes(b.distanceM)||!m.distancesM.includes(targetM)||targetM<b.distanceM||!m.scenarios.includes(exponent))throw Error("Choose a supported race distance");
  if(b.scope!=="running-only"||b.timeBasis!=="elapsed"||b.continuous!==true||b.representative!==true||b.actualDistance!==true||b.actualTime!==true||!["race","time-trial"].includes(b.kind)||!["road","track","outdoor"].includes(b.surface)||!["official","manual","gps"].includes(b.timingMethod))throw Error("Confirm a measured, representative continuous race or time trial");
  const time=seconds(b.timeSec),days=(dateValue(asOf)-dateValue(b.date))/86400000;if(days<0)throw Error("Performance date cannot be in the future");
  return {classification:targetM===b.distanceM?"actual-reference":m.classification,modelId:m.id,modelVersion:m.version,exponent,scenario:exponent===m.defaultExponent?"default":"sensitivity",benchmark:{distanceM:b.distanceM,timeSec:time,date:b.date,kind:b.kind,surface:b.surface,timingMethod:b.timingMethod},targetM,estimateSec:seconds(time*(targetM/b.distanceM)**exponent),daysSince:days,freshnessReminder:days>90,source:m.url,limitation:m.limitation};
 }
 // Source adapter must establish comparable distance, protocol and timing.
 // Descriptive statistics are not a physiological fatigue diagnosis.
 function intervalStatistics(times){
  if(!Array.isArray(times)||!times.length||times.length>maxRows)throw Error("Enter comparable recorded repetition times");
  for(const t of times)seconds(t);
  const sorted=[...times].sort((a,b)=>a-b),n=times.length,mean=times.reduce((s,t)=>s+t,0)/n,best=sorted[0],last=times.at(-1),sd=n>1?Math.sqrt(times.reduce((s,t)=>s+(t-mean)**2,0)/(n-1)):null;
  const result={classification:"measured-analysis",count:n,bestSec:best,meanSec:mean,medianSec:(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2,rangeSec:sorted.at(-1)-best,sampleSdSec:sd,cvPercent:sd===null?null:100*sd/mean,lastVsBestSlowerPercent:100*(last-best)/best,lastVsFirstSlowerPercent:100*(last-times[0])/times[0]};
  if(Object.values(result).some(v=>typeof v==="number"&&!Number.isFinite(v)))throw Error("Repetition times exceed supported precision");return result;
 }
 return {duration,normalize,equivalents,format,toolsVersion,standardDistances,preciseDuration,formatPrecise,calculate,splitSchedule,customSchedule,intervalPlan,repeatPlan,modelRegistry,raceEquivalence,intervalStatistics};
});
