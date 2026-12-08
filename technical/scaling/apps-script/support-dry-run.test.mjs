import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const c=vm.createContext({console});
vm.runInContext(readFileSync(new URL("./SupportDryRun.gs",import.meta.url),"utf8"),c);
const now="2026-12-06T15:00:00.000Z";
const enrollment={order_id:"SYN-1",sequence_instance_id:"A",payment_state:"paid",eligible:true,recipient_verified:true,
 delivered:true,start_confirmed:true,support_opt_out:false,paused:false,safety_hold:false,verified_at:now,start_at_utc:"2026-12-06T14:00:00.000Z",duration_weeks:4,sequence_approved:true};
const event={order_id:"SYN-1",sequence_instance_id:"A",kind:"welcome",week_index:0,due_at_utc:now,state:"queued",copy_approved:true,links_verified:true,promotional:false};
const decide=(e={},o={},quota=1)=>c.bfitDecideEvent_({...event,...e},{...enrollment,...o},now,quota,15);
test("ready is review only, no email authority",()=>{assert.equal(decide().state,"ready_for_review");assert.equal(decide().sendAllowed,false);c.bfitDryRunSelfTest();});
test("suppression and pause",()=>{
 for(const payment_state of ["refunded","disputed"])assert.equal(decide({},{payment_state}).state,"suppressed");
 assert.equal(decide({},{support_opt_out:true}).state,"suppressed");assert.equal(decide({},{paused:true}).reason,"paused");
 for(const safety_hold of [true,null,undefined,"false"])assert.equal(decide({},{safety_hold}).reason,"safety_hold_or_unknown");
});
test("missing delivery, start, approval, freshness or quota blocks",()=>{
 for(const k of ["eligible","recipient_verified","delivered","start_confirmed"])assert.equal(decide({},{[k]:false}).reason,"unverified_enrollment");
 assert.equal(decide({},{verified_at:"2026-12-06T14:00:00Z"}).reason,"invalid_or_stale_snapshot");
 assert.equal(decide({},{},0).reason,"quota");
 assert.equal(decide({promotional:true}).reason,"unapproved_copy_or_promotion");
});
test("future, overdue, replay, unknown week and conflicting identity",()=>{
 assert.equal(decide({due_at_utc:"2026-12-06T16:00:00Z"}).reason,"not_due");
 assert.equal(decide({due_at_utc:"2026-12-05T14:00:00Z"},{start_at_utc:"2026-12-05T13:00:00Z"}).reason,"late_event_review");
 assert.equal(decide({state:"claimed"}).reason,"reconcile_existing_state");
 assert.equal(decide({week_index:5}).reason,"unsupported_event");
 assert.equal(decide({order_id:"SYN-2"}).reason,"identity_mismatch");
});
test("stable keys and duplicate holds",()=>{
 assert.equal(c.bfitEventKey_(event),c.bfitEventKey_({...event,copy_version:"new"}));
 for(const [events,orders] of [[[event,event],[enrollment]],[[event],[enrollment,enrollment]]])
  assert.ok(c.bfitPlanDryRun_(events,orders,now,1).every(x=>x.reason==="duplicate_snapshot"&&!x.sendAllowed));
});

test("aggregate quota and overlapping sequence hold",()=>{
 const other={...enrollment,order_id:"SYN-2"},e2={...event,order_id:"SYN-2"};
 const r=c.bfitPlanDryRun_([event,e2],[enrollment,other],now,1);
 assert.equal(r[0].state,"ready_for_review");assert.equal(r[1].reason,"quota");
 assert.ok(r.every(x=>!x.sendAllowed));
 const next={...enrollment,sequence_instance_id:"B"},e3={...event,sequence_instance_id:"B"};
 assert.ok(c.bfitPlanDryRun_([event,e3],[enrollment,next],now,3).every(x=>x.reason==="duplicate_snapshot"));
});

test("mixed prior event inventory holds even if its enrollment is absent",()=>{
 const old={...event,sequence_instance_id:"B",state:"sent"};
 const r=c.bfitPlanDryRun_([event,old],[enrollment],now,2);
 assert.ok(r.every(x=>x.reason==="duplicate_snapshot"&&!x.sendAllowed));
 assert.equal(decide({},{payment_state:"partially_refunded"}).state,"suppressed");
 for(const limit of [0,16,NaN,Infinity])assert.equal(c.bfitDecideEvent_(event,enrollment,now,1,limit).reason,"invalid_freshness_limit");
});
