import assert from 'node:assert/strict';
import {buildImportedHistoryReportAppendix as report} from './history-report-appendix.mjs';
const catalog={schema_version:'1.1',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:[],readiness:'Beginner'}]};
const batch=(id,date,amount)=>({id,sourceText:date+'\nDB Bench Press\nPrivate source note',omissions:[{line:3,kind:'unclassified'}],sessions:[{id:id+'-line-1',date,sourceDateLine:1,provenance:'user-reviewed-import',entries:[{exerciseId:'BFIT-00026',sourceExerciseLine:2,sourceLine:3,sourceSetIndex:0,reps:10,sideReps:null,repSegments:null,sideBasis:null,load:{amount,unit:'lb',basis:'per-implement'},height:null,role:'unknown',ordinal:null}]}]});
const ledger={schema:1,revision:2,batches:[batch('import-first','2024-01-02',50),batch('import-second','2024-02-02',60)]};
const run=(l=ledger)=>report(l,catalog,{start:'2024-01-01',end:'2024-12-31'});
const checks=[
 ['appendix separate from native report',()=>{const r=run();assert.equal(r.version,'imported-history-appendix-v1');assert.equal(r.releaseAdmission,false)}],
 ['real date charts and correct values',()=>{const c=run().charts[0];assert.deepEqual(c.points,[{date:'2024-01-02',value:50},{date:'2024-02-02',value:60}]);assert.equal(c.unit,'lb')}],
 ['descriptive comparison',()=>{const c=run().comparisons[0];assert.equal(c.changePercent,20);assert.match(c.interpretation,/not a strength-gain/)}],
 ['unknown role visibly marked',()=>assert.match(run().charts[0].context,/Role not recorded/)],
 ['all tables have education',()=>assert.deepEqual(run().tables.map(t=>t.name),run().education.map(e=>e.name))],
 ['raw source notes not exported',()=>assert.equal(JSON.stringify(run()).includes('Private source note'),false)],
 ['all-time omission clearly scoped',()=>assert.match(run().tables.at(-1).description,/all imported source batches/)],
 ['no native completion statistics',()=>assert.equal(run().tables[0].rows.some(r=>r[0]==='Completed'),false)],
 ['empty ledger no fabricated series',()=>{const r=run({schema:1,revision:0,batches:[]});assert.equal(r.charts.length,0);assert.equal(r.comparisons.length,0);assert.equal(r.tables[0].rows[0][1],0)}],
 ['no mutation',()=>{const before=JSON.stringify(ledger);run();assert.equal(JSON.stringify(ledger),before)}]
];
for(const [name,test] of checks){test();console.log('PASS',name)}
