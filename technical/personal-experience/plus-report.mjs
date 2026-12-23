// Isolated candidate; not an entitlement check or production endpoint.
// Use validated local-store readbacks only, without exporting raw records.
import {reviewPersonalPeriods} from "./plus-period-review.mjs";
import {summarizeRecordedSets} from "./plus-set-observations.mjs";
export function buildPlusReport(readback,period){
 const review=reviewPersonalPeriods(readback,period),sets=summarizeRecordedSets(readback,period);
 if(review.status!=="ready"||sets.status!=="ready")return {status:"unavailable",reason:"Validated history and supported period required.",releaseAdmission:false};
 const fields=[["Completed workout attempts","recordedCompleted"],["Fully completed","fullyCompleted"],["Completed with skips","completedWithSkips"],["Days with recorded completion","daysWithCompletion"],["Currently active attempts started","activeStarted"]];
 const tables=[
 {name:"Overview",rows:[["BFIT recorded training review"],["Current start (UTC)",review.period.startDay],["Current end (exclusive)",review.period.endDay],["Prior start (UTC)",review.priorPeriod.startDay],["Prior end (exclusive)",review.priorPeriod.endDay],["Source revision",review.revision],["Calculation version","recorded-personal-review-v1"],["Summary",review.summary],[],["Recorded metric","Current period","Prior equal-length period"],...fields.map(([label,k])=>[label,review.current[k],review.prior[k]])]},
 {name:"Recorded work",rows:[["Recorded metric","Current period"],["Legacy recorded sets",sets.legacySets],["Legacy recorded repetitions",sets.legacyReps],["Typed completed work items",sets.typedWorkItems],["Typed skipped work items",sets.typedSkipped],[],["Load unit","Load basis","Side basis","Recorded sets","Repetitions","Recorded load × reps"],...sets.loadedGroups.map(g=>[g.unit,g.loadBasis,g.sideBasis,g.sets,g.repetitions,g.recordedLoadTimesRepetitions])]},
 {name:"Coverage",rows:[["Interpretation and limits"],...review.limitations.map(s=>[s]),...sets.limitations.map(s=>[s]),["Not included: nutrition, native guides, conditioning distance/duration, jumps, recovery, exercise-specific strength changes and other unqualified metrics."],["No medical or coaching assessment. Missing measurements are not zero."]]}
 ];
 return {status:"ready",version:"recorded-personal-review-v1",revision:review.revision,period:review.period,summary:review.summary,tables,releaseAdmission:false};
}
export const escapeReportXml=value=>String(value??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[s]));
export function renderPrintableReport(report){
 if(report?.status!=="ready"||report.version!=="recorded-personal-review-v1")throw Error("Report unavailable");
 const esc=escapeReportXml;
 const sections=report.tables.map(t=>'<section><h2>'+esc(t.name)+'</h2><table><tbody>'+t.rows.map(row=>'<tr>'+row.map((v,i)=>i===0?'<th scope="row">'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></section>').join("");
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFIT recorded training review</title><style>@page{margin:15mm}*{box-sizing:border-box}body{font:15px/1.5 system-ui,sans-serif;color:#18252c;background:white;max-width:900px;margin:24px auto;padding:0 18px}h1{font-size:28px}h2{font-size:19px;color:#234c64}section{margin:24px 0}table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #c6d1d5;overflow-wrap:anywhere}th{font-weight:600}tr{break-inside:avoid}@media print{body{margin:0;padding:0;font-size:10pt}h2{break-after:avoid}}</style></head><body><header><p>BFIT PERSONAL · REPORT REVIEW CANDIDATE</p><h1>Recorded training review</h1><p>'+esc(report.period.startDay)+' to '+esc(report.period.endDay)+' (end exclusive, UTC)</p><p>'+esc(report.summary)+'</p></header>'+sections+'<footer>Calculation version: '+esc(report.version)+' · Not a released paid report.</footer></body></html>';
}
