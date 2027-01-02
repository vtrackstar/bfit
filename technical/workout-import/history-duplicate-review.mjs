// Review-only duplicate decisions. No storage, overwrite, or merge authority.
import {findHistoricalDuplicateCandidates} from './history-record-draft.mjs';
const clone=v=>JSON.parse(JSON.stringify(v));
// Comparison facts include the measurement basis and role; identical names or loads alone are insufficient.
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
 // Freeze the reviewed comparison inputs as detached values so preview decisions use the same evidence.
 const source=clone(draft),current=clone(existing),pairs=findHistoricalDuplicateCandidates(source,current);
 const groups=new Map();
 for(const p of pairs){
  if(!groups.has(p.sourceDateLine))groups.set(p.sourceDateLine,{sourceDateLine:p.sourceDateLine,matches:[]});
  groups.get(p.sourceDateLine).matches.push({existingId:p.existingId,kind:p.kind});
 }
 // Also expose repeated sessions within the incoming file. Never collapse them automatically.
 const incomingPairs=[],incomingGroups=[],byFacts=new Map();
 for(const s of source.sessions){
  // Incoming exact candidates preserve date and ordered observations, including repeated identical sets.
  const k=JSON.stringify([s.date,s.entries.map(fact)]);
  if(!byFacts.has(k))byFacts.set(k,[]);
  byFacts.get(k).push(s.sourceDateLine);
 }
 // Represent each equal group with a linear number of links, not every possible pair.
 for(const lines of byFacts.values())if(lines.length>1){
  const first=lines[0];incomingGroups.push({groupId:first,sourceDateLines:lines,date:source.sessions.find(s=>s.sourceDateLine===first).date,options:['keep-all','keep-one','hold']});
  for(const line of lines.slice(1))incomingPairs.push({sourceDateLine:line,otherSourceDateLine:first,kind:'incoming-same-date-exact-facts'});
 }
 // Several existing matches cannot identify one safe discard or merge target.
 const reviewGroups=[...groups.values()].map(g=>({...g,kind:g.matches.length===1?g.matches[0].kind:'multiple-matches',options:g.matches.length===1?[...choices]:['keep-both','hold']}));
 return {status:'REVIEW_REQUIRED',revision:0,historyRevision,draft:source,existing:current,groups:reviewGroups,incomingPairs,incomingGroups,incomingDecisions:[],decisions:[],authority:'none',saveAuthorized:false,executionAuthorized:false};
}
export function previewDuplicateDecision(state,command){
 // Bind the decision to both the review revision and the existing history revision.
 if(state?.status!=='REVIEW_REQUIRED'||command.expectedRevision!==state.revision||command.expectedHistoryRevision!==state.historyRevision)throw Error('Stale duplicate review');
 const group=state.groups.find(g=>g.sourceDateLine===command.sourceDateLine);
 if(!group||!group.options.includes(command.choice)||!['one','remaining-similar','selected'].includes(command.scope))throw Error('Invalid duplicate choice');
 const existing=new Set(state.decisions.map(d=>d.sourceDateLine));
 // Bulk exact-match choices are restricted to compatible conflict groups and must not overwrite earlier decisions.
 const compatible=g=>g.kind===group.kind&&g.options.includes(command.choice);
 // A merge is a specific pair review; partial/multiple matches cannot be bulk discarded.
 if(command.scope!=='one'&&(group.kind!=='same-date-exact-facts'||command.choice==='review-merge'))throw Error('This decision requires individual review');
 let lines=command.scope==='one'?[group.sourceDateLine]:command.scope==='remaining-similar'?state.groups.filter(g=>compatible(g)&&!existing.has(g.sourceDateLine)).map(g=>g.sourceDateLine):command.lines;
 if(!Array.isArray(lines)||!lines.length||new Set(lines).size!==lines.length||lines.some(l=>!state.groups.some(g=>g.sourceDateLine===l&&compatible(g))||(command.scope!=='one'&&existing.has(l))))throw Error('Invalid duplicate selection');
 return {status:'CONFIRM_REQUIRED',revision:state.revision,historyRevision:state.historyRevision,command:clone(command),affected:lines.map(l=>{const g=state.groups.find(x=>x.sourceDateLine===l);return {sourceDateLine:l,date:state.draft.sessions.find(s=>s.sourceDateLine===l).date,choice:command.choice,matches:clone(g.matches)};}),saveAuthorized:false};
}
export function confirmDuplicateDecision(state,preview,{confirmed=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED')throw Error('Explicit confirmation required');
 // Recompute the affected rows and compare the entire confirmed preview before recording a decision.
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
 // Use occurrence buckets rather than a set of unique facts so repeated identical observations retain their multiplicity.
 const buckets=new Map();
 old.entries.forEach((e,i)=>{const k=fact(e);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i);});
 const used=new Set(),matches=[],incomingOnly=[];
 source.entries.forEach((e,i)=>{const bucket=buckets.get(fact(e));const j=bucket?.shift();if(j!==undefined){used.add(j);matches.push({incomingIndex:i,existingIndex:j});}else incomingOnly.push({incomingIndex:i,entry:clone(e)});});
 return {status:'MANUAL_MERGE_REVIEW',sourceDateLine,existingId,matches,incomingOnly,existingOnly:old.entries.flatMap((e,i)=>used.has(i)?[]:[{existingIndex:i,entry:clone(e)}]),saveAuthorized:false,mergeAuthorized:false};
}
export function previewIncomingDuplicateDecision(state,command){
 if(state?.status!=='REVIEW_REQUIRED'||command.expectedRevision!==state.revision||command.expectedHistoryRevision!==state.historyRevision)throw Error('Stale incoming duplicate review');
 const group=state.incomingGroups.find(g=>g.groupId===command.groupId);
 if(!group||!group.options.includes(command.choice)||(command.choice==='keep-one'&&!group.sourceDateLines.includes(command.keepLine)))throw Error('Invalid incoming duplicate decision');
 // Incoming duplicate decisions are separate from comparisons with saved history; an explicit keep-one choice names the retained source heading.
 const kept=command.choice==='keep-all'?[...group.sourceDateLines]:command.choice==='keep-one'?[command.keepLine]:[];
 const excluded=command.choice==='keep-one'?group.sourceDateLines.filter(l=>l!==command.keepLine):[];
 return {status:'CONFIRM_REQUIRED',revision:state.revision,historyRevision:state.historyRevision,command:clone(command),date:group.date,kept,excluded,held:command.choice==='hold'?[...group.sourceDateLines]:[],saveAuthorized:false};
}
export function confirmIncomingDuplicateDecision(state,preview,{confirmed=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED')throw Error('Explicit incoming duplicate confirmation required');
 // Revalidate the incoming-only decision against the current review rather than accepting a stale affected-line list.
 const fresh=previewIncomingDuplicateDecision(state,preview.command);
 if(JSON.stringify(fresh)!==JSON.stringify(preview))throw Error('Incoming duplicate preview changed');
 const decisions=new Map(state.incomingDecisions.map(d=>[d.groupId,d]));
 decisions.set(fresh.command.groupId,{groupId:fresh.command.groupId,choice:fresh.command.choice,kept:fresh.kept,excluded:fresh.excluded,held:fresh.held});
 return {...state,revision:state.revision+1,incomingDecisions:[...decisions.values()]};
}
export function summarizeDuplicateReview(state){
 const decisions=new Map(state.decisions.map(d=>[d.sourceDateLine,d.choice]));
 const conflicts=new Set(state.groups.map(g=>g.sourceDateLine));
 const incomingConflicts=new Set(state.incomingGroups.flatMap(g=>g.sourceDateLines));
 const incomingKept=new Set(state.incomingDecisions.flatMap(d=>d.kept)),incomingExcluded=new Set(state.incomingDecisions.flatMap(d=>d.excluded));
 const summary={ready:[],excluded:[],held:[],mergeReview:[],incomingReview:[],incomingExcluded:[],saveAuthorized:false};
 for(const s of state.draft.sessions){
  const l=s.sourceDateLine,c=decisions.get(l);
  // Resolve incoming-file exclusions first; a retained source session still needs any applicable existing-history decision.
  if(incomingExcluded.has(l)){summary.incomingExcluded.push(l);continue;}
  if(incomingConflicts.has(l)&&!incomingKept.has(l)){summary.incomingReview.push(l);continue;}
  if(!conflicts.has(l)||c==='keep-both')summary.ready.push(l);
  else if(c==='keep-existing')summary.excluded.push(l);
  else if(c==='review-merge')summary.mergeReview.push(l);
  else summary.held.push(l);
 }
 return summary;
}
