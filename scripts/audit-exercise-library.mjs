// Validate the in-repo Exercise & Movement Library's static release and stable BFIT links.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const base='exercise-library/';
const html=fs.readFileSync(base+'index.html','utf8');
const snapshot=JSON.parse(fs.readFileSync(base+'catalog.json','utf8'));
const embedded=html.match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/);
assert.ok(embedded,'Missing embedded offline catalog');
const inline=JSON.parse(embedded[1]);
assert.deepEqual(inline,snapshot,'Embedded and machine-readable catalog snapshots differ');
assert.equal(snapshot.schema_version,'1.1');
// Preserve the existing catalog baseline and explicitly track the staged variation additions.
const variationStaging=JSON.parse(fs.readFileSync('docs/audit/exercise-variation-canonical-staging-2026-12-02.json','utf8'));
assert.equal(snapshot.entries.length,242+variationStaging.records.length,'Unexpected catalog snapshot size');
const stagedIds=new Set(variationStaging.records.map(record=>record.id));
assert.equal(stagedIds.size,variationStaging.records.length,'Duplicate staged variation IDs');
assert.equal(variationStaging.records.length,22,'Unexpected staged variation count; reconcile the release register before changing this gate');
const missingReviewDate=snapshot.entries.filter(entry=>!entry.last_reviewed).map(entry=>entry.id);
assert.deepEqual(new Set(missingReviewDate),stagedIds,'Only explicitly staged variations may have a blank legacy review date');
const requiredTextFields=['domain','family','equipment','readiness','purpose','steps','cues','mistakes','easier','harder','units','safety'];
for(const entry of snapshot.entries){
 for(const field of requiredTextFields)assert.ok(typeof entry[field]==='string'&&entry[field].trim(), 'Missing required exercise content '+field+' on '+entry.id);
 if(!stagedIds.has(entry.id))assert.match(entry.last_reviewed,/^\\d{4}-\\d{2}-\\d{2}$/,'Invalid legacy review date on '+entry.id);
}
assert.equal(new Set(snapshot.entries.map(entry=>entry.name.trim().toLocaleLowerCase())).size,snapshot.entries.length,'Duplicate exercise names require editorial reconciliation');
for(const record of variationStaging.records){
 const entry=snapshot.entries.find(e=>e.id===record.id);
 assert.ok(entry,'Missing staged variation '+record.id);
 assert.equal(entry.name,record.name,'Variation name mismatch '+record.id);
 assert.equal(entry.steps,record.entry.steps,'Variation instruction mismatch '+record.id);
 assert.equal(entry.safety,record.entry.safety,'Variation safety mismatch '+record.id);
}
const knownIds=new Set(snapshot.entries.map(e=>e.id));
for(const file of ['guides/build-your-glutes/index.html','guides/conditioning/preview.mjs','guides/50-plus/keep-moving.js','guides/weekend-warrior/index.html']){
 for(const match of fs.readFileSync(file,'utf8').matchAll(/BFIT-\d{5}/g))assert.ok(knownIds.has(match[0]),'Unknown exercise reference '+match[0]+' in '+file);
}
const variantReferences=['guides/build-your-glutes/index.html','guides/conditioning/preview.mjs','guides/50-plus/keep-moving.js','guides/weekend-warrior/index.html'].map(file=>fs.readFileSync(file,'utf8')).join('\n');
for(const record of variationStaging.records)assert.ok(variantReferences.includes(record.id),'Unlinked staged variation '+record.id);
assert.equal(new Set(snapshot.entries.map(x=>x.id)).size,snapshot.entries.length,'Duplicate BFIT IDs');
assert.ok(snapshot.entries.every(x=>/^BFIT-\d{5}$/.test(x.id)&&x.name&&x.steps),'Invalid BFIT ID or missing instructions');
for(const id of ['BFIT-00001','BFIT-00014','BFIT-00126','BFIT-00176','BFIT-00193','BFIT-00228','BFIT-00229','BFIT-00230','BFIT-00231','BFIT-00232','BFIT-00233'])assert.ok(snapshot.entries.some(x=>x.id===id),'Missing stable anchor '+id);
assert.ok(html.includes('<link rel="canonical" href="https://vtrackstar.github.io/bfit/exercise-library/">'));
assert.ok(html.includes('href="https://vtrackstar.github.io/bfit/"'),'Missing hub return link');
for(const fn of ['app.js','catalog-feed.js','feed-config.js']){const js=fs.readFileSync(base+fn,'utf8');new vm.Script(js,{filename:fn});assert.ok(html.includes('src="'+fn+'"'),'Script not loaded: '+fn);}
assert.ok(fs.readFileSync(base+'app.js','utf8').includes("location.hash"),'Missing BFIT hash navigation');
assert.ok(fs.readFileSync('learn/index.html','utf8').includes('href="../exercise-library/"'),'Learn screen does not link to local library');
const pages=['index.html','guides/foundation/index.html','guides/gamer-fit/index.html','guides/run-strong/index.html','guides/athleticism/index.html','guides/50-plus/progress/index.html'];
for(const p of pages)assert.ok(!/bfit-exercise-movement-library\.[\w-]+\.chatgpt\.site/.test(fs.readFileSync(p,'utf8')),'Stale library host in '+p);
console.log('PASS Exercise Library: '+snapshot.entries.length+' unique IDs, snapshot integrity, scripts, hub and guide links');

const workout=fs.readFileSync('guides/build-your-mobility/index.html','utf8');
const refMatch=workout.match(/^const exerciseReferences=(\{[^\n]*\});$/m);assert.ok(refMatch,'Missing exact Mobility reference map');const refs=JSON.parse(refMatch[1]);
assert.equal(Object.keys(refs).length,18);
for(const [key,ref] of Object.entries(refs))assert.ok(snapshot.entries.some(e=>e.id===ref[0]),'Missing catalog reference '+key);
assert.ok(!snapshot.entries.some(e=>['BFIT-00194','BFIT-00202'].includes(e.id)),'Unapproved legacy record');
assert.ok(fs.readFileSync(base+'feed-config.js','utf8').includes('new URL("catalog.json", document.baseURI)'),'Public refresh must use reviewed repository JSON');
console.log('PASS all 18 Mobility Workout reference mappings and repository feed configuration');

for(const id of ['equipment-filter','area-filter'])assert.ok(html.includes('id="'+id+'"'),'Missing beginner discovery filter '+id);
const libraryApp=fs.readFileSync(base+'app.js','utf8');for(const label of ['What it helps with','What you need','How to do it','What to look for','Make it easier'])assert.ok(libraryApp.includes(label),'Missing essential exercise-card label '+label);
console.log('PASS beginner exercise discovery controls and core card labels');
