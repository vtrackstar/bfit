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

const live=read('ops/payment-intake/live-customer-copy.disabled.json');
assert.equal(live.publicationEnabled,false);assert.equal(live.sendEnabled,false);assert.equal(live.liveCopyControls.activationAllowed,false);
const publicText=[];function collect(value){if(typeof value==='string')publicText.push(value);else if(Array.isArray(value))value.forEach(collect);else if(value&&typeof value==='object')Object.values(value).forEach(collect);}
collect(live.forms);collect(live.commonProgram);collect(live.routes.filter(r=>!r.existingForm));
assert.ok(publicText.length>0);
for(const s of publicText)assert.ok(!/\b(?:sample|fictional|sandbox|test email|test order|test request|test payment)\b/i.test(s),'Live questionnaire contains sample/test wording');
const terms=readFileSync('docs/BFIT-PAID-PROGRAM-TERMS-PRIVACY-DRAFT.md','utf8').split('## Customer-facing service terms (proposed)')[1].split('## Implementation notes')[0];
assert.ok(!/Confirm actual provider settings|\b(?:Sandbox|fictional|fulfillment|end-of-block)\b/i.test(terms),'Internal terminology in proposed customer terms');
for(const required of ['three business days','seven calendar days','full refund','90 days','United States','18 and older'])assert.ok(terms.includes(required),'Missing agreed policy wording: '+required);
const video=readFileSync('ops/payment-intake/VIDEO-REVIEW-TERMS-DRAFT.md','utf8').split('## Customer-facing draft')[1].split('## Decisions required')[0];
for(const required of ['one movement','up to two angles','up to three angles','60 seconds','one follow-up question','three business days'])assert.ok(video.includes(required),'Missing proposed review scope wording: '+required);
console.log('PASS proposed customer copy separation and service policy language regression checks (not a human readability score or live approval)');
