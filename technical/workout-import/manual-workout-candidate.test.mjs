import assert from "node:assert/strict";
import { runTests } from "./manual-workout-candidate.mjs";
import {manualGroupingCandidateTests} from "./manual-grouping-candidate.test.mjs";
const results=[...runTests(),...manualGroupingCandidateTests()];
for(const result of results)console.log((result.pass?"PASS ":"FAIL ")+result.name);
assert.equal(results.every(result=>result.pass),true,JSON.stringify(results,null,2));
