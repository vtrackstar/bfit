import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const origin='https://vtrackstar.github.io/bfit/';
const root='http://127.0.0.1:8798/';
const sitemap=fs.readFileSync('sitemap.xml','utf8');
const urls=[...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?\s*<\/url>/g)].map(m=>({url:m[1],date:m[2]}));
assert.ok(urls.length>0,'nonempty sitemap');assert.equal(urls.length,[...sitemap.matchAll(/<loc>/g)].length,'every sitemap entry parsed');assert.equal(new Set(urls.map(x=>x.url)).size,urls.length,'unique canonical URLs');
// Exact inventory is a scoped release assertion, not a permanent cap on future resources.
if(process.env.GITHUB_HEAD_REF==='seo/post-navigation-refresh-2026-12-07'){
 assert.equal(urls.length,18,'approved release inventory');
 assert.equal(urls.filter(x=>x.date==='2026-12-07').length,15,'release lastmod inventory');
}
const fileOf=url=>{assert.ok(url.startsWith(origin));const suffix=url.slice(origin.length);return suffix.endsWith('/')||!suffix?suffix+'index.html':suffix;};
const books=new Set(['guides/foundation/example-week.html','guides/athleticism/example-week.html','guides/conditioning/example-week.html','guides/gamer-fit/walkthrough.html','guides/run-strong/example-week.html','guides/mobility/example-week.html','guides/50-plus/example-week.html','guides/understanding-macros/index.html']);
const keys=['og:type','og:title','og:description','og:url','og:image','og:image:width','og:image:height','og:image:alt','twitter:card','twitter:title','twitter:description','twitter:image','twitter:image:alt'];
const server=spawn('python3',['-m','http.server','8798','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(root)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch();
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 const raw=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
 for(const c of [ctx,raw])await c.route('**/*',r=>r.request().url().startsWith(root)||r.request().url().startsWith('data:')?r.continue():r.abort());
 const p=await ctx.newPage(),source=await raw.newPage();
 const chapterData=page=>page.evaluate(()=>{const groups=[...document.querySelectorAll('[data-book-chapter],#guide-chapters~section[id]')];const entries=groups.length?groups:[...document.querySelectorAll('section#macros,section#plate,section#sources,section#portions,section#workday,section#routine,section#references')];return entries.map(g=>({id:g.id,heading:g.querySelector('h2')?.textContent.trim(),paragraphs:[...g.querySelectorAll('p')].filter(el=>!el.closest('[data-example-safety-note],#manual-safety')).map(el=>el.textContent.replace(/\s+/g,' ').trim()).filter(t=>t.length>=40)}));});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 for(const {url,date} of urls){
  const file=fileOf(url);const u=new URL(url);assert.ok(!u.search&&!u.hash);
  if(date){assert.match(date,/^\d{4}-\d{2}-\d{2}$/);assert.equal(new Date(date).toISOString().slice(0,10),date);assert.ok(Date.parse(date)<=Date.now());}
  const response=await p.goto(root+file,{waitUntil:'load'});assert.equal(response.status(),200,file);
  const canonical=p.locator('head link[rel="canonical"]');assert.equal(await canonical.count(),1);assert.equal(await canonical.getAttribute('href'),url,file);
  const values={};for(const k of keys){const selector='head meta['+(k.startsWith('og:')?'property':'name')+'="'+k+'"]';const tag=p.locator(selector);assert.equal(await tag.count(),1,file+' '+k);values[k]=await tag.getAttribute('content');assert.ok(values[k]?.trim(),file+' '+k);}
  assert.equal(values['og:url'],url);assert.equal(values['og:type'],'website');assert.equal(values['twitter:card'],'summary_large_image');assert.equal(values['twitter:image'],values['og:image']);
  const png=fs.readFileSync(fileOf(values['og:image']));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),Number(values['og:image:width']));assert.equal(png.readUInt32BE(20),Number(values['og:image:height']));
  if(books.has(file)){
   await source.goto(root+file,{waitUntil:'load'});const a=await chapterData(source);const b=await chapterData(p);
   assert.ok(a.length>=6,file+' source chapter inventory');assert.deepEqual(b.map(g=>[g.id,g.heading]),a.map(g=>[g.id,g.heading]),file+' rendered chapter headings');
   for(const g of a){assert.ok(g.heading&&g.paragraphs.length>0,file+' substantive chapter '+g.id);const after=b.find(x=>x.id===g.id);const matched=g.paragraphs.filter(t=>after.paragraphs.includes(t)).length;assert.ok(matched>=1&&matched>=Math.ceil(g.paragraphs.length*.8),file+' source/render paragraph parity '+g.id+' '+matched+'/'+g.paragraphs.length);}
  }
  if(books.has(file)||file==='exercise-library/index.html'){
   const variant=root+file+'?bfit_from=foundation&bfit_section=week';
   await p.goto(variant,{waitUntil:'load'});assert.equal(await p.locator('head link[rel=canonical]').getAttribute('href'),url,file+' variant canonical');assert.equal(await p.locator('meta[property="og:url"]').getAttribute('content'),url);assert.equal(await p.locator('meta[name="description"]').count(),1);
  }
  console.log('PASS SEO '+file);
 }
 for(const file of ['guides/weekend-warrior/index.html','guides/build-your-glutes/index.html']){
   const s=fs.readFileSync(file,'utf8');assert.match(s,/<meta name="robots" content="noindex">/);assert.ok(!urls.some(x=>fileOf(x.url)===file));
 }
 assert.deepEqual(errors,[]);
 console.log('PASS '+urls.length+' canonical routes, sharing metadata and PNGs; '+urls.filter(x=>x.date).length+' declared update dates; source/render chapter inventories, return parameter canonical stability, legacy exclusions. Not a Googlebot/indexing test.');
}finally{if(browser)await browser.close();server.kill();}
