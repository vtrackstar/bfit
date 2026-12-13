// Research-only native ESM regression entrypoint, no writes.
import {typedDose} from "./typed-plan-interchange.mjs";
import {createProfile,previewProfile,profileTests} from "./coach-layout-profile.mjs";
import {workbookProfilePreview,workbookProfileTests} from "./workbook-profile-bridge.mjs";
import {suggestWorkbookProfiles,discoveryTests} from "./workbook-profile-discovery.mjs";
import {reviewWorkbookCoverage,coverageTests} from "./workbook-coverage-review.mjs";
import {nativePipelineTests} from "./native-review-pipeline.mjs";
import {reviewedWeekGrid,reviewedWeekGridTests} from "./reviewed-week-grid.mjs";
import {mixedWorkbookTests} from "./mixed-workbook-review.mjs";
import {groupOverrideTests} from "./group-override-preview.mjs";
import {roundtripTests} from "./roundtrip-merge-preview.mjs";
const deps={typedDose,createProfile,previewProfile,workbookProfilePreview,suggestWorkbookProfiles,reviewWorkbookCoverage,reviewedWeekGrid};
const tests=[...profileTests(typedDose),...workbookProfileTests(deps),...discoveryTests(createProfile),...coverageTests(),...nativePipelineTests(deps),...reviewedWeekGridTests(typedDose),...mixedWorkbookTests(deps),...groupOverrideTests(typedDose),...roundtripTests()];
for(const t of tests) console.log((t.pass?"PASS ":"FAIL ")+t.name);
console.log(tests.filter(t=>t.pass).length+"/"+tests.length);
if(tests.some(t=>!t.pass))process.exitCode=1;
