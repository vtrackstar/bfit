import { previewImport, runTests as delimitedTests } from "./preview-delimited.mjs";
import { runTests as draftTests } from "./assemble-review-draft.mjs";
import { runTests as programContractTests } from "./program-contract-candidate.mjs";
import { runTests as trainingPlanProgramTests } from "./training-plan-program-candidate.mjs";
import { runTests as trainingPlanPrescriptionTests } from "./training-plan-prescription-review.mjs";
import { runTests as trainingPlanConversionTests } from "./training-plan-native-conversion-candidate.mjs";
import { runTests as trainingPlanPersonalTests } from "./training-plan-personal-program-candidate.mjs";
import { runTests as personalRecordTests } from "./personal-records-candidate.mjs";
import { runTests as nativeRunnerTests } from "./native-session-runner-candidate.mjs";
import { runTests as engineContractTests } from "./workout-engine-contract.mjs";
import { runTests as engineExecutionTests } from "./workout-engine-execution-candidate.mjs";
import { runPersonalEngineRunnerTests } from "./personal-engine-runner-candidate.mjs";
import { runTests as productionPersonalValidationTests } from "./personal-records-production-validation.test.mjs";
import { trainingPlanInterpreterTests } from "./interpret-training-plan-xlsx.mjs";
import { dailyPlanInterpreterTests } from "./interpret-daily-plan-xlsx.mjs";
import { runDailyColumnTrainingPlanTests } from "./interpret-daily-column-training-plan-xlsx.mjs";
import { athleteHorizontalInterpreterTests } from "./interpret-athlete-horizontal-xlsx.mjs";
import { weeklyMatrixInterpreterTests } from "./interpret-weekly-matrix-xlsx.mjs";
import { ethanCalendarInterpreterTests } from "./interpret-ethan-calendar-xlsx.mjs";
import { paragraphWorkoutDocxTests } from "./interpret-paragraph-workout-docx.mjs";
import { ampmWorkoutPlanTests } from "./interpret-ampm-workout-plan-xlsx.mjs";
import { legacyMergedGridTests } from "./interpret-legacy-merged-training-grid.test.mjs";
import { xlsxAssemblyRegressionTests } from "./assemble-xlsx-review-draft.test.mjs";

import { manualLibraryPickerTests } from "./manual-library-picker.test.mjs";

import { runningSessionPlannerTests } from "./running-session-planner.test.mjs";

import {manualGroupingCandidateTests} from "./manual-grouping-candidate.test.mjs";

import {manualSetCustomizationTests} from "./manual-set-customization-candidate.test.mjs";

import {personalIntervalTimerTests} from "./personal-interval-timer.test.mjs";

import {replacementTargetReviewTests} from "./replacement-target-review.test.mjs";

const suites = [
  ["Replacement target review only",replacementTargetReviewTests],
  ["Local interval timer clock and transitions",personalIntervalTimerTests],
  ["Individual manual set prescriptions",manualSetCustomizationTests],
  ["Manual grouping and exact alternating execution",manualGroupingCandidateTests],
  ["Running timeline and bounded randomized fartlek",runningSessionPlannerTests],
  ["Manual exercise library selection",manualLibraryPickerTests],
  ["Delimited CSV/TSV", () => delimitedTests(previewImport)],
  ["Session assembly", draftTests],
  ["Program contract", programContractTests],
  ["Training Plan program candidate", trainingPlanProgramTests],
  ["Training Plan workbook", trainingPlanInterpreterTests],
  ["Simple 56-day daily plan workbook", dailyPlanInterpreterTests],
  ["College Jumper 56-day daily-column workbook", runDailyColumnTrainingPlanTests],
  ["Training Plan prescription parser", trainingPlanPrescriptionTests],
  ["Training Plan legacy conversion", trainingPlanConversionTests],
  ["Training Plan Personal + engine candidates", trainingPlanPersonalTests],
  ["Athlete horizontal workbook", athleteHorizontalInterpreterTests],
  ["Merged athlete workbook", legacyMergedGridTests],
  ["XLSX review assembly", xlsxAssemblyRegressionTests],
  ["Weekly matrix workbook", weeklyMatrixInterpreterTests],
  ["Ethan phase/microcycle calendar", ethanCalendarInterpreterTests],
  ["Paragraph and weekly-table DOCX", paragraphWorkoutDocxTests],
  ["56-day AM/PM workout plan", ampmWorkoutPlanTests],
  ["Personal records and history", personalRecordTests],
  ["Production Personal record validation", productionPersonalValidationTests],
  ["Legacy native runner", nativeRunnerTests],
  ["Shared workout engine contract", engineContractTests],
  ["Shared workout engine execution", engineExecutionTests],
  ["Personal shared-engine runner bridge", runPersonalEngineRunnerTests]
];

const summary=[];
for(const [name,run] of suites){
  try{
    const result=run();
    const entries=Array.isArray(result)?result:Array.isArray(result?.results)?result.results:[];
    const failed=Number.isFinite(result?.failed)?result.failed:entries.filter(item=>!item.pass).length;
    const passed=Number.isFinite(result?.passed)?result.passed:entries.filter(item=>item.pass).length;
    summary.push({suite:name,passed,failed,results:entries.filter(item=>!item.pass)});
  }catch(error){
    summary.push({suite:name,passed:0,failed:1,error:String(error?.stack??error).slice(0,2000)});
  }
}
const totals=summary.reduce((acc,item)=>({passed:acc.passed+item.passed,failed:acc.failed+item.failed}),{passed:0,failed:0});
console.log(JSON.stringify({totals,suites:summary},null,2));
if(totals.failed>0)process.exitCode=1;
