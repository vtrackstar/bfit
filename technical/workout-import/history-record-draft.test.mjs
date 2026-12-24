import {createConflictReview as create,applyConflictDecision as apply} from './history-conflict-review.mjs';
import {buildHistoricalDraft as build,findHistoricalDuplicateCandidates as duplicates} from './history-record-draft.mjs';
import assert from 'node:assert/strict';
const src='1/2/2024\nDB bench press\n2 sets of 10 at 50 lb\n1/2/2024\nDB bench press\n1 set of 8 at 50 lb';
const cfg={expectedRevision:0,approvedLines:[3,6],dateByLine:{1:'2024-01-02',4:'2024-01-02'},exerciseByLine:{2:'db-bench',5:'db-bench'},loadBasisByLine:{3:'per-implement',6:'per-implement'},libraryIds:['db-bench']};
const tests=[
 ['same day sessions stay separate',()=>{const d=build(create(src),cfg);assert.equal(d.sessions.length,2);assert.equal(d.sessions[0].entries.length,2);assert.equal(d.held.length,0)}],
 ['source provenance and no fake timestamps',()=>{const d=build(create(src),cfg),e=d.sessions[0].entries[0];assert.equal(e.sourceLine,3);assert.equal(e.sourceSetIndex,0);assert.equal(d.sourceText,src);assert.equal(e.recordedAt,undefined);assert.equal(d.saveAuthorized,false)}],
 ['date required',()=>assert.equal(build(create(src),{...cfg,dateByLine:{}}).held.length,2)],
 ['date conflict held',()=>assert.equal(build(create(src),{...cfg,dateByLine:{1:'2025-01-02',4:'2024-02-02'}}).held.length,2)],
 ['invalid calendar held',()=>assert.equal(build(create(src),{...cfg,dateByLine:{1:'2024-02-30',4:'2024-01-02'}}).held.length,1)],
 ['library mapping required',()=>assert.equal(build(create(src),{...cfg,libraryIds:[]}).held.length,2)],
 ['load basis required',()=>assert.equal(build(create(src),{...cfg,loadBasisByLine:{}}).held.length,2)],
 ['unselected visible',()=>assert.equal(build(create(src),{...cfg,approvedLines:[3]}).unselectedLines[0],6)],
 ['invalid selection rejected',()=>assert.throws(()=>build(create(src),{...cfg,approvedLines:[2]}))],
 ['revision stale rejected',()=>assert.throws(()=>build(create(src),{...cfg,expectedRevision:5}))],
 ['exact same day is potential duplicate',()=>{const d=build(create(src),cfg),old={id:'old',date:d.sessions[0].date,entries:d.sessions[0].entries};assert.equal(duplicates(d,[old])[0].kind,'same-date-exact-facts')}],
 ['different day same weights not duplicate',()=>{const d=build(create(src),cfg);assert.equal(duplicates(d,[{id:'old',date:'2024-01-09',entries:d.sessions[0].entries}]).length,0)}],
 ['same day partial overlap',()=>{const d=build(create(src),cfg);assert.equal(duplicates(d,[{id:'old',date:d.sessions[0].date,entries:[d.sessions[0].entries[0]]}])[0].kind,'same-date-overlap')}],
 ['duplicates do not mutate draft',()=>{const d=build(create(src),cfg),before=JSON.stringify(d);duplicates(d,[{id:'old',date:d.sessions[0].date,entries:d.sessions[0].entries}]);assert.equal(JSON.stringify(d),before)}],
 ['held group excludes approved row',()=>{let s=create(src);const g=s.groups.find(x=>x.type==='exercise-label');s=apply(s,{expectedRevision:0,groupKey:g.key,choice:'hold',scope:'remaining'});assert.equal(build(s,{...cfg,expectedRevision:1}).held.length,2)}],
 ['ordinal labels normalized without inventing last set number',()=>{const raw='1/2/2024\nDB bench press\nFirst set: 8\n3rd set: 7\nLast set: 6';const d=build(create(raw),{expectedRevision:0,approvedLines:[3,4,5],dateByLine:{1:'2024-01-02'},exerciseByLine:{2:'db-bench'},libraryIds:['db-bench']});assert.deepEqual(d.sessions[0].entries.map(e=>e.ordinal),[1,3,null])}],
 ['large same-day comparison preserves exact and partial matches',()=>{const e={exerciseId:'a',reps:10,sideReps:null,repSegments:null,sideBasis:null,load:null,height:null,role:'unknown'};const old=Array.from({length:1000},(_,i)=>({id:'old-'+i,date:'2024-01-02',entries:[{...e,reps:i+1}]}));const d={sessions:[{sourceDateLine:1,date:'2024-01-02',entries:[e]}]};assert.equal(duplicates(d,old).length,1);assert.equal(duplicates(d,old)[0].existingId,'old-9')}],
 ['duplicate explosion fails closed instead of truncating',()=>{const e={exerciseId:'a',reps:10,sideReps:null,repSegments:null,sideBasis:null,load:null,height:null,role:'unknown'},old=Array.from({length:300},(_,i)=>({id:'old-'+i,date:'2024-01-02',entries:[e]})),d={sessions:Array.from({length:300},(_,i)=>({sourceDateLine:i+1,date:'2024-01-02',entries:[e]}))};assert.throws(()=>duplicates(d,old))}]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
