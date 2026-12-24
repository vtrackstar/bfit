import assert from 'node:assert/strict';
import {beginHistoricalImport as begin,previewHistoricalImportAction as preview,confirmHistoricalImportAction as confirm,exportHistoricalCheckpoint as checkpoint} from './history-import-workflow.mjs';
import {emptyHistoricalLedger as empty,validateHistoricalLedger as validate,historicalLedgerComparison as comparison,previewHistoricalLedgerAppend as plan,confirmHistoricalLedgerAppend as commit} from './history-ledger-candidate.mjs';
const cat={schema_version:'1.1',published_at:'2026-12-22',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:['DB Bench Press'],readiness:'Beginner'}]};
const source='1/2/2024\nDB Bench Press\n2 sets of 10 at 50 lb';
const act=(s,type,args={},ctx={})=>confirm(s,preview(s,{expectedRevision:s.revision,type,args},ctx),ctx,{confirmed:true});
function reviewed(ledger,raw=source,choice=null){
 let s=begin(raw,cat);s=act(s,'begin-mapping');s=act(s,'mapping',{groupKey:s.mapping.groups[0].key,exerciseId:'BFIT-00026',scope:'remaining'});s=act(s,'build-draft',{approvedLines:[3],dateByLine:{1:raw.startsWith('1/3')?'2024-01-03':'2024-01-02'},loadBasisByLine:{3:'per-implement'}});
 const ctx=comparison(ledger);s=act(s,'begin-duplicates',{historyRevision:ctx.historyRevision},ctx);
 if(choice)s=act(s,'duplicate',{sourceDateLine:1,choice,scope:'one'},ctx);
 return checkpoint(s);
}
const first=()=>{const l=empty();return commit(l,plan(l,reviewed(l),cat,{batchId:'import-test-0001'}),cat,{confirmed:true})};
const tests=[
 ['append preserves source and no fabricated times',()=>{const l=first(),s=l.batches[0].sessions[0];assert.equal(l.revision,1);assert.equal(s.entries.length,2);assert.equal(s.recordedAt,undefined);assert.equal(l.batches[0].sourceText,source);assert.equal(s.provenance,'user-reviewed-import')}],
 ['preview does not mutate',()=>{const l=empty();plan(l,reviewed(l),cat,{batchId:'import-test-0001'});assert.deepEqual(l,empty())}],
 ['confirmation mandatory',()=>{const l=empty();assert.throws(()=>commit(l,plan(l,reviewed(l),cat,{batchId:'import-test-0001'}),cat))}],
 ['stale revision rejected',()=>{const l=empty(),p=plan(l,reviewed(l),cat,{batchId:'import-test-0001'});assert.throws(()=>commit(first(),p,cat,{confirmed:true}))}],
 ['tampered preview rejected',()=>{const l=empty(),p=plan(l,reviewed(l),cat,{batchId:'import-test-0001'});p.sessions[0].entries[0].reps=999;assert.throws(()=>commit(l,p,cat,{confirmed:true}))}],
 ['exact original file cannot repeat',()=>{const l=first();assert.throws(()=>plan(l,reviewed(l,source,'keep-both'),cat,{batchId:'import-test-0002'}))}],
 ['duplicate decision required',()=>{const l=first();assert.throws(()=>plan(l,reviewed(l,source+'\nNote'),cat,{batchId:'import-test-0002'}))}],
 ['different dates append safely',()=>{const l=first(),p=plan(l,reviewed(l,source.replace('1/2','1/3')),cat,{batchId:'import-test-0002'});const n=commit(l,p,cat,{confirmed:true});assert.equal(n.revision,2);assert.deepEqual(n.batches[0],l.batches[0])}],
 ['explicit partial acknowledgment',()=>{const l=empty(),p=plan(l,reviewed(l,source+'\nUnrecognized note'),cat,{batchId:'import-test-0001'});assert.equal(p.requiresPartialAcknowledgment,true);assert.throws(()=>commit(l,p,cat,{confirmed:true}));assert.equal(commit(l,p,cat,{confirmed:true,acknowledgePartial:true}).batches[0].omissions[0].line,4)}],
 ['comparison projection carries canonical facts',()=>{const c=comparison(first());assert.equal(c.existing[0].entries[0].exerciseId,'BFIT-00026');assert.equal(c.existing[0].entries[0].sourceLine,undefined)}],
 ['invalid provenance rejected',()=>{const l=first();l.batches[0].sessions[0].entries[0].sourceLine=999;assert.throws(()=>validate(l))}],
 ['duplicate source result rejected',()=>{const l=first();l.batches[0].sessions[0].entries.push(l.batches[0].sessions[0].entries[0]);assert.throws(()=>validate(l))}],
 ['invalid revision rejected',()=>assert.throws(()=>validate({...first(),revision:9}))]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
