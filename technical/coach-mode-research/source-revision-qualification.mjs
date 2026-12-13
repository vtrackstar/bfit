// Native research qualification entrypoint. Node's SHA-256 is used for canonical digest equality.
// No persistence, assignment, real athlete data, or authorization.
import {createHash} from "node:crypto";
import {typedDose,typedPlanTable,typedPlanMerge} from "./typed-plan-interchange.mjs";
import {occurrenceReview,occurrenceTests} from "./occurrence-identity-review.mjs";
import {batchOccurrenceReview,batchTests} from "./batch-occurrence-review.mjs";
import {roundtripMerge,roundtripTests} from "./roundtrip-merge-preview.mjs";
import {sourceRevisionPreview,sourceRevisionTests} from "./source-revision-preview.mjs";
import {freshSourceTests} from "./fresh-source-revision.mjs";
import {createProfile,previewProfile,profileTests} from "./coach-layout-profile.mjs";
import {workbookProfilePreview,workbookProfileTests} from "./workbook-profile-bridge.mjs";
import {reviewWorkbookCoverage,coverageTests} from "./workbook-coverage-review.mjs";
import {reviewedWeekGrid,reviewedWeekGridTests} from "./reviewed-week-grid.mjs";
import {mixedWorkbookReview,mixedWorkbookTests} from "./mixed-workbook-review.mjs";
const digest=s=>createHash("sha256").update(s,"utf8").digest("hex");
const deps={digest,typedDose,typedPlanTable,typedPlanMerge,occurrenceReview,batchOccurrenceReview,roundtripMerge,sourceRevisionPreview,createProfile,previewProfile,workbookProfilePreview,reviewWorkbookCoverage,reviewedWeekGrid,mixedWorkbookReview};
const checks=[...occurrenceTests(),...batchTests(occurrenceReview),...roundtripTests(),...profileTests(typedDose),...workbookProfileTests(deps),...coverageTests(),...reviewedWeekGridTests(typedDose),...mixedWorkbookTests(deps),...sourceRevisionTests(deps),...freshSourceTests(deps)];
for(const t of checks)console.log((t.pass?"PASS ":"FAIL ")+t.name);
console.log(checks.filter(t=>t.pass).length+"/"+checks.length);
if(checks.some(t=>!t.pass))process.exitCode=1;
