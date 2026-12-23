// Local, bounded clarification grammar. Unrecognized language is retained for manual review.
import {applyConflictDecision,previewBoxNotation} from './history-conflict-review.mjs';
const examples={
 'box-notation':[
  ['The first number is reps and the second is box height in inches','reps-height-in'],
  ['The first number is the set number and the second is box height in inches','ordinal-height-in']],
 'load-unit':[['All unspecified weights are in pounds','lb'],['All unspecified weights are in kilograms','kg']],
 'rep-segments':[['The slash separates reps before and after a break in the same set','one-set-segments'],['The slash separates different sets','separate-sets']],
 'warmup-role':[['These are warm-up sets','warmup'],['These are working sets','working'],["I'm not sure whether these are warm-ups",'unknown']],
 'exercise-label':[['I mean flat dumbbell bench press',null]],
 'missing-year':[['The dates in this section are from 2024',null]]
};
const normalize=s=>s.toLowerCase().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
const patterns={
 'box-notation':[
  [/^(?:the )?first number (?:is|means) (?:the )?(?:reps|repetitions) (?:and|,) (?:the )?second (?:number )?(?:is|means) (?:the )?(?:box )?height in inches$/,'reps-height-in'],
  [/^(?:the )?first number (?:is|means) (?:the )?set number (?:and|,) (?:the )?second (?:number )?(?:is|means) (?:the )?(?:box )?height in inches$/,'ordinal-height-in']],
 'load-unit':[
  [/^(?:all )?(?:unspecified|unmarked|missing-unit) (?:weights|loads) (?:are|are in|use) (?:pounds|lbs|lb)$/,'lb'],
  [/^(?:all )?(?:unspecified|unmarked|missing-unit) (?:weights|loads) (?:are|are in|use) (?:kilograms|kg)$/,'kg']],
 'rep-segments':[
  [/^(?:the )?slash separates (?:reps|repetitions) before and after a break in (?:the )?same set$/,'one-set-segments'],
  [/^(?:the )?slash separates (?:different|separate) sets$/,'separate-sets']],
 'warmup-role':[
  [/^these are warm[ -]?up sets$/,'warmup'],
  [/^these are working sets(?:, not warm[ -]?ups)?$/,'working'],
  [/^i'm not sure whether these are warm[ -]?ups$/,'unknown']]
};
export function clarificationExamples(type){
 return (examples[type]??[]).map(([text,choice])=>({text,choice}));
}
function proposeChoice(group,text){
 const n=normalize(text);
 if(n==='leave these unresolved'||n==='keep for review'||n==='skip this conflict')return 'hold';
 return (patterns[group.type]??[]).find(([p])=>p.test(n))?.[1]??null;
}
function affectedPreview(row,group,choice){
 if(choice==='hold')return {action:'retain-source-only'};
 if(group.type==='box-notation')return previewBoxNotation(row,choice);
 if(group.type==='load-unit')return {load:{...row.observation.load,unit:choice}};
 if(group.type==='rep-segments')return {repSegments:row.observation.repSegments,interpretation:choice,reps:null};
 if(group.type==='warmup-role')return {role:choice};
 return null;
}
export function previewTypedClarification(state,{groupKey,text,scope='remaining',line,lines}={}){
 if(typeof text!=='string'||!text.trim()||text.length>500)throw Error('Clarification must contain 1–500 characters');
 const group=state.groups.find(g=>g.key===groupKey);if(!group)throw Error('Unknown group');
 const choice=proposeChoice(group,text);
 const base={text,groupKey,revision:state.revision,scopeLabel:group.scope,examples:clarificationExamples(group.type),saveAuthorized:false};
 if(!choice||!group.options.includes(choice))return {...base,status:'MANUAL_REVIEW',reason:'No supported unambiguous rule; retain clarification and choose a structured correction'};
 const command={expectedRevision:state.revision,groupKey,choice,scope,line,lines};
 // Dry run uses existing safeguards; no change to the original review state.
 const next=applyConflictDecision(state,command);
 const old=new Map(state.decisions.map(d=>[JSON.stringify([d.groupKey,d.line]),d.choice]));
 const selected=next.decisions.filter(d=>d.groupKey===groupKey&&(scope==='one'?d.line===line:!old.has(JSON.stringify([d.groupKey,d.line]))));
 return {...base,status:'CONFIRM_REQUIRED',choice,command,affected:selected.map(d=>{
  const row=state.review.rows[d.line-1];return {line:d.line,raw:row.raw,proposed:affectedPreview(row,group,choice)};
 })};
}
export function confirmTypedClarification(state,preview,{confirmed=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED'||preview.revision!==state.revision)throw Error('Explicit current preview confirmation required');
 const {groupKey,text,command}=preview;
 const fresh=previewTypedClarification(state,{groupKey,text,scope:command.scope,line:command.line,lines:command.lines});
 if(fresh.status!=='CONFIRM_REQUIRED'||fresh.choice!==preview.choice||JSON.stringify(fresh.command)!==JSON.stringify(command)||JSON.stringify(fresh.affected)!==JSON.stringify(preview.affected))throw Error('Preview changed; review again');
 const next=applyConflictDecision(state,fresh.command);
 return {...next,clarifications:[...(state.clarifications??[]),{text,groupKey,choice:fresh.choice,lines:fresh.affected.map(x=>x.line),revision:next.revision}]};
}
