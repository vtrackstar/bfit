// Website-only first-impression regression: compare exact candidate to a caller-supplied base.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const base=process.argv[2];
assert.ok(base && /^[0-9a-f]{40}$/.test(base),'Supply the reviewed base commit SHA');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'});
const pages=['index.html','start/index.html','services/index.html'];
const allow=[...pages,'docs/audit/WEBSITE-MOBILE-READABILITY-2026-12-11.md','scripts/website-readability-boundary.mjs','scripts/editorial-smoke.mjs','scripts/video-review-preview-browser.mjs','scripts/sync-program-catalog.mjs','policies/terms/index.html','policies/privacy/index.html','.github/workflows/website-readability-boundary.yml'].sort();
assert.deepEqual(git('diff','--name-only',base,'HEAD').trim().split('\n').sort(),allow,'Unexpected changed path; stop and review app isolation');
const routes=[
  [
    "I’m new to strength training",
    "foundation/example-week.html",
    "learn"
  ],
  [
    "I want to understand how my body moves",
    "mobility/example-week.html",
    "learn"
  ],
  [
    "I want to understand running",
    "run-strong/example-week.html",
    "learn"
  ],
  [
    "I want to understand why I get tired",
    "conditioning/example-week.html",
    "learn"
  ],
  [
    "I spend a lot of time gaming",
    "gamer-fit/walkthrough.html",
    "book-chapter-1"
  ],
  [
    "I want to start lifting weights",
    "foundation/example-week.html",
    "book-chapter-3"
  ],
  [
    "I have a busy workweek",
    "foundation/example-week.html",
    "week"
  ],
  [
    "I’m 50 or older and want to stay active",
    "50-plus/example-week.html",
    "week"
  ],
  [
    "I want to become more athletic",
    "athleticism/example-week.html",
    "athletic-quality-map"
  ]
];
function normalizeStart(x){
 for(const [heading,file,fragment] of routes){
  const prefix='<article><h3>'+heading+'</h3>',i=x.indexOf(prefix),end=x.indexOf('</article>',i);
  assert.ok(i>=0&&end>i,'Missing start article '+heading);
  const a=x.slice(i,end),href='href="../guides/'+file+'#'+fragment+'"';
  assert.equal(a.split(href).length,2,'Expected exactly one reviewed shortcut: '+heading);
  const guide=fs.readFileSync('guides/'+file,'utf8');
  assert.ok(guide.includes('id="'+fragment+'"'),'Missing destination '+file+'#'+fragment);
  x=x.slice(0,i)+a.replace(href,'href="../guides/'+file+'"')+x.slice(end);
 }
 return x;
}
const tags=x=>[...x.matchAll(/<[^>]+>/g)].map(m=>m[0]).filter(t=>!/^<\/?strong>$/.test(t));
const blocks=x=>[...x.matchAll(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(m=>m[0]);
const app=x=>[...x.matchAll(/<a\b[^>]*data-app-guide[^>]*>[\s\S]*?<\/a>|<article\b[^>]*data-bfit-app-path[^>]*>[\s\S]*?<\/article>/g)].map(m=>m[0]);
const words=x=>x.replace(/<!--[\s\S]*?-->|<(script|style|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').trim().split(/\s+/).length;
let before=0,after=0;
for(const p of pages){
 const old=git('show',base+':'+p),now=fs.readFileSync(p,'utf8');
 assert.deepEqual(tags(p==='start/index.html'?normalizeStart(now):now),tags(old),p+' structure, links and IDs');
 assert.deepEqual(blocks(now),blocks(old),p+' scripts/styles');
 assert.deepEqual(app(now),app(old),p+' generated app entry');
 const a=words(old),b=words(now);
 assert.ok(b<a,p+' not shorter');before+=a;after+=b;
 console.log(p+': '+a+' -> '+b+' static words');
}
assert.ok(after<=before*.8,'Initial batch should reduce static words by at least 20%');

const generator='scripts/sync-program-catalog.mjs';
const previous=git('show',base+':'+generator),current=fs.readFileSync(generator,'utf8');
// Only the public Hub/Services copy may differ. The storefront preview and paid details renderer are unchanged.
const mask=x=>x.replace(/(<p(?: class="(?:program-preview|notice)")?>)([^<]*)(<\/p>)/g,(_,open,body,close)=>open+'[COPY]'+close);
assert.equal(mask(current),mask(previous),'Unexpected generator changes');
for(const p of ['index.html','services/index.html',generator]){
 const copy=fs.readFileSync(p,'utf8');
 assert.ok(!/(?:program or video review, pay|program or video review and pay) through Stripe/i.test(copy),p+' incorrectly offers pay-first reviews');
 assert.ok(/For video reviews, arrange your schedule first|Arrange video reviews before paying/.test(copy),p+' missing schedule-first notice');
}
for(const [p,phrases] of [
 ['policies/terms/index.html',['Prices are in US dollars and include applicable tax.','The service is scheduled to be completed within 30 days of payment; the training block is yours to follow afterward.']],
 ['policies/privacy/index.html',['I aim to delete raw review footage within 30 days after fulfillment, except when needed for refunds, disputes or legal obligations.']]
]){
 const current=fs.readFileSync(p,'utf8'),old=git('show',base+':'+p);
 assert.deepEqual(tags(current),tags(old),p+' policy markup unchanged');
 assert.deepEqual(blocks(current),blocks(old),p+' policy scripts/styles unchanged');
 for(const phrase of phrases)assert.ok(current.includes(phrase),p+' missing agreed storefront policy: '+phrase);
}
const preview='docs/paid-catalog-preview/index.html';
assert.equal(fs.readFileSync(preview,'utf8'),git('show',base+':'+preview),'Paid preview changed');
execFileSync(process.execPath,[generator,'--check'],{stdio:'inherit'});

console.log('PASS exact website-only scope; app fingerprint inputs unchanged; static structure, nine reviewed shortcuts and app entry preserved');
