import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {historicalSha256} from './history-comparison-fingerprint.mjs';
import {beginHistoricalImport as begin,previewHistoricalImportAction as preview,confirmHistoricalImportAction as confirm,historicalImportProgress as progress,exportHistoricalCheckpoint as checkpoint,restoreHistoricalCheckpoint as restore,restartHistoricalReview as restart} from './history-import-workflow.mjs';
const cat={schema_version:'1.1',published_at:'2026-12-22',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:['DB Bench Press'],readiness:'Beginner'}]};
const raw='1/2/2024\nDB Bench Press\n2 sets of 10 on 50\nUnrecognized note';
const context={historyRevision:7,existing:[]};
const start=()=>begin(raw,cat);
const p=(s,type,args={})=>preview(s,{expectedRevision:s.revision,type,args},context);
const act=(s,type,args={})=>confirm(s,p(s,type,args),context,{confirmed:true});
const toMapping=()=>{let s=start();const g=s.conflicts.groups.find(x=>x.type==='load-unit');s=act(s,'clarification',{groupKey:g.key,text:'All unspecified weights are in pounds'});return act(s,'begin-mapping')};
const toDraft=()=>{let s=toMapping();s=act(s,'mapping',{groupKey:s.mapping.groups[0].key,exerciseId:'BFIT-00026',scope:'remaining'});return act(s,'build-draft',{approvedLines:[3],dateByLine:{1:'2024-01-02'},loadBasisByLine:{3:'per-implement'}})};
const tests=[
 ['empty input held',()=>assert.equal(begin('',cat).status,'HOLD')],
 ['stage cannot be skipped',()=>assert.throws(()=>p(start(),'build-draft'))],
 ['preview is not mutation',()=>{const s=start();p(s,'begin-mapping');assert.equal(s.stage,'conflicts');assert.equal(s.events.length,0)}],
 ['confirmation required',()=>{const s=start();assert.throws(()=>confirm(s,p(s,'begin-mapping'),context))}],
 ['stale action rejected',()=>{const s=start();assert.throws(()=>preview(s,{expectedRevision:8,type:'begin-mapping'},context))}],
 ['tampered preview rejected',()=>{const s=start(),v=p(s,'begin-mapping');v.affected.stage='draft';assert.throws(()=>confirm(s,v,context,{confirmed:true}))}],
 ['end-to-end confirmed interpretation',()=>{const s=toDraft();assert.equal(s.draft.sessions[0].entries.length,2);assert.equal(s.draft.sessions[0].entries[0].load.unit,'lb');assert.equal(s.draft.sessions[0].entries[0].exerciseId,'BFIT-00026')}],
 ['unknown source remains visible',()=>assert.deepEqual(progress(toDraft()).unclassifiedLines,[4])],
 ['duplicate stage requires fresh revision',()=>assert.throws(()=>p(toDraft(),'begin-duplicates',{historyRevision:6}))],
 ['duplicate summary ready but no authority',()=>{const s=act(toDraft(),'begin-duplicates',{historyRevision:7});assert.deepEqual(progress(s).duplicateSummary.ready,[1]);assert.equal(s.saveAuthorized,false)}],
 ['resume reconstructs draft',()=>{const s=toDraft(),n=restore(checkpoint(s),cat,context);assert.deepEqual(n.draft,s.draft);assert.equal(n.revision,s.revision)}],
 ['resume reconstructs duplicate stage',()=>{const s=act(toDraft(),'begin-duplicates',{historyRevision:7});assert.deepEqual(progress(restore(checkpoint(s),cat,context)),progress(s))}],
 ['catalog drift rejected',()=>assert.throws(()=>restore(checkpoint(toDraft()),{...cat,published_at:'changed'},context))],
 ['history revision drift rejected',()=>{const s=act(toDraft(),'begin-duplicates',{historyRevision:7});assert.throws(()=>restore(checkpoint(s),cat,{...context,historyRevision:8}))}],
 ['invalid checkpoint event rejected',()=>{const x=JSON.parse(checkpoint(start()));x.events=[{type:'save',args:{}}];assert.throws(()=>restore(JSON.stringify(x),cat,context))}],
 ['restart preserves earlier corrections',()=>{const s=toDraft(),n=restart(s,'mapping');assert.equal(n.stage,'mapping');assert.equal(n.mapping.mappings.length,1);assert.equal(n.draft,null);assert.equal(n.conflicts.decisions[0].choice,'lb')}],
 ['checkpoint does not include existing history',()=>{const s=act(toDraft(),'begin-duplicates',{historyRevision:7});assert.ok(!Object.hasOwn(JSON.parse(checkpoint(s)),'existing'))}],
 ['SHA-256 matches Node for empty, Unicode and multi-block text',()=>{for(const text of ['', 'abc','é\u{1F600}', 'long'.repeat(1000)])assert.equal(historicalSha256(text),createHash('sha256').update(text).digest('hex'))}],
 ['same revision with changed comparison facts rejected',()=>{const s=act(toDraft(),'begin-duplicates',{historyRevision:7});assert.throws(()=>restore(checkpoint(s),cat,{historyRevision:7,existing:[{id:'changed',date:'2024-01-02',entries:[]}]}))}],
 ['legacy duplicate checkpoint requires fresh review',()=>{const s=act(toDraft(),'begin-duplicates',{historyRevision:7}),x=JSON.parse(checkpoint(s));delete x.events.at(-1).args.comparisonFingerprint;assert.throws(()=>restore(JSON.stringify(x),cat,context))}]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
