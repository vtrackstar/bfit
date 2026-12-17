import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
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

// Real loopback HTTP transfer: browser navigation interception does not
// intercept Chromium's separate download transport reliably. Rebind only
// the canonical book URL in the generated HTML served for this private test;
// keep the saved overlay bytes and its published URL unchanged.
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.pdf':'application/pdf','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp'};
const server=http.createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method!=='GET'||!url.pathname.startsWith('/bfit/')){res.writeHead(404);return res.end();}
  let rel=decodeURIComponent(url.pathname.slice('/bfit/'.length));if(!rel||rel.endsWith('/'))rel+='index.html';
  if(path.isAbsolute(rel)||rel.split('/').includes('..')){res.writeHead(400);return res.end();}
  for(const dir of [overlay,root]){
   const file=path.resolve(dir,rel);if(!file.startsWith(dir+path.sep))continue;
   let bytes;try{bytes=await fs.readFile(file);}catch{continue;}
   if(dir===overlay&&path.extname(file)==='.html'){
    let text=bytes.toString('utf8');
    for(const book of catalog)text=text.replace('href="'+book.pdfUrl+'"','href="/bfit/'+book.pdfPath+'"');
    bytes=Buffer.from(text);
   }
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-store'});
   return res.end(bytes);
  }
  res.writeHead(404);res.end();
 }catch(error){res.writeHead(500);res.end();}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const local='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
  const context=await browser.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'});
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   return url.origin===local&&route.request().method()==='GET'?route.continue():route.abort();
  });
  for(const book of catalog){
   const page=await context.newPage();
   await page.goto(local+new URL(book.guideUrl).pathname);
   const link=page.locator('[data-bfit-education-book="'+book.key+'"]');
   assert.equal(await link.count(),1);
   const details=link.locator('xpath=ancestor::details[1]');
   await details.locator(':scope > summary').click();
   await link.waitFor({state:'visible'});
   const rect=await link.boundingBox();assert.ok(rect&&rect.height>=44&&rect.width>=44,'Small book download link '+book.key);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'Horizontal overflow');
   assert.equal(await link.getAttribute('href'),'/bfit/'+book.pdfPath);
   assert.ok((await fs.readFile(path.join(overlay,book.source),'utf8')).includes('href="'+book.pdfUrl+'"'),'Canonical staged URL lost');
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
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
