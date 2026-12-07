// Diagnostic contract, not an approval to publish or expose paid resources.
import assert from 'node:assert/strict';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,relative} from 'node:path';
const safeId=/^[a-z][a-z0-9-]{0,63}$/;
const safePath=/^(?:guides|exercise-library|shared)\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:html|css|js|mjs|json|xlsx|svg|png|webp)$/;
const forbidden=/(?:^|\/)(?:paid|private|internal|admin|checkout|intake|services|coaching|members|programs|policies|build-your[^/]*)(?:\/|$)|(?:^|\/)\.[^/]+/i;
const bookShared=["shared/free-guide-book.css","shared/safety-ledger.js","shared/manual-safety.js","shared/free-guide-education.js","shared/free-guide-book.js"];
const bookRoutes={"mobility":{"entry":"guides/mobility/example-week.html","source":"mobility-education"},"run-strong":{"entry":"guides/run-strong/example-week.html","source":"run-strong"},"conditioning":{"entry":"guides/conditioning/example-week.html","source":"conditioning-education"},"foundation":{"entry":"guides/foundation/example-week.html","source":"foundation"},"athleticism":{"entry":"guides/athleticism/example-week.html","source":"athleticism"},"gamer-fit":{"entry":"guides/gamer-fit/walkthrough.html","source":"gamer-fit"},"keep-moving":{"entry":"guides/50-plus/example-week.html","source":"keep-moving"}};
export function validateRegistry(reg){
 assert.equal(reg.schemaVersion,1);assert.equal(reg.scope,'diagnostic-reading-only');
 for(const key of ['shellBytes','uniqueContentBytes','maxFileBytes'])assert(Number.isSafeInteger(reg.budgets[key])&&reg.budgets[key]>0);
 assert(reg.budgets.shellBytes<=500000&&reg.budgets.uniqueContentBytes<=15000000&&reg.budgets.maxFileBytes<=15000000,'Budget increases require a reviewed contract change');
 assert(Array.isArray(reg.resources)&&reg.resources.length>0);
 const ids=new Set(),entries=new Set();
 for(const r of reg.resources){
  assert(safeId.test(r.id)&&!ids.has(r.id),'Invalid or duplicate resource ID');ids.add(r.id);
  assert(typeof r.name==='string'&&r.name.trim()===r.name&&r.name.length>0&&r.name.length<=100,'Invalid resource label');
  assert.equal(r.mode,'reading');assert.equal(r.admission,'diagnostic-only');if(r.readingLayout!==undefined){assert.equal(r.readingLayout,'chapter-book');const route=bookRoutes[r.id];assert(route,'Unreviewed chapter-book identity');assert.equal(r.safetySource,route.source);assert.equal(r.bookEntry||r.entry,route.entry);if(r.bookEntry){assert(r.entry.endsWith('/index.html')&&r.files.includes(r.bookEntry)&&r.bookEntry!==r.entry);assert(!entries.has(r.bookEntry));entries.add(r.bookEntry);}}else{assert(r.entry.endsWith('/index.html'));assert.equal(r.safetySource,undefined);assert.equal(r.bookEntry,undefined);}
  assert(Array.isArray(r.files)&&r.files.length>0&&new Set(r.files).size===r.files.length,'Invalid dependency list');
  assert(/\/(?:index|example-week|walkthrough)\.html$/.test(r.entry)&&r.files.includes(r.entry)&&!entries.has(r.entry),'Invalid or duplicate entry');entries.add(r.entry);
  for(const p of r.files)assert(typeof p==='string'&&safePath.test(p)&&!forbidden.test(p)&&!p.includes('..'),'Unapproved path: '+p);
  if(r.readingLayout==='chapter-book'){const extras=r.bookAdditionalFiles||[];assert(Array.isArray(extras)&&extras.length<=1&&extras.every(p=>p==='exercise-library/glossary.js'),'Unreviewed book dependency');for(const p of [...bookShared,...extras])assert(r.files.includes(p),'Missing book dependency: '+p);}else assert(r.bookAdditionalFiles===undefined);
  for(const q of r.queryKeys||[])assert(q==='term'&&r.entry==='exercise-library/index.html','Unapproved query key');
 }
 return reg;
}
export function compile(reg,root){validateRegistry(reg);const packs=Object.fromEntries(reg.resources.map(r=>[r.id,r.files])),queryPages=Object.fromEntries(reg.resources.filter(r=>r.queryKeys?.length).map(r=>[r.entry,r.queryKeys]));
 const unique=[...new Set(Object.values(packs).flat())].sort();
 let total=0;for(const p of unique){const full=resolve(root,p);assert.equal(relative(root,full).replaceAll('\\','/'),p);assert(lstatSync(full).isFile()&&realpathSync(full)===full,'Non-regular file or symlink: '+p);const n=readFileSync(full).length;assert(n>0&&n<=reg.budgets.maxFileBytes,'File budget: '+p);total+=n;}assert(total<=reg.budgets.uniqueContentBytes,'Content budget exceeded');for(const r of reg.resources.filter(x=>x.readingLayout==='chapter-book'))inspectBookDependencies(r,readFileSync(resolve(root,r.bookEntry||r.entry),'utf8'));
 return {packs,queryPages,unique,sourceBytes:total,resources:reg.resources.map(({id,name,entry,mode,readingLayout,safetySource,bookEntry})=>({id,name,entry:entry.replace(/index\.html$/,''),mode,...(readingLayout?{readingLayout,safetySource,bookEntry:bookEntry||entry,bookLink:bookEntry?'Read '+name+' example week':'Open '+name}:{} )}))};}
export function measure(files,packs,shell,budgets){const uniqueBytes=Object.values(files).reduce((n,x)=>n+x.bytes,0),shellBytes=[...shell.values()].reduce((n,b)=>n+b.length,0);assert(uniqueBytes<=budgets.uniqueContentBytes,'Derived content budget exceeded');assert(shellBytes<=budgets.shellBytes,'Shell budget exceeded');assert(Object.values(files).every(f=>f.bytes<=budgets.maxFileBytes),'Derived file budget exceeded');const perPack=Object.fromEntries(Object.entries(packs).map(([id,paths])=>[id,paths.reduce((n,p)=>n+files[p].bytes,0)]));return {uniqueBytes,shellBytes,perPack,sharedBytesAvoided:Object.values(perPack).reduce((a,b)=>a+b,0)-uniqueBytes,budgets};}

// Narrow static audit for current chapter-book source format. It does not
// establish dynamic JS/CSS or full HTML parser coverage; unknown patterns need review.
export function inspectBookDependencies(resource,html){
 const entry=resource.bookEntry||resource.entry,source='https://bfit-audit.invalid/'+entry,actual=new Set();
 const cleaned=html.replace(/<!--[\s\S]*?-->/g,'');
 assert(!/<base\b/i.test(cleaned),'Unexpected base URL in chapter book');
 assert(!/<(?:iframe|object|embed)\b/i.test(cleaned),'Unreviewed embedded resource');
 const attr=(tag,key)=>{const m=tag.match(new RegExp('\\b'+key+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i'));return m?(m[1]??m[2]??m[3]):undefined;};
 for(const match of cleaned.matchAll(/<(script|link|img|source|video|audio)\b[^>]*>/gi)){
  const tag=match[0],type=match[1].toLowerCase();
  if(type==='link'&&!['stylesheet','preload','modulepreload','icon'].includes((attr(tag,'rel')||'').toLowerCase()))continue;
  assert(attr(tag,'srcset')===undefined,'Unreviewed srcset in chapter book');
  const value=attr(tag,type==='link'?'href':'src');
  if(value===undefined){assert(type==='script','Missing explicit resource URL');continue;}
  assert(!value.includes('%')&&!value.includes('\\'),'Unreviewed resource encoding');
  const url=new URL(value,source);assert.equal(url.origin,'https://bfit-audit.invalid','External subresource needs review: '+value);assert(!url.search&&!url.hash,'Unexpected subresource query or fragment');
  const path=url.pathname.slice(1);assert(resource.files.includes(path),'Undeclared chapter-book dependency: '+path);actual.add(path);
  if(path==='shared/free-guide-education.js')assert.equal(attr(tag,'data-safety-source'),resource.safetySource,'Safety source mismatch');
 }
 for(const file of (resource.bookEntry?[...bookShared,...(resource.bookAdditionalFiles||[])]:resource.files.filter(p=>p!==entry)))assert(actual.has(file),'Declared book dependency absent from markup: '+file);
 assert(cleaned.includes('data-book-chapter'),'Missing chapter structure');
 return [...actual].sort();
}
