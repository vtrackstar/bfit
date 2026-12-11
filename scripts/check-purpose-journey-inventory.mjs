// Draft inventory shape check only: does not execute any public journeys or prove their correctness.
// Run manually from repo root: node scripts/check-purpose-journey-inventory.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const config=JSON.parse(fs.readFileSync('config/bfit-journeys.json','utf8'));
assert.equal(config.schemaVersion,1);
const ids=new Set(), paths=new Set(), journeyIds=new Set();
for(const r of config.resources){
  assert.ok(r.id&&r.audience&&r.path&&r.status);
  assert.ok(!ids.has(r.id),'Duplicate resource '+r.id);ids.add(r.id);
  assert.ok(!paths.has(r.path),'Duplicate resource path '+r.path);paths.add(r.path);
  assert.ok(fs.existsSync(r.path),'Missing resource '+r.path);
  assert.ok(r.journeys.length,'No journeys '+r.id);
  for(const j of r.journeys){
    const id=r.id+'/'+j.id;
    assert.ok(!journeyIds.has(id),'Duplicate journey '+id);journeyIds.add(id);
    assert.ok(config.types.includes(j.purpose),'Unknown purpose '+id);
    assert.ok(j.entry&&j.outcome&&j.verification&&j.selectorStatus,'Missing contract detail '+id);
    assert.ok(j.states.length&&j.states.every(x=>config.states.includes(x)),'Unknown state '+id);
    assert.ok(Array.isArray(j.forbidden),'Missing negative expectations '+id);
  }
}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const publicPaths=['index.html','404.html',...['guides','milestones','exercise-library','coaching','resources','start','app-guide'].flatMap(walk).filter(x=>x.endsWith('.html'))];
for(const p of publicPaths)assert.ok(paths.has(p),'Uninventoried HTML '+p);
for(const p of config.planned)assert.ok(fs.existsSync(p.path),'Missing planning manifest '+p.path);
console.log('Inventory shape and HTML coverage: '+ids.size+' resources, '+journeyIds.size+' draft journeys. Runtime and human verification still pending.');
