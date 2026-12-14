// Audit the exact captured guest application, bound only to a temporary local origin.
// No release writes, no real records, no service worker install, no account access.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const root=process.argv[2];assert(root?.includes('bfit-private-integration-'));
const manifest=JSON.parse(readFileSync(join(root,'app/package-inventory.json')));
const files=new Map(manifest.entries.map(e=>[e.path,readFileSync(join(root,e.path))]));assert.equal(files.size,176);
const original='https://bfit-app.trainwithbfit.workers.dev',prefix='/bfit/app/';
let origin;
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname.slice(prefix.length);
 const b=req.method==='GET'&&u.pathname.startsWith(prefix)&&!u.search?files.get(p):null;
 if(!b){res.writeHead(404);res.end();return;}
 const isJS=/\.m?js$/.test(p);
 const type=isJS?'text/javascript':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.css')?'text/css':p.endsWith('.json')?'application/json':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':'application/octet-stream';
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});
 res.end(isJS?Buffer.from(b.toString().replaceAll(original,origin)):b);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
const base=origin+prefix,output='artifacts/released-app-journey';mkdirSync(output,{recursive:true});
const browser=await chromium.launch(),rows=[];
async function capture(p,width,stage,errors){
 const row=await p.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width&&r.height&&s.display!=='none'&&s.visibility!=='hidden'&&!e.closest('[hidden],[inert],[aria-hidden=true]');};
  const controls=[...document.querySelectorAll('a[href],button,summary,input:not([type=hidden]),select,[role=button]')].filter(vis);
  const label=e=>(e.getAttribute('aria-label')||e.innerText||e.value||e.getAttribute('title')||'').trim().replace(/\s+/g,' ').slice(0,100);
  const first=controls.filter(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.left<innerWidth&&r.right>0;});
  const small=controls.filter(e=>{const h=e.getBoundingClientRect().height;if(e.matches('input[type=checkbox],input[type=radio]')&&e.labels?.length)return Math.max(h,...[...e.labels].filter(vis).map(l=>l.getBoundingClientRect().height))<43.5;return h<43.5;});
  const tiny=[...document.querySelectorAll('p,li,dt,dd,td,th,label,summary,button,a,h1,h2,h3')].filter(e=>vis(e)&&e.innerText?.trim()&&!e.querySelector('p,li,dt,dd,td,th,label,summary,button,a,h1,h2,h3')&&parseFloat(getComputedStyle(e).fontSize)<14);
  return {title:document.title,headings:[...document.querySelectorAll('h1,h2,h3')].filter(vis).slice(0,7).map(label),firstControls:first.length,actions:first.map(label).filter(Boolean).slice(0,18),primary:first.filter(e=>/\b(primary|solid|cta)\b/.test(e.className?.baseVal??e.className??'')).map(label),small:small.length,smallExamples:small.slice(0,5).map(e=>({text:label(e),height:Math.round(e.getBoundingClientRect().height)})),tiny:tiny.length,overflow:document.documentElement.scrollWidth>innerWidth+2,main:!!document.querySelector('main,[role=main]'),skip:[...document.querySelectorAll('a')].some(a=>/^skip (to|the)/i.test(label(a)))};
 });
 let axe=null;
 if(width===390){try{axe=(await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations.map(v=>({id:v.id,count:v.nodes.length,impact:v.impact}));}catch(e){axe={error:e.message.slice(0,180)};}
 await p.screenshot({path:output+'/'+stage.replace(/[^a-z0-9]+/gi,'-')+'.png'});}
 const record={stage,width,...row,axe,errors:[...errors]};rows.push(record);console.log('BFIT_APP_AUDIT_VIEW '+JSON.stringify(record));
}
const paths=['milestones/first-push-up/index.html','milestones/first-pull-up/index.html','milestones/first-pistol-squat/index.html','milestones/first-5k/index.html','guides/build-your-glutes/index.html','guides/build-your-mobility/index.html','guides/build-your-conditioning/index.html','guides/weekend-warrior/index.html','guides/50-plus/plan/index.html','nutrition/full-session-preview.html'];
try{
 for(const width of [320,390,768,1280]){
  const context=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block'});
  try{
   await context.route('**/*',r=>new URL(r.request().url()).origin===origin||r.request().url().startsWith('data:')?r.continue():r.abort());
   const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message.slice(0,150)));p.setDefaultTimeout(8000);
   await p.goto(base+'app/index.html#today');await capture(p,width,'fresh authority',errors);
   await p.getByRole('checkbox',{name:/starting fresh/i}).check();await p.getByRole('button',{name:'Start saving workouts on this device',exact:true}).click();await p.getByRole('heading',{name:'Choose what to work on',exact:true}).waitFor();
   for(const tab of ['home','personal','today','train','progress','learn','more']){
    try{errors.length=0;await p.goto(base+'app/index.html#'+tab);await p.waitForTimeout(250);await capture(p,width,'initialized '+tab,errors);}catch(e){rows.push({stage:tab,width,error:e.message});console.log('BFIT_APP_AUDIT_ERROR '+JSON.stringify({stage:tab,width,error:e.message.slice(0,200)}));}
   }
   for(const path of paths){
    try{errors.length=0;await p.goto(base+path);await p.waitForTimeout(150);await capture(p,width,path,errors);}catch(e){rows.push({stage:path,width,error:e.message});console.log('BFIT_APP_AUDIT_ERROR '+JSON.stringify({stage:path,width,error:e.message.slice(0,200)}));}
   }
   errors.length=0;await p.goto(base+'app/index.html#today');await capture(p,width,'return after native visit',errors);
  }catch(e){rows.push({width,error:e.message});console.log('BFIT_APP_AUDIT_ERROR '+JSON.stringify({width,error:e.message.slice(0,250)}));}
  finally{await context.close();}
 }
}finally{
 writeFileSync(output+'/report.json',JSON.stringify(rows,null,2));await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));
 console.log('BFIT_APP_AUDIT_DONE '+JSON.stringify({views:rows.length,errors:rows.filter(r=>r.error||r.errors?.length).length,overflow:rows.filter(r=>r.overflow).map(r=>r.stage+'@'+r.width),scope:'exact captured guest bytes with loopback JS origin binding only; no installation or real user testing'}));
}
