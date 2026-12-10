// Synthetic attendance projection only. Not a check-in service, authorization or workout record.
function attendance(){
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const stamp=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const deny=reason=>({status:"review",reason,writeAuthorized:false,trainingAuthorized:false});
 function project({event,roster,observations,grant}={}){
  try{
   if(!event||![event.workspace,event.id].every(id)||!["scheduled","held","cancelled"].includes(event.status)||!stamp(event.start)||!stamp(event.end)||event.start>=event.end||!Number.isSafeInteger(event.capacity)||event.capacity<1||event.capacity>10000)return deny("event invalid");
   if(!grant||grant.active!==true||grant.workspace!==event.workspace||grant.event!==event.id||grant.scope!=="fixture-coach-attendance"||!id(grant.actor))return deny("scope");
   if(!Array.isArray(roster)||roster.length>10000||!Array.isArray(observations)||observations.length>50000)return deny("bounds");
   const members=new Map(),heads=new Map(),seen=new Map();
   for(const r of roster){if(!r||r.workspace!==event.workspace||r.event!==event.id||!id(r.subject)||!["expected","booked","waitlisted","declined"].includes(r.booking))return deny("roster invalid");if(members.has(r.subject)&&!eq(members.get(r.subject),r))return deny("roster conflict");members.set(r.subject,r);}
   for(const o of observations){
    if(!o||o.workspace!==event.workspace||o.event!==event.id||!members.has(o.subject)||!id(o.id)||!Number.isSafeInteger(o.revision)||o.revision<1||!stamp(o.recordedAt)||!["present","late","excused","absent","pending"].includes(o.attendance)||!["coach","app","offline"].includes(o.method))return deny("observation invalid");
    if(o.method==="offline"&&o.attendance!=="pending")return deny("offline unverified");
    if(o.revision>1&&!id(o.previous))return deny("missing correction link");
    if(o.revision===1&&o.previous!==null)return deny("invalid initial link");
    if(seen.has(o.id)){if(!eq(seen.get(o.id),o))return deny("replay conflict");continue;}seen.set(o.id,o);
   }
   for(const o of [...seen.values()].sort((a,b)=>a.revision-b.revision)){
    const old=heads.get(o.subject);if(old?(o.revision!==old.revision+1||o.previous!==old.id):(o.revision!==1))return deny("divergent attendance history");heads.set(o.subject,o);
   }
   const counts={present:0,late:0,excused:0,absent:0,pending:0,unknown:0};
   for(const r of members.values()){const h=heads.get(r.subject);if(h&&["declined","waitlisted"].includes(r.booking)&&["present","late"].includes(h.attendance))return deny("eligibility requires review");if(["expected","booked"].includes(r.booking))counts[h?.attendance??"unknown"]++;}
   const booked=[...members.values()].filter(r=>r.booking==="booked").length;
   const expected=[...members.values()].filter(r=>["expected","booked"].includes(r.booking)).length;
   if(booked>event.capacity)return deny("capacity review");
   if(event.status==="cancelled")return {status:"cancelled",attendance:null,workoutCompletion:null,trainingExposure:null,writeAuthorized:false,trainingAuthorized:false};
   return {status:"fixture-projection",expected,booked,capacity:event.capacity,attendance:counts,checkedIn:counts.present+counts.late,workoutCompletion:null,trainingExposure:null,writeAuthorized:false,trainingAuthorized:false};
  }catch{return deny("invalid input");}
 }
 return {project};
}
export const {project}=attendance();
function tests(c){
 const event={workspace:"fixture-team",id:"fixture-event",status:"held",start:"2027-01-04T15:00:00.000Z",end:"2027-01-04T16:00:00.000Z",capacity:3};
 const grant={workspace:event.workspace,event:event.id,scope:"fixture-coach-attendance",actor:"fixture-coach",active:true};
 const member=(subject,booking)=>({workspace:event.workspace,event:event.id,subject,booking});
 const roster=[member("fixture-a","booked"),member("fixture-b","expected"),member("fixture-c","waitlisted")];
 const o={workspace:event.workspace,event:event.id,subject:"fixture-a",id:"fixture-check",revision:1,previous:null,attendance:"present",method:"app",recordedAt:event.start};
 const run=(extra={})=>c.project({event,grant,roster,observations:[o],...extra});
 let n=0;const ok=x=>{if(!x)throw Error("test "+n);n++;};
 const p=run();ok(p.checkedIn===1&&p.expected===2&&p.booked===1);ok(p.attendance.unknown===1&&p.attendance.absent===0);ok(p.workoutCompletion===null&&p.trainingExposure===null);
 ok(run({roster:[...roster,roster[0]],observations:[o,o]}).checkedIn===1);
 ok(run({observations:[o,{...o,attendance:"late"}]}).status==="review");
 const correction={...o,id:"fixture-correction",revision:2,previous:o.id,attendance:"late",method:"coach"};ok(run({observations:[correction,o]}).attendance.late===1);
 ok(run({observations:[o,{...correction,previous:"fixture-wrong"}]}).status==="review");
 ok(run({observations:[{...o,method:"offline"}]}).status==="review");
 ok(run({observations:[{...o,method:"offline",attendance:"pending"}]}).attendance.pending===1);
 ok(run({grant:{...grant,active:false}}).status==="review");ok(run({grant:{...grant,workspace:"fixture-other"}}).status==="review");
 ok(run({observations:[{...o,subject:"fixture-c"}]}).status==="review");
 ok(run({event:{...event,status:"cancelled"}}).attendance===null);
 ok(run({roster:[...roster,member("fixture-d","booked"),member("fixture-e","booked"),member("fixture-f","booked")]}).status==="review");
 ok(run({observations:[]}).attendance.unknown===2);ok(!p.trainingAuthorized&&!p.writeAuthorized);
 return n;
}
export const runSyntheticTests=()=>tests({project});
