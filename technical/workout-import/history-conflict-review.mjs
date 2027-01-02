// Review-only conflict queue. No source mutation, record creation or authorization.
import {reviewHistoricalText} from './history-text-review.mjs';
const norm=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
// Review options identify ambiguous notation, not permissions to invent missing measurements or dates.
const options={
 'box-notation':['ordinal-height-in','reps-height-in','hold'],
 'load-unit':['lb','kg','hold'],
 'rep-segments':['one-set-segments','separate-sets','hold'],
 'warmup-role':['warmup','working','unknown','hold'],
 'exercise-label':['hold'], // actual library selection requires a separate validated ID mapping
 'missing-year':['hold'] // dates require per-date calendar validation, not a global guessed year
};
export function buildHistoricalConflictQueue(text,reviewOptions={}){
 const review=reviewHistoricalText(text,reviewOptions);if(review.status==='HOLD')return review;
 const groups=new Map();
 const add=(row,type,scope)=>{
  // Group conflicts by issue type and normalized exercise heading for review convenience; individual source lines retain their identity.
  const key=JSON.stringify([type,scope]);if(!groups.has(key))groups.set(key,{key,type,scope,options:[...options[type]],members:[]});
  groups.get(key).members.push({line:row.line,raw:row.raw});
 };
 for(const row of review.rows){
  const heading=row.exerciseLine?review.rows[row.exerciseLine-1]:null;
  // A normalized heading is a grouping cue, not a canonical exercise ID.
  const scope=heading?norm(heading.raw):null;
  if(row.kind==='box-notation-candidate')add(row,'box-notation',scope);
  if(row.kind==='exercise-candidate'&&!row.libraryId)add(row,'exercise-label',scope);
  if(row.kind==='date-candidate'&&row.date.flags.includes('year-missing'))add(row,'missing-year','yearless-date-candidates');
  if(row.kind==='warmup-candidate')add(row,'warmup-role',scope);
  if(row.observation?.repSegments)add(row,'rep-segments',scope);
  if(row.observation?.load&&!row.observation.load.unit)add(row,'load-unit',scope);
 }
 return {status:'REVIEW_REQUIRED',sourceText:text,review,groups:[...groups.values()],authority:'none',saveAuthorized:false,executionAuthorized:false};
}
export function createConflictReview(text,reviewOptions={}){
 const q=buildHistoricalConflictQueue(text,reviewOptions);if(q.status==='HOLD')return q;
 return {...q,revision:0,decisions:[]};
}
export function applyConflictDecision(state,command){
 if(state?.status!=='REVIEW_REQUIRED'||!Number.isSafeInteger(state.revision)||!Array.isArray(state.decisions))throw Error('Invalid review state');
 // Reject a decision made against an earlier review state.
 if(command.expectedRevision!==state.revision)throw Error('Stale review revision');
 const group=state.groups.find(g=>g.key===command.groupKey);
 if(!group||!group.options.includes(command.choice))throw Error('Invalid conflict choice');
 if(!['one','remaining','selected'].includes(command.scope))throw Error('Invalid decision scope');
 // Keep decisions keyed by both conflict group and original line; one resolved field does not resolve another.
 const existing=new Map(state.decisions.map(d=>[JSON.stringify([d.groupKey,d.line]),d]));
 const members=new Set(group.members.map(m=>m.line));
 let lines;
 if(command.scope==='remaining')lines=[...members].filter(line=>!existing.has(JSON.stringify([group.key,line])));
 else if(command.scope==='one')lines=[command.line];
 else lines=command.lines;
 if(!Array.isArray(lines)||!lines.length||new Set(lines).size!==lines.length||lines.some(line=>!members.has(line)))throw Error('Invalid or empty selection');
 // Only an explicit single-item action may replace an earlier choice.
 for(const line of lines){
  const id=JSON.stringify([group.key,line]);
  if(existing.has(id)&&command.scope!=='one')throw Error('Bulk choice would overwrite a prior decision');
  existing.set(id,{groupKey:group.key,line,choice:command.choice,scope:command.scope});
 }
 return {...state,revision:state.revision+1,decisions:[...existing.values()],saveAuthorized:false,executionAuthorized:false};
}
// The same source pair can mean attempt ordinal or repetition count; height remains recorded box height, not vertical-jump performance.
export function previewBoxNotation(row,choice){
 if(row.kind!=='box-notation-candidate'||!options['box-notation'].includes(choice))throw Error('Invalid box notation');
 if(choice==='hold')return null;
 return {count:1,ordinal:choice==='ordinal-height-in'?row.pair.first:null,reps:choice==='reps-height-in'?row.pair.first:null,height:{value:row.pair.second,unit:'in'},provenance:'review-candidate'};
}
