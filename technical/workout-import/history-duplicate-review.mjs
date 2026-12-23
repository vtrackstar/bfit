// Review-only duplicate decisions. No storage, overwrite, or merge authority.
import {findHistoricalDuplicateCandidates} from './history-record-draft.mjs';
const clone=v=>JSON.parse(JSON.stringify(v));
const fact=e=>JSON.stringify([e.exerciseId,e.reps??null,e.sideReps?[e.sideReps.left,e.sideReps.right]:null,e.repSegments??null,e.sideBasis??null,e.load?[e.load.amount,e.load.unit,e.load.basis]:null,e.height?[e.height.value,e.height.unit]:null,e.role??null]);
const choices=['keep-existing','keep-both','review-merge','hold'];
const validLine=x=>Number.isSafeInteger(x)&&x>0;
function check(draft,existing){
 if(!draft||draft.status!=='REVIEW_REQUIRED'||draft.saveAuthorized!==false||!Array.isArray(draft.sessions)||draft.sessions.length>10000||!Array.isArray(existing)||existing.length>10000)throw Error('Invalid duplicate review input');
 const lines=new Set(),ids=new Set();
 for(const s of draft.sessions){if(!validLine(s.sourceDateLine)||lines.has(s.sourceDateLine)||!Array.isArray(s.entries)||!s.entries.length||s.entries.length>10000)throw Error('Invalid source session');lines.add(s.sourceDateLine);}
 for(const s of existing){if(typeof s.id!=='string'||!s.id.trim()||ids.has(s.id)||!Array.isArray(s.entries)||s.entries.length>10000)throw Error('Invalid existing session');ids.add(s.id);}
}
export function createDuplicateReview(draft,existing,{historyRevision}={}){
 if(!Number.isSafeInteger(historyRevision)||historyRevision<0)throw Error('History revision required');
 check(draft,existing);
 const source=clone(draft),current=clone(existing),pairs=findHistoricalDuplicateCandidates(source,current);
 const groups=new Map();
 for(const p of pairs){
  if(!groups.has(p.sourceDateLine))groups.set(p.sourceDateLine,{sourceDateLine:p.sourceDateLine,matches:[]});
  groups.get(p.sourceDateLine).matches.push({existingId:p.existingId,kind:p.kind});
 }
 // Also expose repeated sessions within the incoming file. Never collapse them automatically.
 const incomingPairs=[],byDate=new Map();
 for(const s of source.sessions){
  const old=byDate.get(s.date)??[];
  const keys=s.entries.map(fact);
  for(const other of old){if(keys.length===other.keys.length&&keys.every((k,i)=>k===other.keys[i]))incomingPairs.push({sourceDateLine:s.sourceDateLine,otherSourceDateLine:other.line,kind:'incoming-same-date-exact-facts'});}
  old.push({line:s.sourceDateLine,keys});byDate.set(s.date,old);
 }
 const reviewGroups=[...groups.values()].map(g=>({...g,kind:g.matches.length===1?g.matches[0].kind:'multiple-matches',options:g.matches.length===1?[...choices]:['keep-both','hold']}));
 return {status:'REVIEW_REQUIRED',revision:0,historyRevision,draft:source,existing:current,groups:reviewGroups,incomingPairs,decisions:[],authority:'none',saveAuthorized:false,executionAuthorized:false};
}
export function previewDuplicateDecision(state,command){
 if(state?.status!=='REVIEW_REQUIRED'||command.expectedRevision!==state.revision||command.expectedHistoryRevision!==state.historyRevision)throw Error('Stale duplicate review');
 const group=state.groups.find(g=>g.sourceDateLine===command.sourceDateLine);
 if(!group||!group.options.includes(command.choice)||!['one','remaining-similar','selected'].includes(command.scope))throw Error('Invalid duplicate choice');
 const existing=new Set(state.decisions.map(d=>d.sourceDateLine));
 const compatible=g=>g.kind===group.kind&&g.options.includes(command.choice);
 // A merge is a specific pair review; partial/multiple matches cannot be bulk discarded.
 if(command.scope!=='one'&&(group.kind!=='same-date-exact-facts'||command.choice==='review-merge'))throw Error('This decision requires individual review');
 let lines=command.scope==='one'?[group.sourceDateLine]:command.scope==='remaining-similar'?state.groups.filter(g=>compatible(g)&&!existing.has(g.sourceDateLine)).map(g=>g.sourceDateLine):command.lines;
 if(!Array.isArray(lines)||!lines.length||new Set(lines).size!==lines.length||lines.some(l=>!state.groups.some(g=>g.sourceDateLine===l&&compatible(g))||(command.scope!=='one'&&existing.has(l))))throw Error('Invalid duplicate selection');
 return {status:'CONFIRM_REQUIRED',revision:state.revision,historyRevision:state.historyRevision,command:clone(command),affected:lines.map(l=>{const g=state.groups.find(x=>x.sourceDateLine===l);return {sourceDateLine:l,date:state.draft.sessions.find(s=>s.sourceDateLine===l).date,choice:command.choice,matches:clone(g.matches)};}),saveAuthorized:false};
}
export function confirmDuplicateDecision(state,preview,{confirmed=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED')throw Error('Explicit confirmation required');
 const fresh=previewDuplicateDecision(state,preview.command);
 if(JSON.stringify(fresh)!==JSON.stringify(preview))throw Error('Duplicate preview changed');
 const decisions=new Map(state.decisions.map(d=>[d.sourceDateLine,d]));
 for(const a of fresh.affected)decisions.set(a.sourceDateLine,{sourceDateLine:a.sourceDateLine,choice:a.choice,existingIds:a.matches.map(m=>m.existingId)});
 return {...state,revision:state.revision+1,decisions:[...decisions.values()]};
}
export function previewDuplicateMerge(state,sourceDateLine,existingId){
 const g=state.groups.find(g=>g.sourceDateLine===sourceDateLine);
 if(!g||!g.matches.some(m=>m.existingId===existingId))throw Error('Unknown duplicate pair');
 const source=state.draft.sessions.find(s=>s.sourceDateLine===sourceDateLine),old=state.existing.find(s=>s.id===existingId);
 // Match repeated identical sets one-to-one; unmatched results are NOT inferred to be missing.
 const buckets=new Map();
 old.entries.forEach((e,i)=>{const k=fact(e);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i);});
 const used=new Set(),matches=[],incomingOnly=[];
 source.entries.forEach((e,i)=>{const bucket=buckets.get(fact(e));const j=bucket?.shift();if(j!==undefined){used.add(j);matches.push({incomingIndex:i,existingIndex:j});}else incomingOnly.push({incomingIndex:i,entry:clone(e)});});
 return {status:'MANUAL_MERGE_REVIEW',sourceDateLine,existingId,matches,incomingOnly,existingOnly:old.entries.flatMap((e,i)=>used.has(i)?[]:[{existingIndex:i,entry:clone(e)}]),saveAuthorized:false,mergeAuthorized:false};
}
export function summarizeDuplicateReview(state){
 const decisions=new Map(state.decisions.map(d=>[d.sourceDateLine,d.choice]));
 const conflicts=new Set(state.groups.map(g=>g.sourceDateLine));
 const incomingConflicts=new Set(state.incomingPairs.flatMap(p=>[p.sourceDateLine,p.otherSourceDateLine]));
 const summary={ready:[],excluded:[],held:[],mergeReview:[],incomingReview:[],saveAuthorized:false};
 for(const s of state.draft.sessions){
  const l=s.sourceDateLine,c=decisions.get(l);
  if(incomingConflicts.has(l)){summary.incomingReview.push(l);continue;}
  if(!conflicts.has(l)||c==='keep-both')summary.ready.push(l);
  else if(c==='keep-existing')summary.excluded.push(l);
  else if(c==='review-merge')summary.mergeReview.push(l);
  else summary.held.push(l);
 }
 return summary;
}
