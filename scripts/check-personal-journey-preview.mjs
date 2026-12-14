import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {build,paths,overlayPaths,utilityHrefs,shellPath} from './build-personal-journey-preview.mjs';
const root=process.argv[2];assert(root?.includes('bfit-private-integration-'));
const out='artifacts/personal-journey-preview',overlay=out+'/overlay';
mkdirSync(out,{recursive:true});
const {source}=build(root,overlay);
const prefix='/bfit/app/',original='https://bfit-app.trainwithbfit.workers.dev';
let origin,mode='baseline';
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname.slice(prefix.length);
 if(req.method!=='GET'||!u.pathname.startsWith(prefix)||u.search||!source.has(p)){res.writeHead(404);res.end();return;}
 const b=mode==='candidate'&&overlayPaths.includes(p)?readFileSync(join(overlay,p)):source.get(p);
 const type=/\.m?js$/.test(p)?'text/javascript':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.css')?'text/css':p.endsWith('.json')?'application/json':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':'application/octet-stream';
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(/\.m?js$/.test(p)?Buffer.from(b.toString().replaceAll(original,origin)):b);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch(),rows=[];
async function inspect(path,width,variant){
 mode=variant;
 const ctx=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block',reducedMotion:'reduce'});
 try{
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('data:')?r.continue():r.abort());
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
  // Mobile navigation must be tested after explicit local device admission.
  // The five transactional guides intentionally make their content inert
  // until admission; never force a click or remove that protection.
  const mobile=width<=390;
  if(mobile){
   await page.goto(origin+prefix+'app/index.html#today');
   await page.getByRole('checkbox',{name:/starting fresh/i}).check();
   await page.getByRole('button',{name:'Start saving workouts on this device',exact:true}).click();
   await page.getByRole('heading',{name:'Choose what to work on',exact:true}).waitFor();
  }
  await page.goto(origin+prefix+path,{waitUntil:'load'});
  const a=page.getByRole('link',{name:'Back to BFit app',exact:true});
  await a.waitFor({state:'visible'});
  const info=await a.evaluate(e=>{const r=e.getBoundingClientRect();return {href:e.getAttribute('href'),height:r.height,width:r.width,text:e.textContent.trim(),overflow:document.documentElement.scrollWidth>innerWidth+2};});
  assert.deepEqual(errors,[]);
  if(variant==='candidate'){
   assert(info.height>=48,'return target too short');assert(info.width>=48,'return target too narrow');assert(!info.overflow,'page overflow');
   if(width===390){await page.screenshot({path:out+'/'+path.replaceAll('/','-')+'.png'});}
   // Activate the actual link: ensure navigation stays on the original app route,
   // without a real user, registration or network submission.
   if(mobile){
    const destination=new URL(info.href,page.url());assert.equal(destination.origin,origin);
    await a.click();await page.waitForURL(u=>u.pathname===destination.pathname&&u.hash===destination.hash);
    assert.equal(new URL(page.url()).pathname,destination.pathname);
    assert.deepEqual(errors,[]);
    info.returnNavigation='explicit-device-admission-then-real-click';
   }
  }
  return info;
 }finally{await ctx.close();}
}
async function inspectShell(width,variant){
 mode=variant;
 const ctx=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block',reducedMotion:'reduce'});
 try{
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('data:')?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.goto(origin+prefix+shellPath+'#today');
  await p.getByRole('checkbox',{name:/starting fresh/i}).check();
  await p.getByRole('button',{name:'Start saving workouts on this device',exact:true}).click();
  await p.getByRole('heading',{name:'Choose what to work on',exact:true}).waitFor();
  const stages=[];
  for(const tab of ['home','personal','today','train','learn','more']){
   await p.goto(origin+prefix+shellPath+'#'+tab);
   await p.locator('#screen h1').or(p.locator('#screen h2')).first().waitFor();
   // Wait for the real settled view instead of reporting the transient loading screen.
   await p.waitForFunction(()=>{const el=document.querySelector('#screen');return el&&el.textContent.trim()&&!/^Loading (today|training|progress)/i.test(el.textContent.trim());});
   const links=[];
   for(const href of utilityHrefs){
    const a=p.locator('a[href="'+href+'"]').filter({visible:true}).last();
    await a.waitFor({state:'visible'});
    const info=await a.evaluate(e=>{const r=e.getBoundingClientRect();return {href:e.getAttribute('href'),text:e.textContent.trim(),height:r.height,width:r.width};});
    if(variant==='candidate'){assert(info.height>=48,'utility link too short: '+href);assert(info.width>=48);}
    links.push(info);
   }
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'shell page overflow: '+tab);
   assert.deepEqual(errors,[]);
   stages.push({tab,links,heading:await p.locator('#screen h1').or(p.locator('#screen h2')).first().innerText()});
   if(width===390&&variant==='candidate')await p.screenshot({path:out+'/shell-'+tab+'.png'});
  }
  return stages;
 }finally{await ctx.close();}
}
try{for(const w of [320,390,768,1280])for(const p of paths){
 const row={path:p,width:w};
 try{row.baseline=await inspect(p,w,'baseline');row.candidate=await inspect(p,w,'candidate');assert.equal(row.baseline.href,row.candidate.href);assert.equal(row.baseline.text,row.candidate.text);row.status='pass';}
 catch(e){row.status='fail';row.error=e.message.slice(0,500);}
 rows.push(row);console.log('BFIT_PERSONAL_RETURN_CHECK '+JSON.stringify(row));
}
for(const w of [320,390,768,1280]){
 const row={path:shellPath,width:w};
 try{
  row.baseline=await inspectShell(w,'baseline');row.candidate=await inspectShell(w,'candidate');
  assert.deepEqual(row.baseline.map(v=>v.links.map(({href,text})=>({href,text}))),row.candidate.map(v=>v.links.map(({href,text})=>({href,text}))));
  row.status='pass';
 }catch(e){row.status='fail';row.error=e.message.slice(0,500);}
 rows.push(row);console.log('BFIT_PERSONAL_SHELL_CHECK '+JSON.stringify(row));
}
}finally{writeFileSync(out+'/browser-report.json',JSON.stringify(rows,null,2));await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
console.log('BFIT_PERSONAL_RETURN_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status!=='pass').map(r=>({path:r.path,width:r.width,error:r.error}))}));
if(rows.length!==40||rows.some(r=>r.status!=='pass'))process.exitCode=1;
