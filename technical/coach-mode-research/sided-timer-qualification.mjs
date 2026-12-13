// Research-only native regression entrypoint; no production or actual history writes.
import {typedDose,selectedStrengthLine,typedPlanTable,typedPlanMerge,typedDoseTests} from "./typed-plan-interchange.mjs";
import {groupedDose,groupedSourceLine,groupedProjection,groupedPlan,groupedMerge,groupedTests} from "./grouped-plan-interchange.mjs";
import {coachBlockDose,coachBlockProjection,coachBlockTests} from "./coach-block-preview.mjs";
import {relativeLoadPreview,relativeLoadTests} from "./relative-load-preview.mjs";
import {visitManifest,visitManifestTests} from "./visit-manifest-preview.mjs";
import {workoutLedgerPreview,workoutLedgerTests} from "./workout-ledger-preview.mjs";
import {modalityManifest,modalityManifestTests} from "./modality-manifest-preview.mjs";
import {multimodalManifest,multimodalLedgerPreview,multimodalLedgerTests} from "./multimodal-ledger-preview.mjs";
import {roundtripMerge,roundtripTests} from "./roundtrip-merge-preview.mjs";
import {routineLibraryPreview,routineLibraryTests} from "./routine-library-preview.mjs";
import {routineAttemptTests} from "./routine-attempt-qualification.mjs";
import {sidedManifest,sidedLedgerPreview,sidedTests} from "./sided-execution-preview.mjs";
import {timerReplayPreview,timerReplayTests} from "./timer-replay-preview.mjs";
const deps={typedDose,selectedStrengthLine,typedPlanTable,typedPlanMerge,groupedDose,groupedSourceLine,groupedProjection,groupedPlan,groupedMerge,coachBlockDose,coachBlockProjection,relativeLoadPreview,visitManifest,workoutLedgerPreview,modalityManifest,multimodalManifest,multimodalLedgerPreview,roundtripMerge,routineLibraryPreview,sidedManifest,sidedLedgerPreview,timerReplayPreview};
const checks=[...typedDoseTests(roundtripMerge),...groupedTests(roundtripMerge,typedDose),...roundtripTests(),...coachBlockTests(relativeLoadPreview),...relativeLoadTests(),...visitManifestTests(deps),...workoutLedgerTests(deps),...routineLibraryTests(deps),...routineAttemptTests(deps),...modalityManifestTests(deps),...multimodalLedgerTests(deps),...sidedTests(deps),...timerReplayTests(deps)];
for(const t of checks)console.log((t.pass?"PASS ":"FAIL ")+t.name);
console.log(checks.filter(t=>t.pass).length+"/"+checks.length);
if(checks.some(t=>!t.pass))process.exitCode=1;
