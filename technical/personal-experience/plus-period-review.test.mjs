import assert from "node:assert/strict";
import {reviewPersonalPeriods} from "./plus-period-review.mjs";
const period={startDay:"2026-12-01",endDay:"2027-01-01"};
const row=(id,status,day)=>({id,status,startedAt:day+"T10:00:00.000Z",completedAt:status==="active"?null:day+"T11:00:00.000Z"});
// Include two finalized attempts on one day, an unfinished attempt, a prior-period observation and an exclusive-end observation.
const attempts=[row("a","completed","2026-12-01"),row("b","completed-with-skips","2026-12-01"),row("c","active","2026-12-15"),row("d","completed","2026-11-01"),row("e","completed","2027-01-01")];
const input={status:"ready",revision:7,attempts};const before=JSON.stringify(input);
const result=reviewPersonalPeriods(input,period);
// Protect equal-length UTC periods, distinct completion days, separate partial completions and immutable input.
assert.equal(result.status,"ready");assert.deepEqual(result.current,{recordedCompleted:2,completedWithSkips:1,fullyCompleted:1,daysWithCompletion:1,activeStarted:1});assert.equal(result.prior.recordedCompleted,1);assert.equal(result.priorPeriod.startDay,"2026-10-31");assert.equal(result.deltaRecordedCompletions,1);assert.equal(JSON.stringify(input),before);
// A validated empty inventory has zero recorded completions; unavailable inventory is a distinct state.
const empty=reviewPersonalPeriods({...input,attempts:[]},period);assert.equal(empty.current.recordedCompleted,0);assert.match(empty.summary,/recorded/);
// Reject duplicate identities, unavailable revision and impossible or inconsistent timestamps.
for(const change of [{status:"missing"},{revision:null},{attempts:[attempts[0],attempts[0]]},{attempts:[{...attempts[0],completedAt:null}]},{attempts:[{...attempts[0],completedAt:"2026-12-01T01:00:00.000Z"}]},{attempts:[{...attempts[0],startedAt:"2026-02-30T10:00:00.000Z"}]}])assert.equal(reviewPersonalPeriods({...input,...change},period).status,"unavailable");
// The date-range guard rejects impossible calendar dates, unsupported lengths and empty intervals.
for(const p of [{startDay:"2026-02-30",endDay:"2026-03-03"},{startDay:"2026-01-01",endDay:"2027-01-01"},{startDay:"2026-12-01",endDay:"2026-12-01"}])assert.equal(reviewPersonalPeriods(input,p).status,"unavailable");
console.log("Plus recorded Personal period review: scope, boundaries, counts and missing data passed");
