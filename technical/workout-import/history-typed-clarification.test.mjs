import {createConflictReview as create} from './history-conflict-review.mjs';
import {clarificationExamples as examples,previewTypedClarification as preview,confirmTypedClarification as confirm} from './history-typed-clarification.mjs';
import assert from 'node:assert/strict';
const src='Box jumps\n1:24\n2:24\n3:30\nDB bench press\n2 sets of 10 on 120\nDB curls\n2 sets of 10 on 30\nDB bench press\n1 set of 8 at 50 kg';
const group=(s,type)=>s.groups.find(g=>g.type===type);
const box='The first number is reps and the second is box height in inches';
const make=(s,type,text,extra={})=>preview(s,{groupKey:group(s,type).key,text,...extra});
const tests=[
 ['examples provided',()=>assert.equal(examples('box-notation').length,2)],
 ['every supported example resolves',()=>{const cases={'box-notation':'Box jumps\n1:24','load-unit':'DB bench press\n2 sets of 10 on 50','rep-segments':'Pull-ups\nFirst set: 5/3','warmup-role':'DB bench press\nWarm up at 30: 8'};for(const [type,raw] of Object.entries(cases)){const s=create(raw);for(const e of examples(type)){assert.equal(make(s,type,e.text).choice,e.choice)}}}],
 ['preview does not mutate',()=>{const s=create(src),p=make(s,'box-notation',box);assert.equal(s.decisions.length,0);assert.equal(p.affected.length,3);assert.equal(p.affected[1].proposed.reps,2)}],
 ['explicit confirm required',()=>{const s=create(src),p=make(s,'box-notation',box);assert.throws(()=>confirm(s,p));assert.equal(confirm(s,p,{confirmed:true}).decisions.length,3)}],
 ['single override',()=>{const s=create(src),p=make(s,'box-notation',box,{scope:'one',line:2}),n=confirm(s,p,{confirmed:true});assert.equal(n.decisions.length,1);assert.equal(n.clarifications[0].text,box)}],
 ['bulk excludes prior decision',()=>{const s=create(src),n=confirm(s,make(s,'box-notation',box,{scope:'one',line:2}),{confirmed:true});assert.equal(make(n,'box-notation',box).affected.length,2)}],
 ['ambiguous instruction not applied',()=>{const s=create(src);assert.equal(make(s,'box-notation','Maybe reps or set number').status,'MANUAL_REVIEW')}],
 ['negation fails closed',()=>{const s=create(src);assert.equal(make(s,'box-notation','Not '+box).status,'MANUAL_REVIEW')}],
 ['cross-type rule rejected',()=>{const s=create(src);assert.equal(make(s,'box-notation','All unspecified weights are in pounds').status,'MANUAL_REVIEW')}],
 ['explicit units excluded',()=>{const s=create(src),p=make(s,'load-unit','All unspecified weights are in pounds');assert.equal(p.affected.length,1);assert.equal(p.affected[0].proposed.load.unit,'lb')}],
 ['stale preview rejected',()=>{const s=create(src),p=make(s,'box-notation',box),n=confirm(s,p,{confirmed:true});assert.throws(()=>confirm(n,p,{confirmed:true}))}],
 ['tampered preview rejected',()=>{const s=create(src),p=make(s,'box-notation',box);p.affected[0].proposed.reps=999;assert.throws(()=>confirm(s,p,{confirmed:true}))}],
 ['unsupported date retained',()=>{const s=create('5/4\nPull-ups');assert.equal(make(s,'missing-year','The dates in this section are from 2024').status,'MANUAL_REVIEW')}],
 ['length bound',()=>assert.throws(()=>make(create(src),'box-notation','x'.repeat(501)))],
 ['no save authority',()=>{const s=create(src),n=confirm(s,make(s,'box-notation',box),{confirmed:true});assert.equal(n.saveAuthorized,false);assert.equal(n.sourceText,src)}]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
