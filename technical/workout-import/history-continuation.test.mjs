import assert from 'node:assert/strict';
import {beginHistoricalImport as begin,previewHistoricalImportAction as preview,confirmHistoricalImportAction as confirm} from './history-import-workflow.mjs';
import {emptyHistoricalLedger as empty,historicalLedgerComparison as compare,historicalContinuationAvailability as available,validateHistoricalLedger as validate} from './history-ledger-candidate.mjs';
import {previewLedgerBackedDuplicateReview as dup,confirmLedgerBackedDuplicateReview as confirmDup,previewIntegratedHistoricalSave as plan,confirmIntegratedHistoricalSave as save,buildIntegratedHistoricalViews as views} from './history-integration-candidate.mjs';
const cat={schema_version:'1.1',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:['DB Bench Press'],readiness:'Beginner'}]};
// A fictional two-line result source supports partial import and later recovery of the unresolved line.
const raw='1/2/2024\nDB Bench Press\n1 set of 10 at 50 lb\n1 set of 8 at 55 lb';
const period={start:'2024-01-01',end:'2024-12-31'};
const act=(s,type,args={})=>confirm(s,preview(s,{type,args,expectedRevision:s.revision}),{}, {confirmed:true});
function reviewed(ledger,lines,date='2024-01-02'){
 let s=begin(raw,cat);s=act(s,'begin-mapping');s=act(s,'mapping',{groupKey:s.mapping.groups[0].key,exerciseId:'BFIT-00026',scope:'remaining'});s=act(s,'build-draft',{approvedLines:lines,dateByLine:{1:date},loadBasisByLine:{3:'per-implement',4:'per-implement'}});
 return confirmDup(s,dup(s,ledger),ledger,{confirmed:true});
}
// The first append explicitly acknowledges excluded/unresolved source evidence.
function first(){const l=empty(),s=reviewed(l,[3]);return save(s,l,plan(s,l,{batchId:'import-first-0001'}),{confirmed:true,acknowledgePartial:true});}
// The second append must explicitly identify itself as continuation of the retained source.
function second(l=first()){const s=reviewed(l,[4]);return save(s,l,plan(s,l,{batchId:'import-second-0002',continuation:true}),{confirmed:true,acknowledgePartial:true});}
const tests=[
 ['initial unresolved source lines visible',()=>assert.deepEqual(available(first(),raw),{root:'import-first-0001',acceptedLines:[3],availableLines:[4]})],
 ['explicit continuation required',()=>{const l=first();assert.throws(()=>plan(reviewed(l,[4]),l,{batchId:'import-second-0002'}))}],
 ['no prior source rejects continuation',()=>{const l=empty();assert.throws(()=>plan(reviewed(l,[3]),l,{batchId:'import-first-0001',continuation:true}))}],
 ['accepted source line cannot repeat',()=>{const l=first();assert.throws(()=>plan(reviewed(l,[3,4]),l,{batchId:'import-second-0002',continuation:true}))}],
 // Compare the complete original batch to protect immutability, not just its result count.
 ['append preserves original batch and records',()=>{const l=first(),n=second(l);assert.deepEqual(n.batches[0],l.batches[0]);assert.equal(n.batches[1].omissions.some(o=>o.line===3),false);assert.equal(n.batches[1].continuationOf,l.batches[0].id);assert.equal(n.revision,2)}],
 // Progress, comparison and reporting must count the same extended logical session only once.
 ['logical session combines results once',()=>{const l=second(),c=compare(l),v=views(l,cat,period);assert.equal(c.existing.length,1);assert.equal(c.existing[0].entries.length,2);assert.equal(v.progress.sessions,1);assert.equal(v.progress.days[0].sessions,1);assert.equal(v.progress.results,2);assert.equal(v.report.tables[0].rows.find(r=>r[0]==='Imported sessions')[1],1)}],
 ['resolved lines no longer available',()=>assert.deepEqual(available(second(),raw).availableLines,[])],
 ['invalid continuation root rejected',()=>{const l=second();l.batches[1].continuationOf='wrong';assert.throws(()=>validate(l))}],
 // A continuation cannot revise an accepted source heading's date or repeat its accepted result lines.
 ['date mutation rejected',()=>{const l=second();l.batches[1].sessions[0].date='2024-02-01';assert.throws(()=>validate(l))}],
 ['tampered repeated line rejected',()=>{const l=second();l.batches[1].sessions[0].entries[0].sourceLine=3;assert.throws(()=>validate(l))}]
];for(const [name,test] of tests){test();console.log('PASS',name)}
