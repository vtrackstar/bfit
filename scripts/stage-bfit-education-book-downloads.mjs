import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// Private overlay only: never edit canonical guides or publish from this script.
// The exact verified overlay must be applied to an approved site build, with
// its source hashes rechecked if another branch changed the guide.
const root=process.cwd();
const artifacts=path.resolve('artifacts/bfit-education-book');
const overlay=path.join(artifacts,'site-preview');
const origin='https://vtrackstar.github.io';
const base=origin+'/bfit/';
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const profiles=[
 {key:'mobility',folder:'',file:'mobility-book.pdf',title:'Mobility',needle:'</p></section>\n<nav id="guide-chapters"',placement:'mobility'},
 {key:'run-strong',folder:'run-strong',file:'run-strong-book.pdf',title:'Run Strong',needle:'<button id="print-guide" type="button">Print guide</button>',placement:'run'}
];
const catalog=[];
for(const profile of profiles){
 const dir=path.join(artifacts,profile.folder);
 const manifest=JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8'));
 const expected='guides/'+profile.key+'/index.html';
 assert.equal(manifest.key,profile.key);assert.equal(manifest.source,expected);
 const source=await fs.readFile(path.join(root,expected));
 assert.equal(sha(source),manifest.sourceSha256,'Stale book source: '+profile.key);
 const pdf=await fs.readFile(path.join(dir,profile.file));
 assert.ok(pdf.subarray(0,5).equals(Buffer.from('%PDF-')));
 const hash=sha(pdf);
 const pdfPath='downloads/books/'+profile.key+'-'+hash.slice(0,16)+'.pdf';
 const title=profile.title;
 const url=base+pdfPath;
 const label='Download book (PDF)';
 const sizeKB=Math.ceil(pdf.length/1024);
 const bookLink='<a data-bfit-education-book="'+profile.key+'" class="bfit-nav-chip" download="BFit_'+profile.key.replaceAll('-','_')+'.pdf" href="'+url+'" style="min-height:44px">'+label+'</a>';
 const metadata='<p class="bfit-save-note" data-bfit-book-edition>PDF · '+sizeKB+' KB · '+manifest.edition+'. Reading only; workout records and timers are separate.</p>';
 let html=source.toString('utf8');
 assert.equal(html.split(profile.needle).length,2,'Guide anchor changed: '+profile.key);
 assert.ok(!html.includes('data-bfit-education-book'));
 if(profile.placement==='mobility') html=html.replace(profile.needle,'</p><details class="bfit-common-menu"><summary>Download reading edition</summary>'+metadata+bookLink+'</details></section>\n<nav id="guide-chapters"');
 else html=html.replace(profile.needle,profile.needle+metadata+bookLink);
 for(const [file,bytes] of [[pdfPath,pdf],[expected,html]]){
  const dest=path.join(overlay,file);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,bytes);
 }
 catalog.push({key:profile.key,title,source:expected,sourceSha256:manifest.sourceSha256,sourceEdition:manifest.edition,guideUrl:base+'guides/'+profile.key+'/',pdfPath,pdfUrl:url,pdfSha256:hash,bytes:pdf.length,format:'PDF',readingOnly:true});
}
await fs.writeFile(path.join(overlay,'downloads/books/catalog.json'),JSON.stringify({version:1,books:catalog},null,2));

// Actual generated guide overlay + original source assets at canonical URL in
// a fully intercepted browser context; no network or live deployment.
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.pdf':'application/pdf','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp'};
const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
  const context=await browser.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(route.request().method()!=='GET'||url.origin!==origin||!url.pathname.startsWith('/bfit/'))return route.abort();
   let rel=decodeURIComponent(url.pathname.slice('/bfit/'.length));if(!rel||rel.endsWith('/'))rel+='index.html';
   if(path.isAbsolute(rel)||rel.split('/').includes('..'))return route.abort();
   for(const dir of [overlay,root]){
    const file=path.resolve(dir,rel);if(!file.startsWith(dir+path.sep))continue;
    try{const data=await fs.readFile(file);return route.fulfill({status:200,contentType:mime[path.extname(file)]||'application/octet-stream',body:data});}catch{}
   }
   return route.fulfill({status:404,body:'Not found'});
  });
  for(const book of catalog){
   const page=await context.newPage();
   await page.goto(book.guideUrl);
   const link=page.locator('[data-bfit-education-book="'+book.key+'"]');
   assert.equal(await link.count(),1);
   const details=link.locator('xpath=ancestor::details[1]');
   await details.locator(':scope > summary').click();
   await link.waitFor({state:'visible'});
   const rect=await link.boundingBox();assert.ok(rect&&rect.height>=44&&rect.width>=44,'Small book download link '+book.key);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'Horizontal overflow');
   assert.equal(await link.getAttribute('href'),book.pdfUrl);
   const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
   const bytes=await fs.readFile(await download.path());
   assert.equal(sha(bytes),book.pdfSha256,'Download bytes differ');
   assert.ok(download.suggestedFilename().endsWith('.pdf'));
   if(book.key==='run-strong'){
    const old=page.locator('.top-actions a[download]').first();
    assert.equal(await old.getAttribute('download'),'BFit_Run_Strong_Guide.html');
    const [htmlDownload]=await Promise.all([page.waitForEvent('download'),old.click()]);
    assert.ok(htmlDownload.suggestedFilename().endsWith('.html'));
    assert.ok((await fs.readFile(await htmlDownload.path(),'utf8')).includes('RUN STRONG'));
   }
   await page.screenshot({path:path.join(artifacts,'download-'+book.key+'-'+viewport.width+'.png'),fullPage:false});
   console.log('BFIT_EDUCATION_BOOK_DOWNLOAD_PASS',book.key,viewport.width,book.bytes,book.pdfSha256);
   await page.close();
  }
  await context.close();
 }
}finally{await browser.close();}
