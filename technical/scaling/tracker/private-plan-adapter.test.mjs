import test from "node:test";
import assert from "node:assert/strict";
import {bindPrivatePlan,freezePrescription,evaluatePrescription} from "./private-plan-adapter.mjs";
const source={plans:[{plan_id:"bfit-premade-hypertrophy-3d",plan_version:"test",duration_weeks:12,days_per_week:3,required_sessions:36,sessions:Array.from({length:36},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/3)+1,planned_day:2*(i%3)+1,required:true,title:"Synthetic session",exercises:[{exercise_id:"example-a",sets_default:2,sets_entry_option:1,sets_min_recovery_option:1,sets_cap:3},{exercise_id:"example-b",sets_default:2,sets_entry_option:1,sets_min_recovery_option:1,sets_cap:2}]}))}]};
const options={planId:source.plans[0].plan_id,planVersion:"test",planInstanceId:"synthetic-review",coachVerified:true};
test("exact version, actual owner-approved identity and no denominator shrinking",()=>{
 const p=bindPrivatePlan(source,options),s=p.sessions[0],standard=freezePrescription(s),reduced=freezePrescription(s,{"example-a":"recovery","example-b":"entry"});
 assert.equal(p.sessions.length,36);
 assert.throws(()=>bindPrivatePlan(source,{...options,coachVerified:false}));
 assert.throws(()=>bindPrivatePlan(source,{...options,planVersion:"wrong"}));
 assert.throws(()=>freezePrescription(s,{"bad":"entry"}));
 assert.throws(()=>evaluatePrescription(standard,[{id:"example-a",planned:1,done:1},{id:"example-b",planned:1,done:1}]));
 assert.throws(()=>evaluatePrescription(standard,[{id:"example-a",planned:2,done:2}]));
 assert.equal(evaluatePrescription(standard,[{id:"example-a",planned:2,done:2},{id:"example-b",planned:2,done:1}]).credit,0.5);
 assert.equal(evaluatePrescription(standard,[{id:"example-a",planned:2,done:3},{id:"example-b",planned:2,done:0}]).credit,0);
 assert.equal(evaluatePrescription(reduced,[{id:"example-a",planned:1,done:1},{id:"example-b",planned:1,done:1}]).credit,1);
});
