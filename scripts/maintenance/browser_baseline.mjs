// Advisory local measurement only. No external network requests, training actions, or customer records.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const root=await realpath(process.cwd());
const tracked=new Set(execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const pages=[
 ['hub','index.html'],['foundation-reading','guides/foundation/example-week.html'],['gamer-reading','guides/gamer-fit/walkthrough.html'],
 ['athleticism-legacy','guides/athleticism/index.html'],['gamer-legacy','guides/gamer-fit/index.html'],
 ['library','exercise-library/index.html'],['push-up','milestones/first-push-up/index.html'],['first-5k','milestones/first-5k/index.html'],
 ['coaching','coaching/index.html'],['storefront-preview','build/index.html']
];
const profiles=[
 {id:'desktop-local',viewport:{width:1366,height:900},latency:0,download:-1,upload:-1},
 {id:'phone-throttled-local',viewport:{width:390,height:844},latency:150,download:200000,upload:100000}
];
const reps=3;
const cache=new Map();
const server=createServer(async(req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
  const url=new URL(req.url,'http://127.0.0.1');
  if(!url.pathname.startsWith('/bfit/')){res.writeHead(404).end();return}
  let rel=decodeURIComponent(url.pathname.slice(6));
  if(rel===''||rel.endsWith('/'))rel+='index.html';
  if(rel.includes('\\')||!tracked.has(rel)||!mime[path.extname(rel)]){res.writeHead(404).end();return}
  if(!cache.has(rel)){
   const actual=await realpath(path.join(root,rel));
   if(!actual.startsWith(root+path.sep)||!(await stat(actual)).isFile())throw Error('unsafe path');
   const data=await readFile(actual);
   cache.set(rel,{data,gzip:gzipSync(data,{level:9})});
  }
  const data=cache.get(rel);
  const useGzip=/(?:^|,|\s)gzip(?:,|;|\s|$)/.test(req.headers['accept-encoding']||'');
  const body=useGzip?data.gzip:data.data;
  res.writeHead(200,{'Content-Type':mime[path.extname(rel)],'Content-Length':body.length,'Cache-Control':'no-store','Vary':'Accept-Encoding',...(useGzip?{'Content-Encoding':'gzip'}:{})});
  res.end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(404).end();}
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
const origin='http://127.0.0.1:'+server.address().port;
const median=values=>{const a=[...values].sort((x,y)=>x-y);return a[Math.floor(a.length/2)]};
let browser;let incomplete=0;
try{
 browser=await chromium.launch({headless:true});
 console.log('BFIT_BROWSER_ENV '+JSON.stringify({commit,browser:browser.version(),node:process.version,profiles,reps,compression:'local gzip level 9',externalRequests:'blocked',cache:'disabled',serviceWorkers:'blocked',cpuThrottling:'none'}));
 for(const profile of profiles)for(const [id,file] of pages){
  assert.ok(tracked.has(file),'Missing registered measurement page '+file);
  const samples=[];const failures=[];
  for(let i=0;i<reps;i++){
   const context=await browser.newContext({viewport:profile.viewport,serviceWorkers:'block',reducedMotion:'reduce'});
   let blocked=0,errors=0,localFailures=0;
   try{
    await context.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url());
      if(u.origin===origin&&['GET','HEAD'].includes(r.method()))return route.continue();
      if(['data:','blob:'].includes(u.protocol))return route.continue();
      blocked++;return route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',()=>errors++);
    page.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.status()>=400)localFailures++});
    const cdp=await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
    if(profile.download>0)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:profile.latency,downloadThroughput:profile.download,uploadThroughput:profile.upload});
    const r=await page.goto(origin+'/bfit/'+file,{waitUntil:'load',timeout:45000});
    assert.equal(r?.status(),200,id+' document status');
    // Paint timing may be delivered after load. Do not substitute load time for missing FCP.
    await page.waitForFunction(()=>window.performance.getEntriesByName('first-contentful-paint').length>0,{},{timeout:1500}).catch(()=>{});
    const metrics=await page.evaluate(base=>{
      const n=window.performance.getEntriesByType('navigation')[0];
      const resources=window.performance.getEntriesByType('resource').filter(x=>x.name.startsWith(base+'/'));
      const timings=[n,...resources];const sum=k=>timings.reduce((a,x)=>a+(x[k]||0),0);
      const fcp=window.performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      return {loadMs:Math.round(n.loadEventEnd),domReadyMs:Math.round(n.domContentLoadedEventEnd),fcpMs:Number.isFinite(fcp)?Math.round(fcp):null,localEntries:timings.length,transferBytes:sum('transferSize'),encodedBytes:sum('encodedBodySize'),decodedBytes:sum('decodedBodySize'),domElements:document.querySelectorAll('*').length,overflowPx:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
    },origin);
    samples.push({...metrics,blockedExternalRequests:blocked,pageErrors:errors,localHttpFailures:localFailures});
   }catch(e){failures.push({sample:i+1,error:String(e.message).split('\n')[0].slice(0,240)});}finally{await context.close()}
  }
  const metrics={};for(const key of Object.keys(samples[0]||{})){
    const v=samples.map(s=>s[key]).filter(Number.isFinite);
    metrics[key]=v.length===reps?{median:median(v),min:Math.min(...v),max:Math.max(...v)}:null;
  }
  if(samples.length!==reps)incomplete++;
  console.log('BFIT_BROWSER_SAMPLE '+JSON.stringify({id,file,profile:profile.id,metrics,samples,failures,complete:samples.length===reps}));
 }
 console.log('BFIT_BROWSER_LIMITS local synthetic cold loads only; external feeds and media blocked; not LCP, INP, field data, physical-device, provider or offline verification; no performance threshold or release approval.');
 if(incomplete)throw Error(incomplete+' benchmark profiles incomplete; see individual results');
}finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
