import {reviewHistoricalText as review} from './history-text-review.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const sets=r=>r.rows.filter(x=>x.kind==='set-candidate');
const tests=[
 ['grouped result',()=>{const o=sets(review('DB bench press\n2 sets of 10 on 120'))[0].observation;assert.equal(o.count,2);assert.equal(o.reps,10);assert.equal(o.load.unit,null);assert.equal(o.load.basis,null)}],
 ['explicit unit',()=>assert.equal(sets(review('DB bench press\n1 set of 6 at 30 kg'))[0].observation.load.unit,'kg')],
 ['segments unresolved',()=>{const o=sets(review('Pull-ups\nFirst set: 5/3'))[0].observation;assert.deepEqual(o.repSegments,[5,3]);assert.equal(o.reps,null)}],
 ['unilateral',()=>assert.deepEqual(sets(review('DB curls\nSet 1: R-8 L-9'))[0].observation.sideReps,{right:8,left:9})],
 ['load resets',()=>{const s=sets(review('DB bench press\nWeight: 65\nSet 1: 8\nDB curls\nSet 1: 10'));assert.equal(s[0].observation.load.amount,65);assert.equal(s[1].observation.load,null)}],
 ['ambiguous date boundary',()=>assert.equal(sets(review('DB bench press\n3/3\nSet 1: 8')).length,0)],
 ['unknown heading stops attachment',()=>assert.equal(sets(review('DB bench press\nUnknown machine\nSet 1: 8')).length,0)],
 ['incomplete line stops attachment',()=>assert.equal(sets(review('DB bench press\nWeight: 50\nSet 1:\nSet 2: 8')).length,0)],
 ['recommendations not results',()=>assert.equal(sets(review('DB bench press\nTry 50 next time\nFourth set:')).length,0)],
 ['height not resistance',()=>assert.equal(sets(review('Box jumps\n30 in box')).length,0)],
 ['uncertain equipment not canonical',()=>assert.equal(review('Inclined chest press').rows[0].libraryId,null)],
 ['no bodyweight assumption',()=>assert.equal(sets(review('Pull-ups\nSet 1: 8'))[0].observation.load,null)],
 ['source and authority',()=>{const t='1/2/2024\r\nDB curls\r\nSet 1: 8\r\n';const r=review(t);assert.equal(r.sourceText,t);assert.equal(r.rows.length,4);assert.equal(r.saveAuthorized,false);assert.equal(r.executionAuthorized,false);assert.ok(r.rows.every(x=>x.requiresReview))}]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
if(process.argv[2]){const raw=fs.readFileSync(process.argv[2],'utf8'),r=review(raw);assert.equal(r.sourceText,raw);assert.equal(r.rows.length,r.source.length);assert.ok(r.rows.every((x,i)=>x.raw===r.source[i].raw));const counts={};for(const row of r.rows)counts[row.kind]=(counts[row.kind]??0)+1;const candidates=sets(r);console.log(JSON.stringify({counts,setGroups:candidates.length,representedSets:candidates.reduce((a,x)=>a+x.observation.count,0),segmented:candidates.filter(x=>x.observation.repSegments).length,unilateral:candidates.filter(x=>x.observation.sideReps).length,loadUnknownUnit:candidates.filter(x=>x.observation.load&&!x.observation.load.unit).length,saveAuthorized:r.saveAuthorized,executionAuthorized:r.executionAuthorized}));}
