// Nonpublishing cross-surface visual contract. No checkout, submission or provider actions.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {beginnerHomeShell,beginnerHomeIndex} from '../technical/combined-qualification/beginner-home-review.mjs';
const site=path.resolve(process.argv[2]||'.'),root=path.resolve('combined-guest-release2-source');
const design=fs.readFileSync(path.join(site,'assets/bfit-design.css'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(site,'assets/bfit-design-manifest.json'),'utf8'));
const inv=JSON.parse(fs.readFileSync(path.join(root,'app/package-inventory.json')));
const app=new Map(inv.entries.map(e=>[e.path,fs.readFileSync(path.join(root,e.path))]));
const candidate=new Map(app);
const aside='<aside aria-label="Nutrition"><p><a href="../nutrition/full-session-preview.html">Open nutrition</a></p><p>Start saving workouts on this device before opening nutrition.</p></aside>';
const html=app.get('app/index.html').toString();assert.equal(html.split(aside).length,2);
candidate.set('app/index.html',Buffer.from(beginnerHomeIndex(html.replace(aside,'')).replace('before opening the local nutrition test.','before opening nutrition.')));
candidate.set('app/shell.mjs',Buffer.from(beginnerHomeShell(app.get('app/shell.mjs').toString())));
const mime=p=>p.endsWith('.html')?'text/html':/\.m?js$/.test(p)?'text/javascript':p.endsWith('.css')?'text/css':/\.(json|webmanifest)$/.test(p)?'application/json':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':/\.jpe?g$/.test(p)?'image/jpeg':p.endsWith('.webp')?'image/webp':'application/octet-stream';
const base='https://bfit-app.trainwithbfit.workers.dev/bfit/app/',review='https://bfit-review.invalid/';
const surfaces=[...Object.entries(manifest).map(([file,[resource,surface]])=>({name:file,file,resource,surface})),{name:'services',file:'services/index.html',surface:'dark'},{name:'storefront fixture',file:'build/index.html',surface:'dark'},{name:'storefront programs',file:'build/index.html#programs',surface:'dark'},{name:'storefront coaching',file:'build/index.html#coaching',surface:'dark'},{name:'public app',files:app},{name:'candidate app',files:candidate}];
const rgb=hex=>'rgb('+hex.match(/.{2}/g).map(x=>parseInt(x,16)).join(', ')+')';
const roles={dark:{bg:rgb('101820'),heading:rgb('b8ddf2'),action:rgb('a7e3aa')},light:{bg:rgb('f5f7f6'),heading:rgb('234c64'),action:rgb('184a35')}};
for(const h of ['101820','b8ddf2','a7e3aa','f5f7f6','234c64','184a35'])assert(design.includes('#'+h));
const b=await chromium.launch();let report=[];
try{for(const s of surfaces){
 const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.route('**/*',async r=>{const u=r.request().url();if(r.request().method()!=='GET')return r.abort();if(s.files){if(!u.startsWith(base))return r.abort();const key=new URL(u).pathname.slice('/bfit/app/'.length),bytes=s.files.get(key);return bytes?r.fulfill({contentType:mime(key),body:bytes}):r.abort();}if(!u.startsWith(review))return r.abort();let key=decodeURIComponent(new URL(u).pathname).replace(/^\//,'');if(!key||key.endsWith('/'))key+='index.html';const f=path.resolve(site,key);if(!f.startsWith(site+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort();return r.fulfill({contentType:mime(key),body:fs.readFileSync(f)});});
 const p=await ctx.newPage();await p.goto(s.files?base+'app/index.html':review+s.file,{waitUntil:'domcontentloaded'});if(s.files)await p.locator('.home-cards').waitFor();else if(s.name.startsWith('storefront'))await p.locator('.store-view:visible').first().waitFor();
 for(const width of [320,390,768]){
 await p.setViewportSize({width,height:844});
 const row=await p.evaluate(()=>{
  const visible=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.display!=='none'&&c.visibility!=='hidden'};
  const get=(selector)=>Array.from(document.querySelectorAll(selector)).find(visible);
  const style=e=>{if(!e)return null;const s=getComputedStyle(e),r=e.getBoundingClientRect();return {text:e.textContent.trim().slice(0,65),bg:s.backgroundColor,ink:s.color,font:s.fontFamily,radius:s.borderTopLeftRadius,height:Math.round(r.height),top:Math.round(r.top)}};
  return {overflow:document.documentElement.scrollWidth-innerWidth,theme:document.documentElement.dataset.bfitSurface||null,body:style(document.body),heading:style(get('h1,h2')),card:style(get('.home-cards section,.card,.panel,.detail')),primary:style(get('.primary,.home-feature .action,.cta')),nav:style(get('nav a,nav button,.bfit-common-hub')),small: Array.from(document.querySelectorAll('nav a,nav button,.primary,.home-cards .action')).filter(visible).map(e=>style(e)).filter(x=>x.height<43).slice(0,8)};
 });
 report.push({surface:s.name,width,...row});
 if(s.resource){assert.equal(row.theme,s.surface,s.name+' theme');assert.equal(row.body.bg,roles[s.surface].bg,s.name+' body background');}
 if(s.name==='candidate app'){
  assert.equal(row.body.bg,roles.dark.bg,'candidate app background');
  assert.equal(row.heading.ink,roles.dark.heading,'candidate app heading');
  assert.equal(await p.locator('.home-cards section').first().evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'12px');
  assert.equal(await p.locator('.home-cards .action').first().evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'10px');
  assert(await p.locator('.home-cards .action').first().evaluate(e=>e.getBoundingClientRect().height>=44),'candidate primary touch target');
 }
 // Existing guide-specific layout and storefront variants are recorded rather than blanket restyled.
 console.log('BFIT_ECOSYSTEM_VISUAL '+JSON.stringify({surface:s.name,width,...row}));
 }
 await ctx.close();
}}finally{await b.close();}
fs.writeFileSync('bfit-ecosystem-visual-report.json',JSON.stringify(report,null,2)+'\n');
console.log('BFIT_ECOSYSTEM_VISUAL_READBACK_PASS '+surfaces.length+' surfaces; '+report.length+' viewport states; diagnostic, no publication');
