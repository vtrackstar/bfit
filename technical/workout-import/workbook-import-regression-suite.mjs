import { runTests as workoutEngineContractTests } from "./workout-engine-contract.mjs";
import { runTests as workoutExecutionTests } from "./workout-engine-execution-candidate.mjs";
import { weeklyMatrixInterpreterTests } from "./interpret-weekly-matrix-xlsx.mjs";
import { athleteHorizontalInterpreterTests } from "./interpret-athlete-horizontal-xlsx.mjs";
import { dailyPlanInterpreterTests } from "./interpret-daily-plan-xlsx.mjs";
import { ethanCalendarInterpreterTests } from "./interpret-ethan-calendar-xlsx.mjs";
import { trainingPlanInterpreterTests } from "./interpret-training-plan-xlsx.mjs";
import { xlsxAssemblyRegressionTests } from "./assemble-xlsx-review-draft.test.mjs";

const suites=[
 ["shared workout engine contract",workoutEngineContractTests],
 ["typed workout execution",workoutExecutionTests],
 ["weekly matrix XLSX",weeklyMatrixInterpreterTests],
 ["athlete horizontal XLSX",athleteHorizontalInterpreterTests],
 ["daily 56-day plan XLSX",dailyPlanInterpreterTests],
 ["two-table Training Plan XLSX",trainingPlanInterpreterTests],
 ["XLSX review assembly",xlsxAssemblyRegressionTests]
];
export function runWorkbookImportRegressionSuite(){
 const results=[];
 for(const [suite,run] of suites){
  let checks=[];
  try{checks=run();}catch(error){checks=[{name:"suite execution",pass:false,error:String(error)}];}
  for(const check of checks)results.push({suite,...check});
 }
 return {total:results.length,passed:results.filter(item=>item.pass).length,failed:results.filter(item=>!item.pass).length,results};
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){
 const report=runWorkbookImportRegressionSuite();
 console.log(JSON.stringify(report,null,2));
 if(report.failed)process.exitCode=1;
}
