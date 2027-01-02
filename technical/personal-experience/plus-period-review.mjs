// Read-only candidate monthly review for validated Personal local-store
// readbacks. It describes recorded attempts, not all training, adherence,
// time exercised or physiological progress. No generated prescriptions.
import {validCivilDay} from "./welcome-activity.mjs";
const DAY=86400000;
function utcDay(s){return validCivilDay(s)?Date.parse(s+"T00:00:00.000Z"):NaN;}
function timestamp(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s))return NaN;const n=Date.parse(s);return Number.isFinite(n)&&new Date(n).toISOString()===s?n:NaN;}
const blank=()=>({recordedCompleted:0,completedWithSkips:0,fullyCompleted:0,daysWithCompletion:0,activeStarted:0});
export function reviewPersonalPeriods(readback,{startDay,endDay}={}){
 // This earlier attempt-review contract uses 1–31 UTC days and an exclusive end, unlike the later local-civil 30-day comparison.
 const start=utcDay(startDay),end=utcDay(endDay),length=(end-start)/DAY;
 const unavailable=reason=>({status:"unavailable",reason,releaseAdmission:false});
 if(!Number.isSafeInteger(length)||length<1||length>31)return unavailable("Select 1–31 UTC days; end day is exclusive");
 if(readback?.status!=="ready"||!Number.isSafeInteger(readback.revision)||readback.revision<0||!Array.isArray(readback.attempts)||readback.attempts.length>10000)return unavailable("Validated Personal records required");
 // Compare an immediately preceding period of equal length.
 const priorStart=start-length*DAY;if(priorStart<0)return unavailable("Prior comparison outside supported dates");
 // Track unique attempt IDs across the entire supplied inventory and distinct completion dates within each period.
 const current=blank(),prior=blank(),days=[new Set(),new Set()],ids=new Set();
 for(const a of readback.attempts){
  if(!a||typeof a.id!=="string"||!a.id||ids.has(a.id)||!["active","completed","completed-with-skips"].includes(a.status))return unavailable("Review requires valid unique attempts");
  ids.add(a.id);const started=timestamp(a.startedAt),completed=timestamp(a.completedAt);
  if(!Number.isFinite(started)|| (a.status==="active"?a.completedAt!==null:!Number.isFinite(completed)||completed<started))return unavailable("Attempt time is unavailable or invalid");
  // An unfinished attempt is counted by its start; a finalized attempt belongs to its recorded completion day.
  const t=a.status==="active"?started:completed;
  const index=t>=start&&t<end?0:t>=priorStart&&t<start?1:-1;
  if(index<0)continue;
  const p=index===0?current:prior;
  // An active start does not count as a completed workout or a completion day.
  if(a.status==="active"){p.activeStarted++;continue;}
  // Count finalized attempts including partial completions, but retain the fully completed and skipped-work counts separately.
  p.recordedCompleted++;p[a.status==="completed"?"fullyCompleted":"completedWithSkips"]++;
  days[index].add(Math.floor(t/DAY));
 }
 current.daysWithCompletion=days[0].size;prior.daysWithCompletion=days[1].size;
 // A difference in recorded completion counts is descriptive, not evidence of adherence or fitness change.
 const delta=current.recordedCompleted-prior.recordedCompleted;
 return {status:"ready",version:"personal-recorded-attempt-review-v1",revision:readback.revision,
  period:{startDay,endDay,days:length,basis:"UTC completion date; end exclusive"},priorPeriod:{startDay:new Date(priorStart).toISOString().slice(0,10),endDay:startDay,days:length},
  current,prior,deltaRecordedCompletions:delta,
  summary:current.recordedCompleted===0?"No completed Personal workout attempts are recorded for this period.":current.recordedCompleted+" completed Personal workout attempt"+(current.recordedCompleted===1?"":"s")+" recorded across "+current.daysWithCompletion+" day"+(current.daysWithCompletion===1?"":"s")+".",
  limitations:["Only recorded Personal workout attempts; native guides, external activity and unrecorded training are not included.","Completion with skipped work is counted separately. Completion counts do not measure exercise adherence, intensity or progress.","Active attempts are counted by their recorded start; current active state is not a completed workout."],releaseAdmission:false};
}
