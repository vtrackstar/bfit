import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createConflictReview as create} from './history-conflict-review.mjs';
import {historicalLibraryIndex as index,historicalExerciseSuggestions as suggest,createHistoricalMappingReview as mapping,previewHistoricalMapping as preview,confirmHistoricalMapping as confirm,historicalMappingDraftInputs as inputs,createCatalogHistoricalReview as catalogReview} from './history-exercise-mapping.mjs';
const catalog={schema_version:'1.1',entries:[{id:'BFIT-00001',name:'Dumbbell Bench Press',aliases:['DB Bench Press','Bench Press'],readiness:'Beginner',equipment:'Dumbbells'},{id:'BFIT-00002',name:'Barbell Bench Press',aliases:['Bench Press'],readiness:'Intermediate',equipment:'Barbell'},{id:'BFIT-00265',name:'Withheld Test',aliases:['Dumbbell Bench Press'],readiness:'WITHHELD'}]};
const src='1/2/2024\nDB bench press\nSet 1: 8\n1/3/2024\nDB bench press\nSet 1: 10\nBarbell bench press\nSet 1: 8';
const c=create(src),start=()=>mapping(c,catalog);
const make=(s,id='BFIT-00001',scope='remaining',line)=>preview(s,{expectedRevision:s.revision,groupKey:s.groups[0].key,exerciseId:id,scope,line});
const tests=[
 ['repeated source headings grouped',()=>assert.equal(start().groups[0].members.length,2)],
 ['equipment variants separate',()=>assert.equal(start().groups.length,2)],
 ['shared alias not unique',()=>assert.ok(suggest(index(catalog),'Bench Press').every(e=>e.match==='ambiguous-exact'))],
 ['withheld collision not unique',()=>assert.equal(suggest(index(catalog),'Dumbbell Bench Press')[0].match,'ambiguous-exact')],
 ['withheld not selectable',()=>assert.throws(()=>make(start(),'BFIT-00265'))],
 ['preview only',()=>{const s=start(),p=make(s);assert.equal(p.affected.length,2);assert.equal(s.mappings.length,0)}],
 ['explicit confirmation',()=>{const s=start();assert.throws(()=>confirm(s,make(s)));assert.equal(confirm(s,make(s),{confirmed:true}).mappings.length,2)}],
 ['individual override preserved',()=>{let s=start();s=confirm(s,make(s,'BFIT-00002','one',2),{confirmed:true});s=confirm(s,make(s),{confirmed:true});assert.equal(s.mappings.find(m=>m.line===2).exerciseId,'BFIT-00002')}],
 ['no cross-group mapping',()=>assert.throws(()=>make(start(),'BFIT-00001','one',7))],
 ['stale preview',()=>{const s=start(),p=make(s),n=confirm(s,p,{confirmed:true});assert.throws(()=>confirm(n,p,{confirmed:true}))}],
 ['tampered preview',()=>{const s=start(),p=make(s);p.affected[0].exerciseId='BFIT-00002';assert.throws(()=>confirm(s,p,{confirmed:true}))}],
 ['duplicate catalog id rejected',()=>assert.throws(()=>index({...catalog,entries:[catalog.entries[0],catalog.entries[0]]}))],
 ['draft input uses eligible IDs',()=>{const s=start(),n=confirm(s,make(s),{confirmed:true}),i=inputs(n,c);assert.deepEqual(i.exerciseByLine,{2:'BFIT-00001',5:'BFIT-00001'});assert.ok(!i.libraryIds.includes('BFIT-00265'))}],
 ['stale conflict revision rejected',()=>assert.throws(()=>inputs(start(),{...c,revision:1}))],
 ['unknown search no substitution',()=>assert.equal(suggest(index(catalog),'unicorn exercise').length,0)],
 ['catalog name extends initial aliases',()=>{const cat={...catalog,entries:[...catalog.entries,{id:'BFIT-00003',name:'Reverse Lunge',aliases:['Reverse Lunges'],readiness:'Beginner'}]};const s=catalogReview('1/2/2024\nReverse Lunges\nSet 1: 8',cat);assert.equal(s.review.rows[1].kind,'exercise-candidate');assert.equal(s.review.rows[1].catalogMatch,'unique-exact');assert.equal(s.review.rows[2].kind,'set-candidate');assert.equal(s.review.rows[1].libraryId,null)}],
 ['catalog collision remains unresolved',()=>{const s=catalogReview('1/2/2024\nBench Press\nSet 1: 8',catalog);assert.equal(s.review.rows[1].catalogMatch,'ambiguous-exact');assert.equal(s.review.rows[1].libraryId,null)}],
 ['withheld-only label not recognized',()=>assert.equal(catalogReview('Withheld Test\nSet 1: 8',catalog).review.rows[0].kind,'unclassified')]
];
for(const [name,test] of tests){test();console.log('PASS',name)}
const real=JSON.parse(readFileSync(new URL('../../exercise-library/catalog.json',import.meta.url),'utf8'));
const realIndex=index(real);
assert.equal(realIndex.all.size,real.entries.length);
assert.ok(realIndex.all.size>=264);
assert.ok(!realIndex.all.get('BFIT-00265')?.eligible);
assert.ok(suggest(realIndex,'Goblet Squat').some(e=>e.id==='BFIT-00001'));
const actual=mapping(create('1/2/2024\nGoblet Squat\nSet 1: 8'),real);
const actualPreview=preview(actual,{expectedRevision:0,groupKey:actual.groups[0].key,exerciseId:'BFIT-00001',scope:'remaining'});
assert.equal(confirm(actual,actualPreview,{confirmed:true}).mappings[0].exerciseId,'BFIT-00001');
console.log('PASS real bundled catalog IDs and mapping');
