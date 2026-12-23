import assert from "node:assert/strict";
import { runTests } from "./manual-workout-candidate.mjs";
import {manualGroupingCandidateTests} from "./manual-grouping-candidate.test.mjs";
import {manualSetCustomizationTests} from "./manual-set-customization-candidate.test.mjs";
import {personalIntervalTimerTests} from "./personal-interval-timer.test.mjs";
import {replacementTargetReviewTests} from "./replacement-target-review.test.mjs";
const results=[...runTests(),...manualGroupingCandidateTests(),...manualSetCustomizationTests(),...personalIntervalTimerTests(),...replacementTargetReviewTests()];
for(const result of results)console.log((result.pass?"PASS ":"FAIL ")+result.name);
assert.equal(results.every(result=>result.pass),true,JSON.stringify(results,null,2));
