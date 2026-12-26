// Explicit manual correction of otherwise unclassified source rows.
// All original text and line identities remain unchanged. No inference or save authority.
const count=(x,max)=>Number.isSafeInteger(x)&&x>0&&x<=max;
const bounded=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
const copy=x=>JSON.parse(JSON.stringify(x));
export function previewHistoricalManualCorrection(state,command){
 if(state?.status!=='REVIEW_REQUIRED'||command?.expectedRevision!==state.revision)throw Error('Stale manual review');
 const rows=state.review.rows,row=rows[command.line-1];
 if(!row||row.line!==command.line||!(row.kind==='unclassified'||row.manualOriginal?.kind==='unclassified'))throw Error('Only unclassified or manually corrected source lines can be edited here');
 const original=row.manualOriginal??row;
 if(!original.raw.trim())throw Error('Blank lines are not workout records');
 if(!['note','exercise','result','restore'].includes(command.kind))throw Error('Choose a manual correction type');
 if(row.kind==='exercise-candidate'&&rows.some(r=>r.line!==row.line&&r.exerciseLine===row.line)&&command.kind!=='exercise')throw Error('This heading is used by other results. Restore those results before changing the heading type.');
 let corrected;
 if(command.kind==='restore')corrected=copy(original);
 else if(command.kind==='note')corrected={...original,kind:'note-candidate',manualOriginal:copy(original),manualConfirmed:true};
 else{
  const date=rows[command.dateLine-1];
  if(date?.kind!=='date-candidate'||date.line>=row.line||rows.some(r=>r.kind==='date-candidate'&&r.line>date.line&&r.line<row.line))throw Error('Choose the preceding date heading for this source block');
  if(command.kind==='exercise'){
   if(typeof command.label!=='string'||!command.label.trim()||command.label.length>240)throw Error('Enter the exercise name as performed');
   corrected={...original,kind:'exercise-candidate',dateLine:date.line,exerciseLine:row.line,label:command.label.trim(),qualifier:null,libraryId:null,loadContext:null,manualOriginal:copy(original),manualConfirmed:true};
  }else{
   const heading=rows[command.exerciseLine-1];
   if(heading?.kind!=='exercise-candidate'||heading.dateLine!==date.line||heading.line>=row.line)throw Error('Choose a preceding exercise heading in the same date block');
   if(!count(command.count,100)||!(command.reps===null||count(command.reps,1000))||!['unknown','working','warmup'].includes(command.role))throw Error('Confirm set count, repetitions and role');
   if(!(command.sideBasis===null||['per-leg','per-arm','per-side'].includes(command.sideBasis)))throw Error('Confirm repetition side convention');
   const height=command.height??null,load=command.load??null;
   if(height&&(!bounded(height.value,10000)||height.value<=0||!['in','cm','m'].includes(height.unit)))throw Error('Confirm height and unit');
   if(command.reps===null&&!height)throw Error('Enter repetitions or a recorded height');
   if(load&&(!bounded(load.amount,10000)||!['lb','kg'].includes(load.unit)||!['combined','per-implement','per-side','machine-display'].includes(load.basis)))throw Error('Confirm resistance amount, unit and basis');
   corrected={...original,kind:'set-candidate',dateLine:date.line,exerciseLine:heading.line,manualConfirmed:true,manualOriginal:copy(original),observation:{count:command.count,reps:command.reps,sideBasis:command.sideBasis,load:load?{amount:load.amount,unit:load.unit,basis:load.basis}:null,height:height?{value:height.value,unit:height.unit}:null,manualRole:command.role,provenance:'imported-unverified'}};
  }
 }
 return {status:'CONFIRM_REQUIRED',revision:state.revision,command:copy(command),original:original.raw,corrected,saveAuthorized:false};
}
export function confirmHistoricalManualCorrection(state,preview,{confirmed=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED')throw Error('Explicit manual correction confirmation required');
 const fresh=previewHistoricalManualCorrection(state,preview.command);
 if(JSON.stringify(fresh)!==JSON.stringify(preview))throw Error('Manual correction preview changed');
 const rows=state.review.rows.map(r=>r.line===fresh.corrected.line?fresh.corrected:r);
 return {...state,revision:state.revision+1,review:{...state.review,rows},saveAuthorized:false,executionAuthorized:false};
}
