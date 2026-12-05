import fs from 'node:fs';
import assert from 'node:assert/strict';
const base='ops/payment-intake/';
const read=n=>fs.readFileSync(base+n,'utf8');
const registry=JSON.parse(read('continuity-scenarios.json'));
const messages=JSON.parse(read('continuity-communications.draft.json'));
const lifecycle=read('LIFECYCLE-PREPARATION.md');
const standard=read('BFIT-BUSINESS-OPERATIONS-AND-CONTINUITY-STANDARD.md');
let n=0;
const eq=(actual,expected,label)=>{assert.equal(actual,expected,label);n++;};
const ok=(value,label)=>{assert.ok(value,label);n++;};
eq(registry.productionEnabled,false,'production disabled');
eq(registry.fictionalOnly,true,'fictional only');
eq(registry.mode,'scenario-contract-not-executed-provider-tests','test evidence distinction');
eq(messages.sendEnabled,false,'communication drafts disabled');
eq(registry.version,messages.version,'same draft version');
const domains=['customer','payment','capacity','technical','privacy','growth'];
const prefixes={customer:'CO',payment:'PAY',capacity:'CAP',technical:'TECH',privacy:'PRIV',growth:'GROW'};
const decisions=new Set([...lifecycle.matchAll(/\bD\d{2}\b/g),...standard.matchAll(/\bD\d{2}\b/g)].map(m=>m[0]));
eq(decisions.size,21,'consolidated decision register references');
const seen=new Set();
for(const s of registry.scenarios){
 ok(domains.includes(s.domain),'valid domain');
 ok(new RegExp('^'+prefixes[s.domain]+'[0-9]{2}$').test(s.id),'stable domain-specific ID');
 ok(!seen.has(s.id),'unique scenario ID');seen.add(s.id);
 ok(['launch','lifecycle','growth'].includes(s.priority),'valid priority');
 ok(/^(?:hold_|pause_|review_)[a-z_]+$/.test(s.disposition),'safe review/pause disposition');
 for(const field of ['situation','procedure','acceptance','evidenceRequired'])ok(typeof s[field]==='string'&&s[field].length>10,field+' present');
 ok(Array.isArray(s.decisionRefs)&&s.decisionRefs.length>0&&s.decisionRefs.every(d=>decisions.has(d)),'existing decision references');
 eq(new Set(s.decisionRefs).size,s.decisionRefs.length,'no duplicate decision references');
 ok(s.priority==='launch'?s.evidenceRequired.includes('actual Sandbox'):s.evidenceRequired.includes('no launch dependency'),'risk-based evidence scope');
}
eq(seen.size,41,'current scenario coverage');
for(const domain of domains)ok(registry.scenarios.some(s=>s.domain===domain),'covered domain '+domain);
for(const [priority,count] of Object.entries({launch:29,lifecycle:5,growth:7}))eq(registry.scenarios.filter(s=>s.priority===priority).length,count,'priority '+priority);
for(const id of ['CO02','CO03','CO04','CO05','PAY01','PAY03','PAY04','CAP01','CAP02','CAP03','TECH01','TECH02','TECH03','TECH04','TECH05','TECH06','TECH07','TECH08','TECH09','PRIV01','PRIV02','PRIV03','PRIV04','GROW01','GROW04','GROW05'])ok(seen.has(id),'critical edge case '+id);
eq(Object.keys(messages.templates).length,9,'manual draft templates');
for(const [key,t] of Object.entries(messages.templates)){
 ok(typeof t.subject==='string'&&t.subject.length>0,key+' subject');
 ok(typeof t.body==='string'&&t.body.includes('{first_name}'),key+' draft body');
 ok(t.requires.includes('owner_review')&&t.requires.includes('verified_recipient'),key+' manual review and recipient gate');
 ok(!/https?:\/\/|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9_]{20,}/.test(t.body),key+' no actual links, addresses, or secrets');
}
for(const n of ['QUICK-INSTALL.md','WORK-HANDOFF.md','LIFECYCLE-PREPARATION.md'])ok(read(n).includes('BFIT-BUSINESS-OPERATIONS-AND-CONTINUITY-STANDARD.md'),n+' handoff');
console.log(n+' continuity contract assertions passed (schema, references, coverage and disabled drafts only; NOT actual exception behavior or provider tests).');
