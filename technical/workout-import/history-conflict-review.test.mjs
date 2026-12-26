import {createConflictReview as create,applyConflictDecision as apply,previewBoxNotation as preview} from './history-conflict-review.mjs';
import assert from 'node:assert/strict';
const src='Box jumps\n1:24\n2:24\n3:30\nDB bench press\n2 sets of 10 on 120\nDB curls\n2 sets of 10 on 30\nDB bench press\n1 set of 8 at 50 kg';
const g=(s,type,scope)=>s.groups.find(x=>x.type===type&&(!scope||x.scope===scope));
const choose=(s,group,choice,scope='remaining',line)=>apply(s,{expectedRevision:s.revision,groupKey:group.key,choice,scope,line});
const tests=[
 ['all three ambiguous box rows preserved',()=>{const s=create(src);assert.equal(g(s,'box-notation').members.length,3);assert.equal(s.sourceText,src)}],
 ['two meanings preserved',()=>{const r=create(src).review.rows[1];assert.equal(preview(r,'ordinal-height-in').reps,null);assert.equal(preview(r,'ordinal-height-in').ordinal,1);assert.equal(preview(r,'reps-height-in').reps,1);assert.equal(preview(r,'reps-height-in').height.value,24)}],
 ['bulk remaining respects prior exceptions',()=>{let s=create(src);const group=g(s,'box-notation');s=choose(s,group,'ordinal-height-in','one',2);s=choose(s,group,'reps-height-in');assert.equal(s.decisions.length,3);assert.equal(s.decisions.find(d=>d.line===2).choice,'ordinal-height-in')}],
 ['single exception after bulk',()=>{let s=create(src);const group=g(s,'box-notation');s=choose(s,group,'reps-height-in');s=choose(s,group,'hold','one',3);assert.equal(s.decisions.find(d=>d.line===3).choice,'hold')}],
 ['no cross exercise unit change',()=>{const s=create(src);const a=g(s,'load-unit','db bench press'),b=g(s,'load-unit','db curls');assert.equal(a.members.length,1);assert.equal(b.members.length,1);assert.equal(choose(s,a,'lb').decisions.length,1)}],
 ['explicit kg never in missing unit group',()=>assert.equal(g(create(src),'load-unit','db bench press').members[0].line,6)],
 ['stale revision rejected',()=>{const s=create(src),group=g(s,'box-notation'),next=choose(s,group,'hold');assert.throws(()=>apply(next,{expectedRevision:0,groupKey:group.key,choice:'hold',scope:'one',line:2}))}],
 ['wrong member rejected',()=>{const s=create(src);assert.throws(()=>choose(s,g(s,'box-notation'),'hold','one',6))}],
 ['selected group cannot overwrite prior choice',()=>{let s=create(src);const group=g(s,'box-notation');s=choose(s,group,'hold','one',2);assert.throws(()=>apply(s,{expectedRevision:s.revision,groupKey:group.key,choice:'reps-height-in',scope:'selected',lines:[2,3]}))}],
 ['warmup can stay unknown',()=>{const s=create('DB bench press\nWarm up at 30: 8');assert.ok(g(s,'warmup-role').options.includes('unknown'))}],
 ['hold has no result',()=>assert.equal(preview(create(src).review.rows[1],'hold'),null)],
 ['no save authority',()=>{const s=create(src),next=choose(s,g(s,'box-notation'),'reps-height-in');assert.equal(next.saveAuthorized,false);assert.equal(next.executionAuthorized,false);assert.equal(next.sourceText,src)}]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
