// Build and request-clock smoke; actual native-origin replay is a separate gate.
import assert from "node:assert/strict";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {makeReviewClock} from "./request-local-review-clock.fixture.mjs";
const original=Date,tz=process.env.TZ;
const samples=[["2026-12-10T04:59:59.000Z","2026-12-09"],["2026-12-10T05:00:00.000Z","2026-12-10"],["2026-03-08T04:59:59.000Z","2026-03-07"],["2026-03-08T05:00:00.000Z","2026-03-08"],["2026-07-01T03:59:59.000Z","2026-06-30"],["2026-07-01T04:00:00.000Z","2026-07-01"]];
const clocks=samples.map(([iso,day])=>{const v=makeReviewClock(Date.parse(iso));assert.equal(v.day,day);assert.equal(v.dayId,Date.parse(day+"T00:00:00Z")/86400000);assert(Object.isFrozen(v));return v;});
for(const n of [-1,NaN,Infinity,"0",1.5,253402300800000])assert.throws(()=>makeReviewClock(n));
const {createRequestSnapshotReview}=await import(pathToFileURL(join(process.env.RUNNER_TEMP,"bfit-request-clock-native-review-candidate","review.mjs")).href);
const a=createRequestSnapshotReview(clocks[0].epochMs),b=createRequestSnapshotReview(clocks[1].epochMs);
const answers=await Promise.all([a,b,a,b].map(async v=>{await Promise.resolve();return v.reviewRows([],1);}));
assert.deepEqual(answers,[false,false,false,false]);assert.equal(Date,original);assert.equal(process.env.TZ,tz);
console.log(JSON.stringify({audit:"request-local-native-clock-fixture",calendarCases:6,invalidClocks:6,invalidRowsDenied:4,sharedClockUnchanged:true,actualNativeParity:false,hostedRuntimeQualified:false,releaseAdmission:false}));
