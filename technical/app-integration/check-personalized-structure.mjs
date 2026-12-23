import assert from "node:assert/strict";
import {createPersonalizedFixture} from "./personalized-plan-execution.fixture.mjs";
import {validSessionStructure,validExternalWork,nextScheduledRow} from "./personalized-structure.fixture.mjs";
let checks=0;const t=(v,n)=>{assert(v,n);checks++};const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const m=createPersonalizedFixture(),ref={schema:1,kind:"personalized",planId:"fixture-plan",instanceId:"fixture-instance",revision:"fixture-r1",parentRevision:null,adapter:"fixture-personalized-adapter"},raw=JSON.stringify(ref),hash="b".repeat(64);
const ctx={owner:"fixture-client",online:true,storage:"verified",conflict:false,safety:{ok:true,blocked:false}};
const vars={reps:null,load:null,effort:null,tempo:null,restSeconds:null};
const mk=(key,measure,unit,target)=>({id:"fixture-"+key,exercise:"fixture-exercise",catalogHash:hash,role:"practice",context:"fixture-context",decision:"fixture-decision",metrics:[{measure,unit,target}],variables:vars});
const rows=[mk("a","strength_direct_sets","sets",1),mk("b","skill_practice","repetitions",3),mk("c","strength_direct_sets","sets",1),mk("d","skill_practice","repetitions",3),mk("work","conditioning_work","seconds",30),mk("rest","conditioning_rest","seconds",60)];
const blocks=[{id:"fixture-block-a",kind:"superset",rounds:[[rows[0].id,rows[1].id],[rows[2].id,rows[3].id]],restAfterSeconds:90},{id:"fixture-block-b",kind:"interval",rounds:[[rows[4].id,rows[5].id]],restAfterSeconds:null}];
const session={id:"fixture-session",rows,blocks};
const external=[{id:"fixture-external",week:1,day:1,measure:"strength_direct_sets",unit:"sets",amount:5,role:"maintain",context:"fixture-external-context",source:"external",decision:"fixture-decision"},{id:"fixture-unknown",week:1,day:2,measure:"aerobic_qualifying_time",unit:"seconds",amount:null,role:"maintain",context:"fixture-external-context",source:"external",decision:"fixture-decision"}];
const snapshot={reference:ref,approval:"fixture-approval",sessions:[session],external},broker={approvedFixture:true,adapterAdmitted:true,eligibility:"active",owner:ctx.owner,termsMatched:true,paymentVerified:true,privateDeliveryVerified:true,reference:ref,snapshot,exerciseIds:["fixture-exercise"],exerciseHashes:{"fixture-exercise":hash}},resolve=()=>broker;
t(validSessionStructure(session,broker),"explicit superset and intervals");
t(validSessionStructure({...session,blocks:[{id:"fixture-all",kind:"straight",rounds:rows.map(r=>[r.id]),restAfterSeconds:null}]},broker),"straight sets");
t(validSessionStructure({...session,blocks:[{id:"fixture-all",kind:"circuit",rounds:[rows.map(r=>r.id)],restAfterSeconds:null}]},broker),"explicit circuit");
for(const bad of [
 {...session,blocks:[{...blocks[0],rounds:[[rows[0].id,rows[1].id]]},blocks[1]]},
 {...session,blocks:[{...blocks[0],rounds:[[rows[0].id,rows[1].id],[rows[0].id,rows[3].id]]},blocks[1]]},
 {...session,blocks:[{...blocks[0],rounds:[[rows[1].id,rows[0].id],[rows[2].id,rows[3].id]]},blocks[1]]},
 {...session,blocks:[{...blocks[0],restAfterSeconds:-1},blocks[1]]},
 {...session,blocks:[{...blocks[0],kind:"interval"},blocks[1]]},
 {...session,blocks:[blocks[0],{...blocks[1],id:blocks[0].id}]},
 {...session,blocks:[{...blocks[0],rounds:[[rows[0].id],[rows[1].id,rows[2].id,rows[3].id]]},blocks[1]]}
])t(!validSessionStructure(bad,broker),"invalid grouping rejected");
t(validExternalWork(external,new Set(rows.map(r=>r.id))),"separate workload");
for(const e of [{...external[0],id:rows[0].id},{...external[0],source:"planned"},{...external[0],amount:-1},{...external[0],unit:"seconds"},{...external[0],day:8}])t(!validExternalWork([e],new Set(rows.map(r=>r.id))),"invalid external rejected");
t(!validExternalWork([external[0],external[0]],new Set()),"duplicate external rejected");
const empty=m.empty(),p=m.review(empty,raw,ctx,resolve);t(p.status==="preview"&&empty.version===0,"read-only preview");
const v=m.activate(empty,raw,p,ctx,resolve,true).state;t(v.owner===ctx.owner&&same(v.snapshots[0],snapshot),"exact immutable activation");
const ext=m.viewExternal(v,ctx,resolve);t(ext.ok&&same(ext.rows,external)&&ext.rows[1].amount===null,"unknown workload stays unknown");
const other={...ctx,owner:"fixture-other"},otherResolve=()=>({...broker,owner:other.owner});t(!m.viewExternal(v,other,otherResolve).ok&&m.review(v,raw,other,otherResolve).status==="hold","state belongs to first owner");
const begin={expected:1,session:session.id,attempt:"fixture-attempt",confirmed:true};
t(!m.begin(v,begin,other,otherResolve).ok,"owner mismatch start");
const a=m.begin(v,begin,ctx,resolve).state;t(a.active.rows.length===6&&same(a.active.blocks,blocks)&&nextScheduledRow(a.active)===rows[0].id,"frozen sequence, no external rows");
const entry=(s,r,status="completed")=>({expected:s.version,row:r.id,status,context:r.context,metrics:r.metrics.map(x=>({measure:x.measure,unit:x.unit,actual:status==="missed"?0:x.target})),variables:{...vars},recovery:"normal",safety:"normal"});
t(!m.record(a,entry(a,rows[1]),ctx,resolve).ok,"cannot silently reorder");
t(!m.record(a,entry(a,rows[0]),other,otherResolve).ok,"owner mismatch entry");
const skipped=m.record(a,entry(a,rows[0],"missed"),ctx,resolve).state;t(nextScheduledRow(skipped.active)===rows[1].id&&!m.finish(skipped,{expected:3,complete:true,confirmed:true},ctx,resolve).ok,"explicit missed row unlocks next, no false credit");
const held={...ctx,safety:{ok:true,blocked:true}};t(!m.record(skipped,entry(skipped,rows[1]),held,resolve).ok,"hold blocks next row");
t(!m.finish(skipped,{expected:3,complete:false,confirmed:true},other,otherResolve).ok,"wrong owner cannot close");
const closed=m.finish(skipped,{expected:3,complete:false,confirmed:true},held,resolve).state;t(!closed.history[0].complete&&same(closed.history[0].actual,skipped.active.actual),"incomplete under hold");
let s=a;for(const r of rows){t(nextScheduledRow(s.active)===r.id,"next assigned row");const n=m.record(s,entry(s,r),ctx,resolve);t(n.ok,"actual row "+r.id);s=n.state;}
t(nextScheduledRow(s.active)===null,"no synthetic extra round");
const done=m.finish(s,{expected:s.version,complete:true,confirmed:true},ctx,resolve).state;t(done.history[0].complete&&done.history[0].prescribedRows===6&&same(done.history[0].blocks,blocks),"frozen actual completed structure");
t(same(m.viewExternal(done,ctx,resolve).rows,external),"external never deducted or marked completed");
const changed=()=>({...broker,snapshot:{...snapshot,external:[{...external[0],amount:9},external[1]]}});
t(m.review(done,raw,ctx,changed).status==="hold","external revision collision");
t(!m.begin(v,begin,ctx,changed).ok,"changed delivery fails exact snapshot");
console.log(JSON.stringify({checks,scope:"synthetic sequencing and external workload",releaseAdmission:false}));
