import {createDuplicateReview as create,previewDuplicateDecision as preview,confirmDuplicateDecision as confirm,previewDuplicateMerge as merge,summarizeDuplicateReview as summary} from './history-duplicate-review.mjs';
import assert from 'node:assert/strict';
const entry=(reps=10)=>({exerciseId:'bench',reps,sideReps:null,repSegments:null,sideBasis:null,load:{amount:50,unit:'lb',basis:'per-implement'},height:null,role:'unknown'});
const session=(line,date,entries)=>({sourceDateLine:line,date,entries});
const draft={status:'REVIEW_REQUIRED',saveAuthorized:false,sessions:[session(1,'2024-01-02',[entry(),entry()]),session(5,'2024-01-03',[entry(8)]),session(8,'2024-01-04',[entry(),entry(8)]),session(12,'2024-01-05',[entry()])]};
const existing=[{id:'a',date:'2024-01-02',entries:[entry(),entry()]},{id:'b',date:'2024-01-03',entries:[entry(8)]},{id:'c',date:'2024-01-04',entries:[entry(),entry(6)]}];
const start=()=>create(draft,existing,{historyRevision:7});
const make=(s,line,choice,scope='one',extra={})=>preview(s,{expectedRevision:s.revision,expectedHistoryRevision:s.historyRevision,sourceDateLine:line,choice,scope,...extra});
const tests=[
 ['only same-day candidates',()=>assert.equal(start().groups.length,3)],
 ['bulk exact matches preview only',()=>{const s=start(),p=make(s,1,'keep-existing','remaining-similar');assert.equal(p.affected.length,2);assert.equal(s.decisions.length,0)}],
 ['confirmation required',()=>{const s=start();assert.throws(()=>confirm(s,make(s,1,'keep-both')))}],
 ['bulk keep existing excludes only selected drafts',()=>{const s=start(),n=confirm(s,make(s,1,'keep-existing','remaining-similar'),{confirmed:true});assert.deepEqual(summary(n).excluded,[1,5]);assert.deepEqual(summary(n).held,[8]);assert.deepEqual(summary(n).ready,[12])}],
 ['individual override survives later bulk',()=>{let s=start();s=confirm(s,make(s,1,'keep-both'),{confirmed:true});s=confirm(s,make(s,5,'keep-existing','remaining-similar'),{confirmed:true});assert.deepEqual(summary(s).ready,[1,12])}],
 ['partial conflicts not bulk discarded',()=>assert.throws(()=>make(start(),8,'keep-existing','remaining-similar'))],
 ['merge cannot be bulk',()=>assert.throws(()=>make(start(),1,'review-merge','remaining-similar'))],
 ['stale history rejected',()=>assert.throws(()=>make(start(),1,'keep-both','one',{expectedHistoryRevision:6}))],
 ['tampered preview rejected',()=>{const s=start(),p=make(s,1,'keep-both');p.affected[0].choice='keep-existing';assert.throws(()=>confirm(s,p,{confirmed:true}))}],
 ['merge preview distinguishes unmatched records',()=>{const p=merge(start(),8,'c');assert.equal(p.matches.length,1);assert.equal(p.incomingOnly[0].entry.reps,8);assert.equal(p.existingOnly[0].entry.reps,6);assert.equal(p.mergeAuthorized,false)}],
 ['repeated sets match one-to-one',()=>{const p=merge(start(),1,'a');assert.equal(p.matches.length,2);assert.equal(new Set(p.matches.map(m=>m.existingIndex)).size,2)}],
 ['merge remains held for manual review',()=>{const s=start(),n=confirm(s,make(s,8,'review-merge'),{confirmed:true});assert.deepEqual(summary(n).mergeReview,[8])}],
 ['multiple existing matches restricted',()=>{const s=create(draft,[...existing,{id:'another',date:'2024-01-02',entries:[entry()]}],{historyRevision:7});assert.throws(()=>make(s,1,'keep-existing'));assert.equal(make(s,1,'keep-both').affected.length,1)}],
 ['incoming exact same-day repeat held',()=>{const d={...draft,sessions:[...draft.sessions,session(20,'2024-01-05',[entry()])]};const s=create(d,existing,{historyRevision:7});assert.equal(s.incomingPairs.length,1);assert.deepEqual(summary(s).incomingReview,[12,20])}],
 ['source and existing unchanged',()=>{const before=JSON.stringify([draft,existing]);const s=start();confirm(s,make(s,1,'keep-existing'),{confirmed:true});merge(s,8,'c');assert.equal(JSON.stringify([draft,existing]),before);assert.equal(s.saveAuthorized,false)}],
 ['duplicate existing IDs rejected',()=>assert.throws(()=>create(draft,[existing[0],existing[0]],{historyRevision:7}))]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
