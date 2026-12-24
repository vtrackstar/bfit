import {createConflictReview} from './history-conflict-review.mjs';
// Historical exercise mapping is review-only. No automatic substitution or catalog mutation.
const key=s=>String(s??'').normalize('NFC').toLowerCase().trim().replace(/[-–—]/g,' ').replace(/\s+/g,' ');
export function historicalLibraryIndex(catalog){
 if(catalog?.schema_version!=='1.1'||!Array.isArray(catalog.entries)||!catalog.entries.length||catalog.entries.length>5000)throw Error('Exercise library unavailable');
 const all=new Map(),names=new Map();
 for(const e of catalog.entries){
  if(!/^BFIT-\d{5,}$/.test(e?.id)||all.has(e.id)||typeof e.name!=='string'||!e.name.trim()||!Array.isArray(e.aliases)||!e.aliases.every(a=>typeof a==='string')||typeof e.readiness!=='string')throw Error('Invalid exercise library');
  const entry={id:e.id,name:e.name,equipment:e.equipment??'',domain:e.domain??'',aliases:[...e.aliases],eligible:e.id!=='BFIT-00265'&&!/^withheld\b/i.test(e.readiness)};
  all.set(entry.id,entry);
  for(const n of new Set([entry.name,...entry.aliases].map(key).filter(Boolean))){if(!names.has(n))names.set(n,new Set());names.get(n).add(entry.id);}
 }
 return {all,names,publishedAt:catalog.published_at??null};
}
export function historicalExerciseSuggestions(index,query){
 const q=key(query);if(!q)return [];
 const exact=index.names.get(q)??new Set(),tokens=q.split(' ');
 return [...index.all.values()].filter(e=>e.eligible).map(e=>{
  const labels=[e.name,...e.aliases].map(key);
  const rank=exact.has(e.id)?0:labels.some(n=>n.startsWith(q))?1:labels.some(n=>tokens.every(t=>n.split(' ').includes(t)))?2:Infinity;
  return {id:e.id,name:e.name,equipment:e.equipment,domain:e.domain,match:rank===0?(exact.size===1?'unique-exact':'ambiguous-exact'):'search-only',rank};
 }).filter(e=>Number.isFinite(e.rank)).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)).slice(0,12);
}
export function createHistoricalMappingReview(conflictState,catalog){
 if(conflictState?.status!=='REVIEW_REQUIRED'||!Number.isSafeInteger(conflictState.revision))throw Error('Invalid historical review');
 const index=historicalLibraryIndex(catalog),groups=new Map();
 for(const row of conflictState.review.rows){
  if(row.kind!=='exercise-candidate')continue;
  // Group exact source headings, retaining all qualifiers; do not conflate equipment variants.
  const groupKey=row.manualConfirmed?JSON.stringify(['manual',key(row.raw),key(row.label)]):key(row.raw);
  if(!groups.has(groupKey)){
   const query=row.label.replace(/ \(equipment unresolved\)$| \(direction unresolved\)$/,'');
   groups.set(groupKey,{key:groupKey,query,sourceHeading:row.raw,members:[],suggestions:historicalExerciseSuggestions(index,query)});
  }
  groups.get(groupKey).members.push({line:row.line,raw:row.raw});
 }
 return {status:'REVIEW_REQUIRED',revision:0,conflictRevision:conflictState.revision,sourceText:conflictState.sourceText,index,groups:[...groups.values()],mappings:[],saveAuthorized:false};
}
export function previewHistoricalMapping(state,command){
 if(state?.status!=='REVIEW_REQUIRED'||command.expectedRevision!==state.revision)throw Error('Stale mapping review');
 const group=state.groups.find(g=>g.key===command.groupKey),entry=state.index.all.get(command.exerciseId);
 if(!group||!entry?.eligible||!['one','remaining','selected'].includes(command.scope))throw Error('Invalid exercise mapping');
 const prior=new Set(state.mappings.map(m=>m.line)),members=new Set(group.members.map(m=>m.line));
 const lines=command.scope==='one'?[command.line]:command.scope==='remaining'?[...members].filter(l=>!prior.has(l)):command.lines;
 if(!Array.isArray(lines)||!lines.length||new Set(lines).size!==lines.length||lines.some(l=>!members.has(l)||(command.scope!=='one'&&prior.has(l))))throw Error('Invalid mapping selection');
 return {status:'CONFIRM_REQUIRED',revision:state.revision,command:{...command,lines:command.lines?.slice()},affected:lines.map(line=>({line,original:group.members.find(m=>m.line===line).raw,exerciseId:entry.id,canonicalName:entry.name,equipment:entry.equipment})),saveAuthorized:false};
}
export function confirmHistoricalMapping(state,preview,{confirmed=false}={}){
 if(confirmed!==true||preview?.status!=='CONFIRM_REQUIRED')throw Error('Explicit mapping confirmation required');
 const fresh=previewHistoricalMapping(state,preview.command);
 if(JSON.stringify(fresh)!==JSON.stringify(preview))throw Error('Mapping preview changed');
 const mappings=new Map(state.mappings.map(m=>[m.line,m]));
 for(const a of fresh.affected)mappings.set(a.line,{line:a.line,exerciseId:a.exerciseId,original:a.original,canonicalName:a.canonicalName});
 return {...state,revision:state.revision+1,mappings:[...mappings.values()]};
}
export function historicalMappingDraftInputs(state,conflictState){
 if(state.sourceText!==conflictState.sourceText||state.conflictRevision!==conflictState.revision)throw Error('Historical source or conflict revision changed');
 const exerciseByLine={};
 for(const m of state.mappings){
  const row=conflictState.review.rows[m.line-1];
  if(row?.kind!=='exercise-candidate'||row.raw!==m.original||!state.index.all.get(m.exerciseId)?.eligible)throw Error('Invalid mapping source');
  exerciseByLine[m.line]=m.exerciseId;
 }
 return {exerciseByLine,libraryIds:[...state.index.all.values()].filter(e=>e.eligible).map(e=>e.id)};
}

export function createCatalogHistoricalReview(text,catalog){
 const index=historicalLibraryIndex(catalog);
 return createConflictReview(text,{exerciseLookup:heading=>{
  const hits=index.names.get(key(heading));if(!hits?.size)return null;
  const eligible=[...hits].map(id=>index.all.get(id)).filter(e=>e.eligible);
  if(!eligible.length)return null;
  return {label:hits.size===1?eligible[0].name:heading.trim(),match:hits.size===1?'unique-exact':'ambiguous-exact'};
 }});
}
