import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fullCatalog} from './bfit-full-catalog.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8')),full=fullCatalog(read('config/bfit-program-catalog.json'),read('config/bfit-video-review-catalog.json')),copy=read('ops/payment-intake/full-catalog-copy-packet.draft.json');
assert.equal(copy.publicationEnabled,false);assert.equal(copy.sendEnabled,false);assert.equal(copy.routes.length,36);assert.equal(copy.forms.length,7);
assert.equal(copy.routes.filter(r=>r.existingForm).length,4);
for(const e of full.entries){const r=copy.routes.find(x=>x.key===e.key);assert.ok(r);assert.equal(r.label,e.name);assert.equal(r.priceCents,e.cents);assert.deepEqual(r.fieldKeys,e.requiredFields);if(!r.existingForm){assert.deepEqual([...r.fields.map(x=>x.key)].sort(),[...e.requiredFields].sort());assert.ok(r.fields.every(x=>x.required&&x.title&&x.type));}}
const screen=copy.forms.find(x=>x.key==='expanded-screen');assert.equal(screen.fields.find(x=>x.key==='program_key').choices.length,32);assert.equal(screen.branches.length,5);
for(const k of ['fit_goal','fit_context','fit_access'])assert.ok(screen.fields.some(x=>x.key===k&&x.type==='PARAGRAPH_TEXT'&&x.required));
assert.ok(screen.branches.every(x=>copy.stopSections[x.destination]&&x.hold.length));
const programForms=copy.forms.filter(x=>x.selectorLastInCommonSection);assert.equal(programForms.length,4);assert.equal(programForms.flatMap(x=>x.selectorChoices).length,24);assert.ok(programForms.every(x=>x.routeExit==='final-safety'&&x.finalField.key==='safety.followup'));
for(const p of ['communications.json','video-communications.draft.json','lifecycle-communications.draft.json'])assert.equal(read('ops/payment-intake/'+p).sendEnabled,false);
console.log('PASS all 36 copy routes, price/field parity, 24 proposed branches, five stop routes and disabled communications');
