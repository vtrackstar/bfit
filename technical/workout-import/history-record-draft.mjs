// Isolated historical draft. Never creates native attempts, timestamps, IDs, or save authority.
import {previewBoxNotation} from './history-conflict-review.mjs';
const int=(x,max)=>Number.isSafeInteger(x)&&x>0&&x<=max;
const ordinalNumber=x=>{if(Number.isSafeInteger(x)&&x>0)return x;if(typeof x!=='string')return null;const words={first:1,second:2,third:3,fourth:4};if(Object.hasOwn(words,x.toLowerCase()))return words[x.toLowerCase()];const m=/^(\d+)(?:st|nd|rd|th)?$/i.exec(x);return m&&Number.isSafeInteger(+m[1])&&+m[1]>0?+m[1]:null;};
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const loadOK=x=>x&&Number.isFinite(x.amount)&&x.amount>=0&&x.amount<=10000&&['lb','kg'].includes(x.unit)&&['combined','per-implement','per-side','machine-display'].includes(x.basis);
const decision=(s,type,line)=>{const g=s.groups.find(g=>g.type===type&&g.members.some(m=>m.line===line));return g?s.decisions.find(d=>d.groupKey===g.key&&d.line===line)?.choice:null;};
const decisionHold=(s,line)=>s.groups.some(g=>g.members.some(m=>m.line===line)&&s.decisions.some(d=>d.groupKey===g.key&&d.line===line&&d.choice==='hold'));
export function buildHistoricalDraft(state,{expectedRevision,approvedLines,dateByLine={},exerciseByLine={},loadBasisByLine={},libraryIds=[]}={}){
 if(state?.status!=='REVIEW_REQUIRED'||state.revision!==expectedRevision||!Array.isArray(approvedLines)||new Set(approvedLines).size!==approvedLines.length||!Array.isArray(libraryIds))throw Error('Invalid or stale draft approval');
 // Use original line identities to bind selected result candidates to their reviewed dates and exercises.
 const rows=state.review.rows,byLine=new Map(rows.map(r=>[r.line,r])),library=new Set(libraryIds),selected=new Set(approvedLines),sessions=new Map(),held=[];
 if(approvedLines.some(l=>!byLine.has(l)||!['set-candidate','warmup-candidate','box-notation-candidate'].includes(byLine.get(l).kind)))throw Error('Invalid approved row');
 for(const r of rows){
  if(!selected.has(r.line))continue;
  const reasons=[],date=dateByLine[r.dateLine],dateRow=byLine.get(r.dateLine),exercise=exerciseByLine[r.exerciseLine];
  if(!validDate(date)||dateRow?.kind!=='date-candidate')reasons.push('date-confirmation-required');
  // An explicit date must agree with source month/day and any supplied year; a range remains unresolved.
  else if(dateRow.date.month!==+date.slice(5,7)||dateRow.date.day!==+date.slice(8,10)||(dateRow.date.year!==null&&dateRow.date.year!==+date.slice(0,4))||(dateRow.date.yearText?.length===2&&dateRow.date.yearText!==date.slice(2,4))||dateRow.date.flags.includes('date-range-review'))reasons.push('date-conflict');
  // Require an explicit eligible library identity, never assume that a parsed heading is a validated mapping.
  if(typeof exercise!=='string'||!library.has(exercise)||byLine.get(r.exerciseLine)?.kind!=='exercise-candidate')reasons.push('exercise-mapping-required');
  // A hold on the result or its required context blocks the selected observation.
  if(decisionHold(state,r.line)||decisionHold(state,r.dateLine)||decisionHold(state,r.exerciseLine))reasons.push('held-by-reviewer');
  let o=r.observation,role=r.manualConfirmed?o.manualRole:'unknown',height=r.manualConfirmed?o.height??null:null;
  if(r.kind==='box-notation-candidate'){
   const c=decision(state,'box-notation',r.line);o=c&&c!=='hold'?previewBoxNotation(r,c):null;
   if(o)height=o.height;else reasons.push('box-notation-review');
  }
  if(r.kind==='warmup-candidate'){
   const c=decision(state,'warmup-role',r.line);
   if(!c||c==='hold')reasons.push('warmup-role-review');else role=c;
  }
  // Require load unit and basis independently; neither may be guessed from a numerical amount.
  let l=o?.load??null;
  if(l){l={...l,unit:l.unit??decision(state,'load-unit',r.line),basis:l.basis??loadBasisByLine[r.line]??null};if(!loadOK(l))reasons.push('load-unit-or-basis-review');}
  const split=o?.repSegments??null;
  let reps=o?.reps??null,count=o?.count??null;
  // Distinguish one segmented set from several sets using the recorded review choice.
  if(split){
   const c=decision(state,'rep-segments',r.line);
   if(c==='one-set-segments')reps=split.reduce((a,b)=>a+b,0);
   else if(c==='separate-sets')count=split.length;
   else reasons.push('rep-segments-review');
  }
  const sideReps=o?.sideReps??null;
  if(!o||!int(count,100)||(!int(reps,1000)&&!sideReps&&!height&&!(split&&decision(state,'rep-segments',r.line)==='separate-sets')))reasons.push('result-incomplete');
  // Retain incomplete selected rows with reasons rather than fabricating results or silently omitting them.
  if(reasons.length){held.push({line:r.line,reasons:[...new Set(reasons)]});continue;}
  // Source heading identity keeps distinct same-day sessions separate.
  if(!sessions.has(r.dateLine))sessions.set(r.dateLine,{date,sourceDateLine:r.dateLine,entries:[]});
  // Expand only the reviewed count or separate-set interpretation; retain original line and per-line set index.
  const n=split&&decision(state,'rep-segments',r.line)==='separate-sets'?split.length:count;
  for(let j=0;j<n;j++)sessions.get(r.dateLine).entries.push({exerciseId:exercise,sourceExerciseLine:r.exerciseLine,sourceLine:r.line,sourceSetIndex:j,reps:split&&decision(state,'rep-segments',r.line)==='separate-sets'?split[j]:reps,sideReps,repSegments:split&&decision(state,'rep-segments',r.line)==='one-set-segments'?split:null,sideBasis:o.sideBasis??null,load:l,height,role,ordinal:ordinalNumber(o.ordinal)});
 }
 return {schema:1,status:'REVIEW_REQUIRED',sourceText:state.sourceText,sessions:[...sessions.values()],held,unselectedLines:rows.filter(r=>['set-candidate','warmup-candidate','box-notation-candidate'].includes(r.kind)&&!selected.has(r.line)).map(r=>r.line),authority:'none',saveAuthorized:false,executionAuthorized:false};
}
// Same date + same ordered facts is only a possible duplicate. Never drops or merges data.
const facts=e=>JSON.stringify([e.exerciseId,e.reps,e.sideReps? [e.sideReps.left,e.sideReps.right]:null,e.repSegments,e.sideBasis,e.load?[e.load.amount,e.load.unit,e.load.basis]:null,e.height?[e.height.value,e.height.unit]:null,e.role]);
export function findHistoricalDuplicateCandidates(draft,existing){
 if(!Array.isArray(existing)||existing.length>10000||!Array.isArray(draft?.sessions)||draft.sessions.length>10000)throw Error('Invalid duplicate input');
 // Index existing observations by date and fact to bound duplicate discovery without comparing every session pair.
 const index=new Map();let existingResults=0,incomingResults=0;
 for(const s of existing){
  if(!validDate(s.date)||typeof s.id!=='string'||!Array.isArray(s.entries))throw Error('Invalid existing history summary');
  existingResults+=s.entries.length;if(existingResults>50000)throw Error('Existing comparison result limit exceeded');
  if(!index.has(s.date))index.set(s.date,{sessions:[],byFact:new Map()});
  const day=index.get(s.date),keys=s.entries.map(facts),record={id:s.id,keys,order:day.sessions.length};day.sessions.push(record);
  for(const k of new Set(keys)){if(!day.byFact.has(k))day.byFact.set(k,[]);day.byFact.get(k).push(record);}
 }
 const conflicts=[];
 for(const s of draft.sessions){
  if(!validDate(s.date)||!Array.isArray(s.entries))throw Error('Invalid incoming history summary');
  incomingResults+=s.entries.length;if(incomingResults>50000)throw Error('Incoming comparison result limit exceeded');
  const keys=s.entries.map(facts),day=index.get(s.date);if(!day)continue;
  const matches=new Set();
  for(const k of new Set(keys))for(const old of day.byFact.get(k)??[]){
   matches.add(old);if(matches.size+conflicts.length>50000)throw Error('Too many possible duplicate matches. Review a smaller source date range.');
  }
  for(const old of [...matches].sort((a,b)=>a.order-b.order)){
   // Exact candidates require the same nonempty ordered facts; shared facts alone indicate possible overlap, not proof of duplication.
   const exact=keys.length>0&&keys.length===old.keys.length&&keys.every((k,i)=>k===old.keys[i]);
   conflicts.push({sourceDateLine:s.sourceDateLine,existingId:old.id,kind:exact?'same-date-exact-facts':'same-date-overlap',options:['keep-existing','keep-both','review-merge','hold']});
  }
 }
 return conflicts;
}
