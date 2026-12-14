// Nonpublishing cross-surface visual contract. No checkout, submission or provider actions.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const site=path.resolve(process.argv[2]),root=path.resolve(process.argv[3],'assets/bfit/app');
const design=fs.readFileSync(path.join(site,'assets/bfit-design.css'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(site,'assets/bfit-design-manifest.json'),'utf8'));
const inv=JSON.parse(fs.readFileSync(path.join(root,'app/package-inventory.json')));
const app=new Map(inv.entries.map(e=>[e.path,fs.readFileSync(path.join(root,e.path))]));
const mime=p=>p.endsWith('.html')?'text/html':/\.m?js$/.test(p)?'text/javascript':p.endsWith('.css')?'text/css':/\.(json|webmanifest)$/.test(p)?'application/json':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':/\.jpe?g$/.test(p)?'image/jpeg':p.endsWith('.webp')?'image/webp':'application/octet-stream';
const base='https://bfit-app.trainwithbfit.workers.dev/bfit/app/',review='https://bfit-review.invalid/';
const surfaces=[...Object.entries(manifest).map(([file,[resource,surface]])=>({name:file,file,resource,surface})),{name:'services',file:'services/index.html',surface:'dark'},{name:'storefront fixture',file:'build/index.html',surface:'dark'},{name:'storefront programs',file:'build/index.html#programs',surface:'dark'},{name:'storefront coaching',file:'build/index.html#coaching',surface:'dark'},...['home','personal','today','train','learn','progress','more'].map(tab=>({name:'app '+tab,files:app,tab}))];
const rgb=hex=>'rgb('+hex.match(/.{2}/g).map(x=>parseInt(x,16)).join(', ')+')';
const roles={dark:{bg:rgb('101820'),heading:rgb('b8ddf2'),action:rgb('a7e3aa')},light:{bg:rgb('f5f7f6'),heading:rgb('234c64'),action:rgb('184a35')}};
for(const h of ['101820','b8ddf2','a7e3aa','f5f7f6','234c64','184a35'])assert(design.includes('#'+h));
const b=await chromium.launch();let report=[];
try{for(const s of surfaces){
 const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.route('**/*',async r=>{const u=r.request().url();if(r.request().method()!=='GET')return r.abort();if(s.files){if(!u.startsWith(base))return r.abort();const key=new URL(u).pathname.slice('/bfit/app/'.length),bytes=s.files.get(key);return bytes?r.fulfill({contentType:mime(key),body:bytes}):r.abort();}if(!u.startsWith(review))return r.abort();let key=decodeURIComponent(new URL(u).pathname).replace(/^\//,'');if(!key||key.endsWith('/'))key+='index.html';const f=path.resolve(site,key);if(!f.startsWith(site+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort();return r.fulfill({contentType:mime(key),body:fs.readFileSync(f)});});
 const p=await ctx.newPage();await p.goto(s.files?base+'app/index.html#'+s.tab:review+s.file,{waitUntil:'domcontentloaded'});if(s.files)await p.locator('main').waitFor();else if(s.name.startsWith('storefront'))await p.locator('.store-view:visible').first().waitFor();
 for(const width of [320,390,430,768,1280]){
 await p.setViewportSize({width,height:width===320?568:width===390?844:width===430?932:900});
 await p.evaluate(()=>scrollTo(0,0));
 const row=await p.evaluate(()=>{
  const visible=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.display!=='none'&&c.visibility!=='hidden'};
  const get=(selector)=>Array.from(document.querySelectorAll(selector)).find(visible);
  const style=e=>{if(!e)return null;const s=getComputedStyle(e),r=e.getBoundingClientRect();return {text:e.textContent.trim().slice(0,65),bg:s.backgroundColor,ink:s.color,font:s.fontFamily,radius:s.borderTopLeftRadius,height:Math.round(r.height),top:Math.round(r.top)}};
  return {overflow:document.documentElement.scrollWidth-innerWidth,theme:document.documentElement.dataset.bfitSurface||null,body:style(document.body),heading:style(get('h1,h2')),card:style(get('.home-cards section,.card,.panel,.detail')),primary:style(get('.primary,.home-feature .action,.cta')),nav:style(get('nav a,nav button,.bfit-common-hub')),small: Array.from(document.querySelectorAll('nav a,nav button,.primary,.home-cards .action')).filter(visible).map(e=>style(e)).filter(x=>x.height<43).slice(0,8)};
 });
 report.push({surface:s.name,width,...row});
 console.log('BFIT_MOBILE_OVERFLOW '+JSON.stringify({surface:s.name,width,overflow:row.overflow}));
 if(s.resource){assert.equal(row.theme,s.surface,s.name+' theme');assert.equal(row.body.bg,roles[s.surface].bg,s.name+' body background');}
 if(s.files){assert.equal(row.body.bg,roles.dark.bg,'app background');}
 if(s.tab==='home'||s.tab==='personal'){
   const label=s.tab==='home'?'Enter Personal':'Explore free programs';
   const action=p.getByRole('button',{name:label,exact:true});
   const alt=p.getByRole('link',{name:label,exact:true});
   const control=action.or(alt).first();
   const count=await control.count();let metrics=null;
   if(count)metrics=await control.evaluate(e=>{const r=e.getBoundingClientRect();return {height:r.height,top:r.top,bottom:r.bottom,inFirstView:r.top>=0&&r.bottom<=innerHeight};});
   console.log('BFIT_MOBILE_ENTRY '+JSON.stringify({tab:s.tab,width,count,metrics}));
 }
 // Existing guide-specific layout and storefront variants are recorded rather than blanket restyled.
 console.log('BFIT_ECOSYSTEM_VISUAL '+JSON.stringify({surface:s.name,width,...row}));
 }
 await ctx.close();
}}finally{await b.close();}
fs.writeFileSync('bfit-ecosystem-visual-report.json',JSON.stringify(report,null,2)+'\n');
console.log('BFIT_MOBILE_ECOSYSTEM_REVIEW_COMPLETE '+surfaces.length+' surfaces; '+report.length+' viewport states; diagnostic, no publication');
