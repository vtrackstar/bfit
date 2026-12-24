// Imported history appendix for the separate Plus report pipeline.
// No native report mutation, raw notes, individualized recommendations or release admission.
import {projectHistoricalProgress} from './history-progress-projection.mjs';
const limit=200,chartLimit=12;
const basis=x=>({'combined':'Total combined','per-implement':'Per implement','per-side':'Per side','machine-display':'Machine display'}[x]??x??'Not recorded');
const role=x=>({working:'Working',unknown:'Role not recorded',warmup:'Warm-up'}[x]??'Not recorded');
const side=x=>x??'Not specified';
const table=(name,description,headers,rows)=>({name,description,headers,rows:rows.slice(0,limit),totalRows:rows.length,omitted:Math.max(0,rows.length-limit),empty:'No eligible imported observations in this period'});
const guide=(name,definition,why,limitation)=>({name,definition,why,limit:limitation});
export function buildImportedHistoryReportAppendix(ledger,catalog,{start,end}={}){
 const p=projectHistoricalProgress(ledger,catalog,{start,end});
 const tables=[
 table('Imported history summary','User-reviewed imported observations only. Not BFIT program completions or adherence.',['Metric','Recorded value'],[['Imported sessions',p.sessions],['Imported training days',p.recordedDays],['Imported results',p.results],['Working results',p.roles.working],['Warm-up results',p.roles.warmup],['Role not recorded',p.roles.unknown],['Catalog-matched results',p.coverage.eligible],['Unavailable exercise identity',p.coverage.unavailable],['Sessions in source batches with omissions',p.sessionsInBatchesWithOmissions]]),
 table('Imported activity calendar','Dates with imported results only; absent days are not missed sessions.',['Date','Imported sessions','Imported results'],p.days.map(d=>[d.date,d.sessions,d.results])),
 table('Imported exercise breakdown','Scalar, per-limb and asymmetric repetition counts remain separate.',['Exercise','Results','Working','Warm-up','Unknown role','Scalar reps','Per-limb reps (not doubled)','Left reps','Right reps','Unknown reps'],p.exercises.map(e=>[e.name,e.results,e.roles.working,e.roles.warmup,e.roles.unknown,e.repetitions.scalar,e.repetitions.perLimb,e.repetitions.left,e.repetitions.right,e.repetitions.unknown])),
 table('Imported resistance work','Logged load × repetitions, in original unit and basis. No mixed-unit sum or total tonnage estimate.',['Exercise','Unit','Load basis','Side basis','Role','Comparable sets','Load × reps'],p.loadTimesReps.map(v=>[v.name,v.unit,basis(v.basis),side(v.sideBasis),role(v.role),v.sets,v.loadTimesReps])),
 table('Imported comparable load history','Daily highest logged load at the same rep count, unit, exercise, side, load basis and role.',['Exercise','Reps','Unit','Load basis','Side basis','Role','Date','Load'],p.loadSeries.flatMap(s=>s.points.map(v=>[s.name,s.reps,s.unit,basis(s.basis),side(s.sideBasis),role(s.role),v.date,v.value]))),
 table('Imported logged heights','Recorded height measurements. Box height is not measured vertical jump height.',['Exercise','Unit','Role','Date','Height'],p.heightSeries.flatMap(s=>s.points.map(v=>[s.name,s.unit,role(s.role),v.date,v.value]))),
 table('Imported source coverage','Omissions across all imported source batches, not assigned to this date range. Original notes are not included.',['Omission category','All-time count'],Object.entries(p.allBatchOmissions).map(([k,v])=>[k,v]))
 ];
 const candidates=p.loadSeries.filter(s=>s.points.length>=2).map(s=>({kind:'history',section:'Imported comparable load history',title:s.name+' / '+s.reps+' reps',unit:s.unit,context:basis(s.basis)+' / '+side(s.sideBasis)+' / '+role(s.role),points:s.points,start,end,description:'Highest logged load per recorded day at the same repetition count. Missing days are gaps. Imported values are not independently verified.'}));
 const heights=p.heightSeries.filter(s=>s.points.length>=2).map(s=>({kind:'history',section:'Imported logged heights',title:s.name+' / logged height',unit:s.unit,context:role(s.role),points:s.points,start,end,description:'Recorded heights in the original unit, not a vertical-jump estimate.'}));
 // Reserve some chart capacity for height results; do not let strength erase all other history.
 const charts=[];for(let i=0;charts.length<chartLimit&&(i<candidates.length||i<heights.length);i++){if(candidates[i])charts.push(candidates[i]);if(heights[i]&&charts.length<chartLimit)charts.push(heights[i]);}
 const education=[
 guide('Imported history summary','Counts of user-reviewed imported sessions, days and results.','Documents older training exposure that may predate BFIT.','Does not establish native completion, adherence, streaks or independently verified performance.'),
 guide('Imported activity calendar','Calendar dates on which imported training results exist.','Shows the spacing of available historical observations.','A missing date is not evidence of rest or missed training.'),
 guide('Imported exercise breakdown','Counts of mapped results and repetition types by exercise.','Shows which movements have usable historical records.','Left, right and per-limb repetitions are not doubled or treated as equivalent.'),
 guide('Imported resistance work','Logged resistance multiplied by recorded repetitions for comparable sets.','Can describe changes in recorded resistance work under the same convention.','Not mechanical work, total lifted mass or a measure of muscle growth. Warm-ups and segmented/asymmetric sets are excluded.'),
 guide('Imported comparable load history','Daily best logged load at identical exercise, rep count, unit, role and loading basis.','Shows changes in like-for-like recorded performances.','Not a measured change in maximum strength, and unknown-role sets stay separate.'),
 guide('Imported logged heights','Recorded heights from the reviewed source.','Preserves height-related training observations.','Box height does not establish vertical displacement or jumping ability.'),
 guide('Imported source coverage','Counts of held, unselected or otherwise excluded source lines across all imported batches.','Shows why the report might not represent every old workout.','No omission is treated as zero or assigned to an unknown training date.')
 ];
 const comparisons=p.loadSeries.filter(s=>s.points.length>=2).map(s=>({exerciseId:s.exerciseId,label:s.name+' / '+s.reps+' reps',unit:s.unit,context:basis(s.basis)+' / '+side(s.sideBasis)+' / '+role(s.role),first:s.first,last:s.last,best:s.best,change:s.change,changePercent:s.changePercent,interpretation:'First and last daily best recorded loads in the selected period; descriptive, not a strength-gain measurement.'}));
 return {status:'ready',version:'imported-history-appendix-v1',source:'user-reviewed-import',historyRevision:ledger.revision,start,end,tables,charts,omittedCharts:candidates.length+heights.length-charts.length,education,comparisons:comparisons.slice(0,limit),omittedComparisons:Math.max(0,comparisons.length-limit),limitations:p.limitations,releaseAdmission:false};
}
