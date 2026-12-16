import assert from "node:assert/strict";
import {reconcilePrivatePlan,reviewVideoOrder} from "./private-delivery-admission.fixture.mjs";
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
const common={tenant:"fixture-tenant",owner:"fixture-client",order:"fixture-order"},ref={schema:1,kind:"personalized",planId:"fixture-plan",instanceId:"fixture-instance",revision:"fixture-r1",parentRevision:null,adapter:"fixture-personalized-adapter"},req={...common,rawReference:JSON.stringify(ref)};
const identity={actor:common.owner,tenant:common.tenant,role:"client",verified:true,fresh:true,online:true};
const order={...common,service:"fixture-service",terms:"fixture-terms-accepted",quote:"fixture-quote",case:"fixture-case",intakeVersion:"fixture-intake",accepted:true,status:"accepted",total:6999,currency:"USD",acceptedDay:"2026-12-01"};
const payment={...common,provider:"stripe",verified:true,fresh:true,reference:"fixture-payment",status:"paid",uniqueOrder:true,quote:order.quote,amount:order.total,currency:order.currency,refund:"none",dispute:"none",paidDay:"2026-12-02"};
const intake={...common,case:order.case,version:order.intakeVersion,accepted:true,safety:"clear",acceptedDay:"2026-12-03"};
const approval={...common,case:order.case,intakeVersion:intake.version,service:order.service,terms:order.terms,humanApproved:true,verified:true,approvalId:"fixture-approved",reference:ref,snapshotHash:"a".repeat(64),approvedDay:"2026-12-04"};
const delivery={...common,verified:true,fresh:true,recipient:common.owner,restricted:true,publicOrigin:false,privateCache:false,isolatedCopy:true,readback:true,right:"verified",record:"fixture-delivery",reference:ref,snapshotHash:approval.snapshotHash,approvalId:approval.approvalId,deliveredDay:"2026-12-05"};
const catalog={verified:true,fresh:true,service:order.service,kind:"personalized",admitted:true,mappingRevision:"fixture-map"};
const e={identity,catalog,order,payment,intake,approval,delivery},before=JSON.stringify(e);
const good=reconcilePrivatePlan(req,e);t(good.status==="fictional-reference-eligible"&&!good.deliveryEnabled&&!good.releaseAdmission,"fictional reference only");t(JSON.stringify(e)===before,"read only");
for(const [group,patch] of [
 ["identity",{actor:"fixture-other"}],["identity",{tenant:"fixture-other"}],["identity",{online:false}],["identity",{fresh:false}],["identity",{verified:false}],["identity",{role:"coach"}],
 ["catalog",{service:"fixture-unmapped"}],["catalog",{admitted:false}],["catalog",{fresh:false}],["catalog",{kind:"coached"}],
 ["order",{terms:null}],["order",{accepted:false}],["order",{owner:"fixture-other"}],["order",{status:"cancelled"}],["order",{total:0}],["order",{currency:"EUR"}],
 ["payment",{verified:false}],["payment",{fresh:false}],["payment",{status:"pending"}],["payment",{uniqueOrder:false}],["payment",{amount:7000}],["payment",{currency:"EUR"}],["payment",{refund:"partial"}],["payment",{dispute:"open"}],["payment",{quote:"fixture-other"}],["payment",{paidDay:"2026-11-30"}],
 ["intake",{version:"fixture-other"}],["intake",{safety:"hold"}],["intake",{case:"fixture-other"}],["intake",{accepted:false}],
 ["approval",{humanApproved:false}],["approval",{terms:"fixture-new-terms"}],["approval",{service:"fixture-other"}],["approval",{intakeVersion:"fixture-old"}],["approval",{reference:{...ref,revision:"fixture-r2"}}],["approval",{approvedDay:"2026-12-01"}],
 ["delivery",{recipient:"fixture-other"}],["delivery",{restricted:false}],["delivery",{publicOrigin:true}],["delivery",{privateCache:true}],["delivery",{isolatedCopy:false}],["delivery",{readback:false}],["delivery",{right:"unknown"}],["delivery",{snapshotHash:"b".repeat(64)}],["delivery",{approvalId:"fixture-other"}],["delivery",{deliveredDay:"2026-12-01"}],["delivery",{fresh:false}]
])t(reconcilePrivatePlan(req,{...e,[group]:{...e[group],...patch}}).status==="review",group+JSON.stringify(patch));
t(reconcilePrivatePlan({...req,approvedFixture:true},e).status==="review","no imported entitlement flag");
t(reconcilePrivatePlan({...req,rawReference:req.rawReference.replace(/}$/ ,',"paid":true}')},e).status==="review","no payment field in reference");
const vr={...common,asOf:"2026-12-07"},vo={...order,kind:"video-review"},agreement={...common,verified:true,terms:vo.terms,service:vo.service,schedule:"fixture-schedule",scheduleAccepted:true,type:"exercise",count:3,firstDay:"2026-12-04",lastDay:"2026-12-31",followups:1,maxAngles:2,maxSeconds:60,refundRule:"fixture-accepted-refund-rule"};
const credits=[{id:"fixture-credit-a",state:"available",task:null,followupsUsed:0},{id:"fixture-credit-b",state:"submitted",task:"fixture-task-b",followupsUsed:0},{id:"fixture-credit-c",state:"delivered",task:"fixture-task-c",followupsUsed:1}],ve={identity,order:vo,payment,agreement,credits};
const video=reviewVideoOrder(vr,ve);t(video.status==="fictional-review-window"&&video.counts.available===1&&video.counts.delivered===1&&video.eligibleToRequest&&!video.consumeCredit&&!video.refundEnabled&&!video.deliveryEnabled,"projection only");
t(reviewVideoOrder({...vr,asOf:agreement.lastDay},ve).eligibleToRequest,"explicit last agreed day");
t(!reviewVideoOrder({...vr,asOf:"2027-01-01"},ve).eligibleToRequest,"after agreed window held");
t(!reviewVideoOrder({...vr,asOf:"2026-12-03"},ve).eligibleToRequest,"before agreed window held");
t(reviewVideoOrder({...vr,asOf:"2027-01-01"},{...ve,agreement:{...agreement,lastDay:"2027-12-02"}}).eligibleToRequest,"different accepted order window preserved");
for(const patch of [{terms:"fixture-new"},{scheduleAccepted:false},{lastDay:null},{refundRule:null},{count:5},{maxAngles:null},{maxSeconds:0},{followups:-1}])t(reviewVideoOrder(vr,{...ve,agreement:{...agreement,...patch}}).status==="review","agreement mismatch");
for(const patch of [{status:"pending"},{uniqueOrder:false},{refund:"partial"},{dispute:"open"},{amount:1}])t(reviewVideoOrder(vr,{...ve,payment:{...payment,...patch}}).status==="review","video payment mismatch");
for(const rows of [[credits[0],credits[0],credits[2]],[...credits.slice(0,2),{...credits[2],task:credits[1].task}],[{...credits[0],task:"fixture-task"},...credits.slice(1)],[credits[0],{...credits[1],followupsUsed:1},credits[2]],[credits[0],credits[1],{...credits[2],followupsUsed:2}]])t(reviewVideoOrder(vr,{...ve,credits:rows}).status==="review","invalid credit");
const uncertain=reviewVideoOrder(vr,{...ve,credits:[credits[0],{...credits[1],state:"uncertain"},credits[2]]});t(!uncertain.eligibleToRequest&&uncertain.counts.uncertain===1,"uncertain delivery preserved no retry");
t(reviewVideoOrder(vr,{...ve,identity:{...identity,actor:"fixture-other"}}).status==="review","other owner denied");
console.log(JSON.stringify({checks,scope:"fictional commercial admission and credit projection",releaseAdmission:false}));
