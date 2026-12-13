// Native entrypoint; fictional observations and read projections only.
import {typedDose,selectedStrengthLine,typedPlanTable,typedPlanMerge,typedDoseTests} from './typed-plan-interchange.mjs';
import {groupedDose,groupedSourceLine,groupedProjection,groupedPlan,groupedMerge,groupedTests} from './grouped-plan-interchange.mjs';
import {modalityManifest,modalityManifestTests} from './modality-manifest-preview.mjs';
import {multimodalManifest,multimodalLedgerPreview,multimodalLedgerTests} from './multimodal-ledger-preview.mjs';
import {sidedManifest,sidedLedgerPreview,sidedTests} from './sided-execution-preview.mjs';
import {workoutLedgerPreview,workoutLedgerTests} from './workout-ledger-preview.mjs';
import {actualCorrectionPreview,actualCorrectionTests} from './actual-correction-preview.mjs';
import {rosterSelector,rosterConfirmation,rosterTests} from './roster-selector-preview.mjs';
import {observationPreview,observationTests} from './observation-provenance-preview.mjs';
import {coachObservationSummary,coachObservationTests} from './coach-observation-summary.mjs';
import {replayObservation,observationReplayTests} from './observation-replay-preview.mjs';
const deps={typedDose,selectedStrengthLine,typedPlanTable,typedPlanMerge,groupedDose,groupedSourceLine,groupedProjection,groupedPlan,groupedMerge,modalityManifest,multimodalManifest,multimodalLedgerPreview,sidedManifest,sidedLedgerPreview,workoutLedgerPreview,actualCorrectionPreview,rosterSelector,rosterConfirmation,observationPreview,coachObservationSummary,replayObservation};
const tests=[...observationTests(),...coachObservationTests(deps),...observationReplayTests(deps),...rosterTests(),...modalityManifestTests(deps),...multimodalLedgerTests(deps),...sidedTests(deps),...actualCorrectionTests(deps)];
for(const t of tests)console.log((t.pass?'PASS ':'FAIL ')+t.name);
console.log(tests.filter(t=>t.pass).length+'/'+tests.length);
if(tests.some(t=>!t.pass))process.exitCode=1;
