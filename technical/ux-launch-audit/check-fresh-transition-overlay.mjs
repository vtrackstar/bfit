// Exact normal candidate plus controlled delay BEFORE the original admission call.
// The delay is only injected in a separate browser test; the underlying IDB writer is unchanged.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {chromium,firefox,webkit} from 'playwright';
const [parent,candidate]=process.argv.slice(2),origin='https://bfit-app.trainwithbfit.workers.dev',base='/bfit/app/',sha=b=>createHash('sha256').update(b).digest('hex');
function inventory(dir){const raw=readFileSync(join(dir,'app/package-inventory.json')),m=JSON.parse(raw);assert.equal(m.releaseAdmission,false);return new Map([...m.entries.map(e=>{const b=readFileSync(join(dir,e.path));assert.equal(sha(b),e.sha256);return [e.path,b];}),['app/package-inventory.json',raw]]);}
const mime=p=>p.endsWith('.html')?'text/html':(p.endsWith('.mjs')||p.endsWith('.js'))?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webmanifest')?'application/manifest+json':p.endsWith('.json')?'application/json':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':'application/octet-stream';
assert.equal(mime('app/shell.mjs'),'text/javascript');assert.equal(mime('workout.js'),'text/javascript');
const checkbox="I don't have earlier BFit workouts I need to move or recover. I'm starting fresh.";
const read=page=>page.evaluate(async()=>{const a=await import('/bfit/app/runtime/common-transaction.fixture.mjs');const r=await a.inspectAdmissionFixture(indexedDB);return {kind:r.admission?.kind,revision:r.snapshot?.revision,quarantined:r.snapshot?.quarantined,rows:r.snapshot?.rows?.length};});
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 let baseline=null;
 const browser=await engine.launch();
 try{
  for(const [label,dir,delayed] of [['parent-race',parent,true],['candidate-race',candidate,true],['candidate-normal',candidate,false]]){
   const files=inventory(dir),c=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/New_York',serviceWorkers:'block'});
   try{
    await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base)||!['GET','HEAD'].includes(r.request().method()))return r.abort();const path=u.pathname.slice(base.length);let b=files.get(path);
     if(b&&delayed&&path==='app/shell.mjs'){const s=b.toString(),a='await admitFreshFixture(indexedDB,';assert.equal(s.split(a).length,2);b=Buffer.from(s.replace(a,"await new Promise(resolve=>{window.__bfitReviewRelease=resolve;});"+a));}
     return r.fulfill({status:b?200:404,contentType:b?mime(path):'text/plain',body:b??'Not found'});});
    const p=await c.newPage(),errors=[];let stage='startup';p.on('console',m=>{if(m.type()==='error')console.log('REVIEW_CONSOLE_ERROR '+m.text());});p.on('response',r=>{if(r.status()>=400)console.log('REVIEW_HTTP '+r.status()+' '+new URL(r.url()).pathname);});p.on('pageerror',e=>{const detail={engine:name,label,stage,name:e.name,message:e.message,stack:String(e.stack??'').slice(0,4000)};errors.push(detail);console.log('REVIEW_PAGE_ERROR_DETAIL '+JSON.stringify(detail));});p.on('requestfailed',r=>console.log('REVIEW_REQUEST_FAILED '+new URL(r.url()).pathname+' '+r.failure()?.errorText));
    await p.goto(origin+base+'app/index.html#today');
    const choice=p.getByRole('checkbox',{name:checkbox,exact:true}),start=p.getByRole('button',{name:'Start saving workouts on this device',exact:true});
    try{await choice.waitFor({timeout:15000});}catch(e){console.log('REVIEW_STARTUP '+(await p.locator('body').innerText()).slice(0,4000));throw e;}stage='fresh-declaration';assert(await start.isDisabled());await choice.check();assert(await start.isEnabled());await start.click();
    stage='admission-navigation';if(delayed){await p.waitForFunction(()=>typeof window.__bfitReviewRelease==='function');await p.locator('nav').getByText('Train',{exact:true}).click();await p.getByRole('checkbox',{name:checkbox,exact:true}).waitFor();await p.evaluate(()=>window.__bfitReviewRelease());}
    stage='readback';const deadline=Date.now()+15000;let admitted=false;while(Date.now()<deadline){try{if((await read(p)).kind==='fresh-explicit'){admitted=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}assert(admitted,'local admission not observed');
    const state=await read(p);assert.equal(state.kind,'fresh-explicit');assert.equal(state.revision,0);assert(Number.isInteger(state.rows)&&state.rows>=2,'expected initial native seeds');assert(!state.quarantined);if(label==='parent-race')baseline=state;else assert.deepEqual(state,baseline);
    stage='route-visibility';const link=p.getByRole('link',{name:'Open Your First Push-Up',exact:true});
    if(label==='parent-race'){await p.waitForTimeout(500);assert(await p.getByRole('checkbox',{name:checkbox,exact:true}).isVisible(),'parent race not reproduced');assert.equal(await link.count(),0);await p.reload();await link.waitFor();}
    else {if(!delayed){await p.getByRole('checkbox',{name:checkbox,exact:true}).waitFor({state:'detached',timeout:15000});await p.locator('nav').getByText('Train',{exact:true}).click();}await link.waitFor({timeout:15000});assert.equal(await p.getByRole('checkbox',{name:checkbox,exact:true}).count(),0);}
    for(const title of ['Your First Push-Up','Your First Pull-Up','Your First Pistol Squat','Your First 5K','Build Your Glutes','Build Your Mobility','Build Your Conditioning','Keep Moving 50+','Weekend Warrior'])assert(await p.getByRole('link',{name:'Open '+title,exact:true}).isVisible(),title);
    stage='final-readback';assert.deepEqual(await read(p),state);console.log('BFIT_FRESH_TRANSITION_ERROR_REVIEW '+JSON.stringify({engine:name,label,count:errors.length,releaseAdmission:false}));console.log('BFIT_FRESH_TRANSITION_CASE_PASS '+JSON.stringify({engine:name,label,delayed,revision:state.revision,families:9,deploy:false}));
   }finally{await c.close();}
  }
 }finally{await browser.close();}
}
console.log('BFIT_FRESH_TRANSITION_PASS; 9 cases; no authority change; no deployment');
