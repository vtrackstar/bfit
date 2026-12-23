// Validate the in-repo Exercise & Movement Library's static release and stable BFIT links.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createRequire} from 'node:module';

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
 if(!stagedIds.has(entry.id))assert.match(entry.last_reviewed,/^\d{4}-\d{2}-\d{2}$/,'Invalid legacy review date on '+entry.id);
}
assert.equal(new Set(snapshot.entries.map(entry=>entry.name.trim().toLocaleLowerCase())).size,snapshot.entries.length,'Duplicate exercise names require editorial reconciliation');
 // Execute the browser feed validator against the embedded baseline, not only syntax-check it.
const feedContext={};
vm.runInNewContext(fs.readFileSync(base+'catalog-feed.js','utf8'),feedContext,{filename:'catalog-feed.js'});
assert.ok(feedContext.BFitCatalog,'Catalog feed validator did not expose its API');
const feedApi=feedContext.BFitCatalog;
const validatedBaseline=feedApi.validate(snapshot);
assert.equal(validatedBaseline.entries.length,snapshot.entries.length,'Feed validator changed the baseline entry count');
assert.ok(validatedBaseline.entries.every(entry=>entry.id&&entry.name&&entry.steps),'Feed validator returned incomplete baseline entries');
const optionalLinksSnapshot=JSON.parse(JSON.stringify(snapshot));
delete optionalLinksSnapshot.entries[0].search_url;
delete optionalLinksSnapshot.entries[0].source_urls;
assert.equal(feedApi.validate(optionalLinksSnapshot).entries.length,snapshot.entries.length,'Optional query/source links must not block catalog validation');
function assertFeedRejects(data,message){
 assert.throws(()=>feedApi.validate(data),undefined,message);
}
const duplicateFeed=JSON.parse(JSON.stringify(snapshot));
duplicateFeed.entries[1].id=duplicateFeed.entries[0].id;
assertFeedRejects(duplicateFeed,'Feed validator must reject duplicate exercise IDs');
const missingStepsFeed=JSON.parse(JSON.stringify(snapshot));
missingStepsFeed.entries[0].steps='';
assertFeedRejects(missingStepsFeed,'Feed validator must reject missing exercise instructions');
const invalidSearchFeed=JSON.parse(JSON.stringify(snapshot));
invalidSearchFeed.entries[0].search_url='javascript:alert(1)';
assertFeedRejects(invalidSearchFeed,'Feed validator must reject unsafe search URLs');
const invalidDemoFeed=JSON.parse(JSON.stringify(snapshot));
invalidDemoFeed.entries[0].demo_status='Approved';
assertFeedRejects(invalidDemoFeed,'Feed validator must reject unknown demo status values');


// Keep readiness-language triage counts reproducible against the catalog snapshot.
const readinessSupport=snapshot.entries.filter(entry=>entry.readiness==='Match support, range and effort to current ability');
const readinessRunning=snapshot.entries.filter(entry=>entry.readiness==='Match the session to recent running and faster-work experience');
const readinessStaged=snapshot.entries.filter(entry=>entry.readiness==="Use the guide's readiness requirements; follow applicable setup and support instructions.");
assert.equal(readinessSupport.length,45,'Baseline support/range readiness triage changed; reconcile the editorial worklist');
assert.equal(readinessRunning.length,17,'Running readiness triage changed; reconcile the editorial worklist');
assert.equal(readinessStaged.length,22,'Staged readiness placeholders changed; reconcile staged review');
assert.ok(readinessStaged.every(entry=>stagedIds.has(entry.id)),'A non-staged entry unexpectedly uses staged readiness placeholder');

// Keep the dated human-review queue reproducible against the catalog snapshot.
// CSV parsing is deliberately small but handles quoted commas, escaped quotes and CRLF.
function parseCsv(source){
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){
   if(ch==='"'&&source[i+1]==='"'){field+='"';i++;}
   else if(ch==='"')quoted=false;
   else field+=ch;
  }else if(ch==='"')quoted=true;
  else if(ch===','){row.push(field);field='';}
  else if(ch==='\n'){row.push(field);rows.push(row);row=[];field='';}
  else if(ch!=='\r')field+=ch;
 }
 assert.equal(quoted,false,'Unterminated quoted field in exercise review queue');
 if(field.length||row.length){row.push(field);rows.push(row);}
 return rows;
}
const reviewQueuePath='docs/audit/exercise-library-content-review-queue-2026-12-21.csv';
const queueRows=parseCsv(fs.readFileSync(reviewQueuePath,'utf8'));
const queueHeader=['exercise_id','exercise_name','review_flags','flagged_fields','last_reviewed_legacy','staged_candidate','reviewer_status','reviewer_decision','review_notes'];
assert.deepEqual(queueRows[0],queueHeader,'Exercise review queue header changed');
const queue=queueRows.slice(1).filter(row=>row.length);
const genericSafety='Use the setup and amount of exercise specified in your guide. Stop the workout if movement hurts or you are unsure about symptoms; contact a qualified healthcare professional before returning to affected training. Stop a set if you lose control.';
const expectedQueue=new Map();
let repeatedSafetyCount=0,shortProgressionFieldCount=0;
for(const entry of snapshot.entries){
 const flags=[],fields=[];
 if(entry.safety===genericSafety){flags.push('repeated_generic_safety_text');fields.push('safety');repeatedSafetyCount++;}
 for(const field of ['easier','harder']){
  if(typeof entry[field]==='string'&&entry[field].length<40){flags.push('short_progression_text');fields.push(field);shortProgressionFieldCount++;}
 }
 if(flags.length)expectedQueue.set(entry.id,{
  name:entry.name,flags:flags.join(';'),fields:fields.join(';'),
  date:entry.last_reviewed||'',staged:stagedIds.has(entry.id)?'yes':'no'
 });
}
assert.equal(queue.length,199,'Exercise review queue row count changed; regenerate and reconcile the dated worklist');
assert.equal(expectedQueue.size,199,'Exercise review queue eligibility changed; regenerate and reconcile the dated worklist');
assert.equal(repeatedSafetyCount,154,'Repeated-safety review prompt count changed');
assert.equal(shortProgressionFieldCount,96,'Short-progression review prompt count changed');
const queuedIds=new Set();
let queuedStagedCount=0;
for(const row of queue){
 assert.equal(row.length,queueHeader.length,'Unexpected column count in exercise review queue');
 const [id,name,flags,fields,date,staged,status,decision,notes]=row;
 assert.ok(!queuedIds.has(id),'Duplicate exercise review queue ID '+id);
 queuedIds.add(id);
 const expected=expectedQueue.get(id);
 assert.ok(expected,'Unexpected exercise in review queue '+id);
 assert.deepEqual([name,flags,fields,date,staged],[expected.name,expected.flags,expected.fields,expected.date,expected.staged],'Stale exercise review queue row '+id);
 assert.equal(status,'','Reviewer status must remain blank until a real review');
 assert.equal(decision,'','Reviewer decision must remain blank until a real review');
 assert.equal(notes,'','Reviewer notes must remain blank until a real review');
 if(staged==='yes')queuedStagedCount++;
}
assert.equal(queuedIds.size,expectedQueue.size,'Exercise review queue is missing eligible catalog entries');
for(const id of expectedQueue.keys())assert.ok(queuedIds.has(id),'Missing exercise review queue entry '+id);
assert.equal(queuedStagedCount,17,'Staged-candidate review queue count changed');
for(const record of variationStaging.records){
 const entry=snapshot.entries.find(e=>e.id===record.id);
 assert.ok(entry,'Missing staged variation '+record.id);
 assert.equal(entry.name,record.name,'Variation name mismatch '+record.id);
 // The dated register preserves the original draft. Revised beta copy must be distinct,
 // complete and no longer rely on generic guide placeholders.
 assert.notEqual(entry.steps,record.entry.steps,'Staged variation instructions were not revised '+record.id);
 assert.notEqual(entry.safety,record.entry.safety,'Staged variation safety text was not revised '+record.id);
 for(const field of ['readiness','purpose','steps','cues','mistakes','easier','harder','safety'])
  assert.ok(typeof entry[field]==='string'&&entry[field].trim().length>0,'Missing revised beta copy '+field+' on '+record.id);
 assert.ok(!entry.readiness.includes("Use the guide's readiness requirements"),'Generic readiness placeholder remains '+record.id);
 assert.ok(!entry.purpose.includes('Practice comfortable controlled movement.')&&!entry.purpose.includes('Practice the strength movement assigned by your guide.'),'Generic purpose placeholder remains '+record.id);
}
const withheldSwimming=snapshot.entries.find(entry=>entry.id==='BFIT-00265');
assert.match(withheldSwimming.readiness,/WITHHELD from self-guided beta/);
assert.match(withheldSwimming.steps,/withheld from self-guided use/i);
assert.equal(snapshot.entries.filter(entry=>/^WITHHELD from self-guided beta/i.test(entry.readiness)).length,1,'Only the swimming entry may be withheld in this beta catalog');
assert.equal(withheldSwimming.id,'BFIT-00265');
const withheldUiSource=fs.readFileSync(base+'app.js','utf8');
assert.ok(withheldUiSource.includes("'WITHHELD · NOT FOR SELF-GUIDED USE'"),'Withheld entry needs a visible status label');
assert.ok(withheldUiSource.includes("'data-publication-status':withheld?'withheld':'listed'"),'Withheld state must be exposed to browser tests and assistive technology');
assert.ok(withheldUiSource.includes('This entry is displayed for review only. Do not use it as a self-guided workout.'),'Withheld entry needs an explicit usage warning');
const tailoredSafetyIds=['BFIT-00014','BFIT-00015','BFIT-00016','BFIT-00022','BFIT-00023','BFIT-00024','BFIT-00026','BFIT-00027','BFIT-00030','BFIT-00031','BFIT-00032','BFIT-00033','BFIT-00034','BFIT-00035','BFIT-00037','BFIT-00039','BFIT-00042','BFIT-00044','BFIT-00045','BFIT-00047','BFIT-00048'];
for(const id of tailoredSafetyIds){const entry=snapshot.entries.find(item=>item.id===id);assert.ok(entry,'Missing targeted safety revision '+id);assert.notEqual(entry.safety,'Use the setup and amount of exercise specified in your guide. Stop the workout if movement hurts or you are unsure about symptoms; contact a qualified healthcare professional before returning to affected training. Stop a set if you lose control.','Generic safety copy remains on '+id);}
const tailoredSafetyRevisions={'BFIT-00005':/manufacturer-approved|approved by its manufacturer/i,'BFIT-00006':/clear the walking path|set the weight down/i,'BFIT-00011':/without swinging|set them down/i};
for(const [id,pattern] of Object.entries(tailoredSafetyRevisions)){const entry=snapshot.entries.find(item=>item.id===id);assert.ok(entry&&pattern.test(entry.safety),'Missing movement-specific safety guidance on '+id);}
const progressionRevisions={'BFIT-00016':/heel stays down/i,'BFIT-00024':/trunk begins to sway/i,'BFIT-00032':/one component at a time/i,'BFIT-00053':/contacts become heavy/i,'BFIT-00070':/thigh stays still/i,'BFIT-00079':/hips steady/i,'BFIT-00090':/landings become loud/i,'BFIT-00125':/step, turn and return/i,'BFIT-00203':/opposite-arm timing/i};
for(const [id,pattern] of Object.entries(progressionRevisions)){const entry=snapshot.entries.find(item=>item.id===id);assert.ok(entry&&pattern.test(entry.harder),'Missing clearer progression cue on '+id);}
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

const libraryApp=fs.readFileSync(base+'app.js','utf8');
for(const id of ['equipment-filter','area-filter'])assert.ok(html.includes('id="'+id+'"'),'Missing beginner discovery filter '+id);
for(const id of ['muscle-filter','pattern-filter'])assert.ok(html.includes('id="'+id+'"'),'Missing exercise discovery filter '+id);
for(const fragment of ["getElementById('muscle-filter')","getElementById('pattern-filter')","matchesMuscle(e,muscle.value)","matchesPattern(e,pattern.value)"])assert.ok(libraryApp.includes(fragment),'Missing filter behavior '+fragment);
for(const label of ['What it helps with','What you need','How to do it','What to look for','Make it easier'])assert.ok(libraryApp.includes(label),'Missing essential exercise-card label '+label);
console.log('PASS beginner exercise discovery controls and core card labels');

// Expanded metadata batch BFIT-00031 through BFIT-00066.
// Region-dependent recovery/mobility flows deliberately have no fixed muscle group.
for(let n=31;n<=66;n++){
 const id='BFIT-'+String(n).padStart(5,'0');
 const e=snapshot.entries.find(x=>x.id===id);
 assert.ok(e,'Missing metadata batch exercise '+id);
 for(const field of ['movement_pattern','laterality','category','subtype','starting_position','setup','breathing','execution_feel']) assert.ok(e[field]?.trim(),'Missing '+field+' on '+id);
 for(const field of ['muscles_primary','muscles_secondary','equipment_required','equipment_optional','equipment_alternatives','prerequisites']) assert.ok(Array.isArray(e[field]),'Invalid '+field+' on '+id);
 if(!['BFIT-00056','BFIT-00057'].includes(id)) assert.ok(e.muscles_primary.length,'Missing primary muscles '+id);
 assert.ok(!e.safety.startsWith('Use the setup and amount of exercise specified in your guide.'),'Generic safety remains '+id);
}
assert.ok(!snapshot.entries.find(e=>e.id==='BFIT-00032').muscles_primary.concat(snapshot.entries.find(e=>e.id==='BFIT-00032').muscles_secondary).some(m=>/pector|chest/i.test(m)),'Optional push-up must not assign chest to canonical burpees');
assert.ok(!snapshot.entries.find(e=>e.id==='BFIT-00063').muscles_primary.concat(snapshot.entries.find(e=>e.id==='BFIT-00063').muscles_secondary).some(m=>/biceps/i.test(m)),'Hanging knee raise must not be assigned biceps');
console.log('PASS expanded editorial metadata BFIT-00031–00066');

// Expanded metadata batch BFIT-00067 through BFIT-00106.
// A session format (repeated sprints) intentionally does not assign a fixed muscle group.
for(let n=67;n<=106;n++){
 const id='BFIT-'+String(n).padStart(5,'0');
 const e=snapshot.entries.find(x=>x.id===id);
 assert.ok(e,'Missing metadata batch exercise '+id);
 for(const field of ['movement_pattern','laterality','category','subtype','starting_position','setup','breathing','execution_feel']) assert.ok(e[field]?.trim(),'Missing '+field+' on '+id);
 for(const field of ['muscles_primary','muscles_secondary','equipment_required','equipment_optional','equipment_alternatives','prerequisites']) assert.ok(Array.isArray(e[field]),'Invalid '+field+' on '+id);
 if(id!=='BFIT-00097') assert.ok(e.muscles_primary.length,'Missing primary muscles '+id);
 assert.ok(e.safety&&!e.safety.startsWith('Use the setup and amount of exercise specified in your guide.'),'Generic safety remains '+id);
}
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00097').harder,/preserve full recovery/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00105').equipment,/Bodyweight/);
assert.doesNotMatch(snapshot.entries.find(e=>e.id==='BFIT-00105').equipment,/dumbbell/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00077').safety,/catches|designated rest position/i);
console.log('PASS expanded editorial metadata BFIT-00067–00106');

// Expanded metadata batch BFIT-00107 through BFIT-00146.
for(let n=107;n<=146;n++){
 const id='BFIT-'+String(n).padStart(5,'0');
 const e=snapshot.entries.find(x=>x.id===id);
 assert.ok(e,'Missing metadata batch exercise '+id);
 for(const field of ['movement_pattern','laterality','category','subtype','starting_position','setup','breathing','execution_feel']) assert.ok(e[field]?.trim(),'Missing '+field+' on '+id);
 for(const field of ['muscles_primary','muscles_secondary','equipment_required','equipment_optional','equipment_alternatives','prerequisites']) assert.ok(Array.isArray(e[field]),'Invalid '+field+' on '+id);
 if(id!=='BFIT-00115') assert.ok(e.muscles_primary.length,'Missing primary muscles '+id);
 assert.ok(e.safety&&!e.safety.startsWith('Use the setup and amount of exercise specified in your guide.'),'Generic safety remains '+id);
}
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00119').safety,/Never use an ordinary table/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00120').safety,/Do not improvise/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00123').harder,/do not add external weight/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00142').safety,/stop fully before dismounting/i);
console.log('PASS expanded editorial metadata BFIT-00107–00146');

// Expanded metadata batch BFIT-00147 through BFIT-00186.
const sessionFormats=new Set(['BFIT-00166',...Array.from({length:11},(_,i)=>'BFIT-'+String(176+i).padStart(5,'0'))]);
for(let n=147;n<=186;n++){
 const id='BFIT-'+String(n).padStart(5,'0');
 const e=snapshot.entries.find(x=>x.id===id);
 assert.ok(e,'Missing metadata batch exercise '+id);
 for(const field of ['movement_pattern','laterality','category','subtype','starting_position','setup','breathing','execution_feel']) assert.ok(e[field]?.trim(),'Missing '+field+' on '+id);
 for(const field of ['muscles_primary','muscles_secondary','equipment_required','equipment_optional','equipment_alternatives','prerequisites']) assert.ok(Array.isArray(e[field]),'Invalid '+field+' on '+id);
 if(sessionFormats.has(id)) assert.equal(e.muscles_primary.length+e.muscles_secondary.length,0,'Session format should not claim a fixed muscle target '+id);
 else assert.ok(e.muscles_primary.length,'Missing primary muscles '+id);
 assert.ok(e.safety&&!e.safety.startsWith('Use the setup and amount of exercise specified in your guide.'),'Generic safety remains '+id);
}
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00158').equipment,/no anchor required/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00177').harder,/do not increase pace/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00184').harder,/do not automatically shorten recovery/i);
console.log('PASS expanded editorial metadata BFIT-00147–00186');

// Expanded metadata batch (40 existing IDs, excluding the reserved ID gaps).
for(const id of ["BFIT-00193","BFIT-00195","BFIT-00196","BFIT-00197","BFIT-00198","BFIT-00199","BFIT-00200","BFIT-00201","BFIT-00203","BFIT-00204","BFIT-00205","BFIT-00206","BFIT-00207","BFIT-00208","BFIT-00209","BFIT-00210","BFIT-00211","BFIT-00212","BFIT-00213","BFIT-00214","BFIT-00215","BFIT-00216","BFIT-00217","BFIT-00218","BFIT-00219","BFIT-00220","BFIT-00221","BFIT-00222","BFIT-00223","BFIT-00224","BFIT-00225","BFIT-00226","BFIT-00227","BFIT-00228","BFIT-00187","BFIT-00188","BFIT-00189","BFIT-00190","BFIT-00191","BFIT-00192"]){
 const e=snapshot.entries.find(x=>x.id===id);
 assert.ok(e,'Missing metadata batch exercise '+id);
 for(const field of ['movement_pattern','laterality','category','subtype','starting_position','setup','breathing','execution_feel']) assert.ok(e[field]?.trim(),'Missing '+field+' on '+id);
 for(const field of ['muscles_primary','muscles_secondary','equipment_required','equipment_optional','equipment_alternatives','prerequisites']) assert.ok(Array.isArray(e[field]),'Invalid '+field+' on '+id);
 if(Number(id.slice(5))>=187&&Number(id.slice(5))<=192) assert.equal(e.muscles_primary.length+e.muscles_secondary.length,0,'Running session should not claim a fixed muscle target '+id);
 else assert.ok(e.muscles_primary.length,'Missing primary muscles '+id);
 assert.ok(e.safety&&!e.safety.startsWith('Use the setup and amount of exercise specified in your guide.'),'Generic safety remains '+id);
}
assert.ok(!snapshot.entries.some(e=>e.safety.startsWith('Use the setup and amount of exercise specified in your guide.')),'Generic safety template remains');
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00218').safety,/live opponent/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00224').safety,/No jump is required/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00225').safety,/No jump is required/i);
console.log('PASS expanded editorial metadata BFIT-00187–00228');

// Final metadata batch and full-catalog structural gate.
for(const id of ["BFIT-00229","BFIT-00230","BFIT-00231","BFIT-00232","BFIT-00233","BFIT-00234","BFIT-00235","BFIT-00236","BFIT-00237","BFIT-00238","BFIT-00239","BFIT-00240","BFIT-00241","BFIT-00242","BFIT-00243","BFIT-00244","BFIT-00245","BFIT-00246","BFIT-00247","BFIT-00248","BFIT-00249","BFIT-00250","BFIT-00251","BFIT-00252","BFIT-00253","BFIT-00254","BFIT-00255","BFIT-00256","BFIT-00257","BFIT-00258","BFIT-00259","BFIT-00260","BFIT-00261","BFIT-00262","BFIT-00263","BFIT-00264","BFIT-00265","BFIT-00266"]){
 const e=snapshot.entries.find(x=>x.id===id);
 assert.ok(e,'Missing metadata batch exercise '+id);
 if(['BFIT-00232','BFIT-00265'].includes(id)) assert.equal(e.muscles_primary.length+e.muscles_secondary.length,0,'Non-targeted reference should not claim a fixed muscle target '+id);
 else assert.ok(e.muscles_primary.length,'Missing primary muscles '+id);
}
for(const e of snapshot.entries){
 for(const field of ["movement_pattern","laterality","category","subtype","starting_position","setup","breathing","execution_feel"]) assert.ok(e[field]?.trim(),'Missing '+field+' on '+e.id);
 for(const field of ["muscles_primary","muscles_secondary","equipment_required","equipment_optional","equipment_alternatives","prerequisites"]) assert.ok(Array.isArray(e[field]),'Invalid '+field+' on '+e.id);
}
for(const id of ['BFIT-00251','BFIT-00254','BFIT-00255','BFIT-00261','BFIT-00263','BFIT-00264']){
 const e=snapshot.entries.find(x=>x.id===id);
 assert.match(e.setup+' '+e.prerequisites.join(' '),/in-person|staff-confirmed/i,'Machine setup restriction '+id);
}
for(const id of ['BFIT-00234','BFIT-00235','BFIT-00236','BFIT-00237','BFIT-00238','BFIT-00239','BFIT-00240','BFIT-00241','BFIT-00242','BFIT-00243','BFIT-00244']) assert.match(snapshot.entries.find(e=>e.id===id).safety,/Safe exit:/i);
assert.match(snapshot.entries.find(e=>e.id==='BFIT-00265').readiness,/^WITHHELD from self-guided beta/i);
console.log('PASS full-catalog expanded metadata structure (264 stable entries)');

// Current schema CSV must round-trip every structured list field.
// Keep legacy parsing available, but never accept legacy/incomplete discovery
// metadata as a replacement for a fully enriched release catalog.
const requireFeed=createRequire(import.meta.url);
const catalogFeed=requireFeed('../exercise-library/catalog-feed.js');
const cleanCatalog=catalogFeed.assertCompleteDiscovery(catalogFeed.validate(snapshot));
const csvCell=v=>'"'+String(Array.isArray(v)?JSON.stringify(v):v??'').replaceAll('"','""')+'"';
const csvHeader=['schema_version','published_at',...catalogFeed.fields,...catalogFeed.metadataFields];
const csvText=[csvHeader.map(csvCell).join(','),...cleanCatalog.entries.map(e=>[cleanCatalog.schema_version,cleanCatalog.published_at,...catalogFeed.fields.map(k=>e[k]),...catalogFeed.metadataFields.map(k=>e[k])].map(csvCell).join(','))].join('\r\n');
assert.deepEqual(catalogFeed.parse(csvText),cleanCatalog,'Expanded catalog CSV round-trip must preserve all structured fields');
const incomplete=structuredClone(cleanCatalog);incomplete.entries[0].movement_pattern='';
assert.throws(()=>catalogFeed.assertCompleteDiscovery(incomplete),/Incomplete discovery metadata/);
assert.throws(()=>catalogFeed.assertCompleteDiscovery({...cleanCatalog,entries:[]}),/Empty catalog/);
assert.ok(fs.readFileSync(base+'app.js','utf8').includes('BFitCatalog.assertCatalogSuccessor(next,current)'),'Refresh must reject incomplete metadata');
console.log('PASS expanded CSV round-trip and complete discovery refresh guard');

const missingId=structuredClone(cleanCatalog);missingId.entries.pop();
assert.throws(()=>catalogFeed.assertCatalogSuccessor(missingId,cleanCatalog),/Missing existing catalog ID/);
const clearedWithholding=structuredClone(cleanCatalog);clearedWithholding.entries.find(e=>e.id==='BFIT-00265').readiness='Beginner';
assert.throws(()=>catalogFeed.assertCatalogSuccessor(clearedWithholding,cleanCatalog),/Unapproved withheld status change/);
assert.equal(catalogFeed.assertCatalogSuccessor(cleanCatalog,cleanCatalog),cleanCatalog);
console.log('PASS refresh preserves stable IDs and withheld restrictions');


 // Execute actual discovery predicates without a DOM. The catalog and HTML remain byte-parity checked above.
 const facetSource=fs.readFileSync(base+'app.js','utf8');
 const facetStart=facetSource.indexOf('const muscleRules=');
 const facetEnd=facetSource.indexOf('let all=data.entries;');
 assert.ok(facetStart>=0&&facetEnd>facetStart);
 const facets=vm.runInNewContext(facetSource.slice(facetStart,facetEnd)+'\n({matchesMuscle,matchesPattern,matchesEquipment,isWithheld,matchesSearch})');
 const optionsFor=id=>[...html.match(new RegExp('<select id="'+id+'">([\\s\\S]*?)</select>'))[1].matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);
 const visible=snapshot.entries.filter(e=>!facets.isWithheld(e));
 for(const [id,predicate] of [['muscle-filter','matchesMuscle'],['pattern-filter','matchesPattern'],['equipment-filter','matchesEquipment']]){
   for(const key of optionsFor(id)){
     assert.ok(visible.some(e=>facets[predicate](e,key)), 'Empty discovery facet '+id+' '+key);
     assert.ok(visible.every(e=>typeof facets[predicate](e,key)==='boolean'));
   }
 }
 const example={muscles_primary:['Anterior deltoid','Rectus abdominis'],muscles_secondary:['Gluteus medius'],movement_pattern:'Horizontal push; anti-extension',category:'Strength',equipment_required:['Barbell'],equipment_optional:[]};
 assert.ok(facets.matchesMuscle(example,'frontdelts'));
 assert.ok(!facets.matchesMuscle(example,'reardelts'));
 assert.ok(facets.matchesMuscle(example,'hipabductors'));
 assert.ok(facets.matchesPattern(example,'horizontalpush'));
 assert.ok(!facets.matchesPattern(example,'verticalpush'));
 assert.ok(facets.matchesEquipment(example,'barbell'));
 assert.ok(!facets.matchesEquipment(example,'pullupbar'));
 assert.ok(!facets.matchesMuscle({...example,muscles_primary:['Deltoids'],muscles_secondary:[]},'frontdelts'),'Generic anatomy must not imply a specific head');
 assert.ok(visible.some(e=>facets.matchesMuscle(e,'frontdelts')&&facets.matchesPattern(e,'horizontalpush')&&facets.matchesEquipment(e,'barbell')),'Combined discovery should have a valid result');
 console.log('PASS specific discovery facets, explicit anatomy and combined filtering');
