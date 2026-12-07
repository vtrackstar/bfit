import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateRegistry,compile,measure,inspectBookDependencies} from './resource-registry.mjs';
const original=JSON.parse(readFileSync(new URL('./resource-registry.json',import.meta.url)));
const mutate=fn=>{const x=structuredClone(original);fn(x);return x;};
test('real registry compiles with explicit public paths',()=>{const x=compile(original,process.cwd());assert.equal(x.resources.length,9);assert.equal(x.unique.length,26);assert.equal(x.resources.find(r=>r.id==='foundation').entry,'guides/foundation/example-week.html');assert(x.sourceBytes>0);});
for(const [name,fn] of [
 ['duplicate ID',x=>x.resources[1].id=x.resources[0].id],
 ['private path',x=>x.resources[0].files.push('guides/private/secret.html')],
 ['paid path',x=>x.resources[0].files.push('guides/paid/plan.html')],
 ['path traversal',x=>x.resources[0].files.push('guides/../secret.html')],
 ['commercial path',x=>x.resources[0].files.push('services/index.html')],
 ['unapproved training',x=>x.resources[0].mode='training'],
 ['unapproved publication',x=>x.resources[0].admission='approved'],
 ['missing entry',x=>x.resources[0].files.shift()],
 ['duplicate dependency',x=>x.resources[0].files.push(x.resources[0].files[0])],
 ['budget bypass',x=>x.budgets.shellBytes=1000000],
 ['unknown query',x=>x.resources[0].queryKeys=['token']]
])test('rejects '+name,()=>assert.throws(()=>validateRegistry(mutate(fn))));
test('shared files count once and limits enforced',()=>{const f={a:{bytes:10},b:{bytes:20}},p={x:['a','b'],y:['b']},s=new Map([['shell',Buffer.alloc(5)]]);const b={uniqueContentBytes:30,shellBytes:5,maxFileBytes:20};assert.deepEqual(measure(f,p,s,b),{uniqueBytes:30,shellBytes:5,perPack:{x:30,y:20},sharedBytesAvoided:20,budgets:b});assert.throws(()=>measure(f,p,s,{...b,uniqueContentBytes:29}));assert.throws(()=>measure(f,p,s,{...b,shellBytes:4}));});

test('chapter books require exact shared safety and navigation dependencies',()=>{const x=mutate(r=>r.resources.find(p=>p.id==='foundation').files=r.resources.find(p=>p.id==='foundation').files.filter(p=>p!=='shared/safety-ledger.js'));assert.throws(()=>validateRegistry(x));});
test('chapter book admission cannot silently point to an interactive index',()=>{const x=mutate(r=>{const p=r.resources.find(p=>p.id==='foundation');p.entry='guides/foundation/index.html';p.files[0]=p.entry;});assert.throws(()=>validateRegistry(x));});

test('book static dependency scan rejects undeclared script and external resource',()=>{
 const r=original.resources.find(p=>p.id==='foundation'),html=readFileSync(r.entry,'utf8');
 assert.equal(inspectBookDependencies(r,html).length,6);
 assert.throws(()=>inspectBookDependencies(r,html.replace('</body>','<script src="unexpected.js"></script></body>')),/Undeclared/);
 assert.throws(()=>inspectBookDependencies(r,html.replace('</body>','<script src="https://example.net/a.js"></script></body>')),/External/);
});
test('book static dependency scan rejects mismatched safety identity and missing dependency',()=>{
 const r=original.resources.find(p=>p.id==='foundation'),html=readFileSync(r.entry,'utf8');
 assert.throws(()=>inspectBookDependencies(r,html.replace('data-safety-source="foundation"','data-safety-source="athleticism"')),/Safety source mismatch/);
 assert.throws(()=>inspectBookDependencies(r,html.replace(/<script[^>]*src="[^"]*safety-ledger\.js"[^>]*><\/script>/i,'')),/absent/);
});

test('existing pack retains its primary route and adds reviewed chapter route',()=>{const x=compile(original,process.cwd());const m=x.resources.find(r=>r.id==='mobility');assert.equal(m.entry,'guides/mobility/');assert.equal(m.bookEntry,'guides/mobility/example-week.html');assert.equal(m.safetySource,'mobility-education');assert(x.packs.mobility.includes(m.bookEntry));});
test('secondary book cannot silently use another safety identity or omit its entry',()=>{assert.throws(()=>validateRegistry(mutate(r=>r.resources.find(p=>p.id==='mobility').safetySource='mobility')));assert.throws(()=>validateRegistry(mutate(r=>r.resources.find(p=>p.id==='mobility').files=r.resources.find(p=>p.id==='mobility').files.filter(p=>!p.endsWith('example-week.html')))));});

test('restored educational glossary dependency is required',()=>{const r=original.resources.find(x=>x.id==='foundation');const html=readFileSync(r.entry,'utf8');assert.throws(()=>inspectBookDependencies({...r,files:r.files.filter(p=>p!=='exercise-library/glossary.js')},html),/Undeclared/);});
