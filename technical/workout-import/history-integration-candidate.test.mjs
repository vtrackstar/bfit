import assert from 'node:assert/strict';
import {beginHistoricalImport as begin,previewHistoricalImportAction as preview,confirmHistoricalImportAction as confirm} from './history-import-workflow.mjs';
import {emptyHistoricalLedger as empty,historicalLedgerComparison as comparison} from './history-ledger-candidate.mjs';
import {previewLedgerBackedDuplicateReview as duplicate,confirmLedgerBackedDuplicateReview as confirmDuplicate,previewLedgerBackedDuplicateDecision as decision,confirmLedgerBackedDuplicateDecision as confirmDecision,previewIntegratedHistoricalSave as plan,confirmIntegratedHistoricalSave as save,buildIntegratedHistoricalViews as views} from './history-integration-candidate.mjs';
const catalog={schema_version:'1.1',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:['DB Bench Press'],readiness:'Beginner'}]};
const raw='1/2/2024\nDB Bench Press\n2 sets of 10 at 50 lb';
const act=(s,type,args={},ctx={})=>confirm(s,preview(s,{type,args,expectedRevision:s.revision},ctx),ctx,{confirmed:true});
function draft(text=raw){let s=begin(text,catalog);s=act(s,'begin-mapping');s=act(s,'mapping',{groupKey:s.mapping.groups[0].key,exerciseId:'BFIT-00026',scope:'remaining'});return act(s,'build-draft',{approvedLines:[3],dateByLine:{1:'2024-01-02'},loadBasisByLine:{3:'per-implement'}});}
function reviewed(l=empty(),text=raw){const s=draft(text);return confirmDuplicate(s,duplicate(s,l),l,{confirmed:true});}
const id='import-integration-01',period={start:'2024-01-01',end:'2024-12-31'};
const first=()=>{const l=empty(),s=reviewed(l);return save(s,l,plan(s,l,{batchId:id}),{confirmed:true});};
const checks=[
 ['integrated preview no write',()=>{const l=empty(),s=reviewed(l),p=plan(s,l,{batchId:id});assert.equal(l.revision,0);assert.equal(p.plan.sessionCount,1);assert.equal(p.productionAuthorized,false)}],
 ['explicit duplicate confirmation',()=>{const l=empty(),s=draft();assert.throws(()=>confirmDuplicate(s,duplicate(s,l),l))}],
 ['uploaded snapshot not authority',()=>{const l=first(),s=draft(raw+'\nNew note');const fake={historyRevision:l.revision,existing:[]};const r=act(s,'begin-duplicates',{historyRevision:l.revision},fake);assert.throws(()=>plan(r,l,{batchId:'import-integration-02'}))}],
 ['stale ledger rejected',()=>{const l=empty(),s=reviewed(l);assert.throws(()=>plan(s,first(),{batchId:id}))}],
 ['save confirmation required',()=>{const l=empty(),s=reviewed(l);assert.throws(()=>save(s,l,plan(s,l,{batchId:id})))}],
 ['partial acknowledgment explicit',()=>{const l=empty(),s=reviewed(l,raw+'\nUnknown note'),p=plan(s,l,{batchId:id});assert.throws(()=>save(s,l,p,{confirmed:true}));assert.equal(save(s,l,p,{confirmed:true,acknowledgePartial:true}).revision,1)}],
 ['tampered save preview rejected',()=>{const l=empty(),s=reviewed(l),p=plan(s,l,{batchId:id});p.plan.resultCount=999;assert.throws(()=>save(s,l,p,{confirmed:true}))}],
 ['stored results project consistently',()=>{const l=first(),v=views(l,catalog,period);assert.equal(v.historyRevision,1);assert.equal(v.progress.results,2);assert.equal(v.report.tables[0].rows.find(r=>r[0]==='Imported results')[1],2);assert.equal(v.releaseAdmission,false)}],
 ['actual ledger duplicate review and explicit keep both',()=>{const l=first();let s=reviewed(l,raw+'\nUnknown note');assert.equal(s.duplicates.groups.length,1);const p=decision(s,l,{sourceDateLine:1,choice:'keep-both',scope:'one'});s=confirmDecision(s,p,l,{confirmed:true});assert.equal(save(s,l,plan(s,l,{batchId:'import-integration-02'}),{confirmed:true,acknowledgePartial:true}).revision,2)}]
];
for(const [name,test] of checks){test();console.log('PASS',name)}
