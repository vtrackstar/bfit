// Source-site only; no external network, checkout, account or real records.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const host='http://127.0.0.1:8800',out='artifacts/hub-reference-journey';
mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','8800','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;const rows=[];
const specs=[
 ['Hub','/','a.start-discovery[href="start/"]'],
 ['Library','/exercise-library/','#search'],
 ['Conditioning education','/guides/conditioning/','.hero .bfit-journey-primary'],
 ['Mobility education','/guides/mobility/','.hero .bfit-journey-primary']
];
async function run([name,path,selector],width){
 const c=await browser.newContext({viewport:{width,height:width===320?700:width===390?844:900},serviceWorkers:'block',reducedMotion:'reduce'});
 const p=await c.newPage();p.setDefaultTimeout(8000);
 const row={name,width,errors:[]};p.on('pageerror',e=>row.errors.push(e.message));
 try{
  await c.route('**/*',r=>r.request().url().startsWith(host+'/')||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
  const response=await p.goto(host+path,{waitUntil:'load'});assert.equal(response.status(),200);
  const action=p.locator(selector).first();await action.waitFor();
  row.first=await action.evaluate(e=>{const r=e.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom),height:Math.round(r.height),inView:r.top>=0&&r.bottom<=innerHeight};});
  assert(row.first.height>=48,'primary/search minimum 48px');assert(row.first.inView,'first action outside viewport');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow');
  if(width===390){row.axe=(await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations.map(v=>({id:v.id,count:v.nodes.length}));await p.screenshot({path:out+'/'+name.replaceAll(' ','-')+'-initial.png'});}
  if(width<=390){
   if(name==='Hub'){
    const menu=p.locator('.hub-route-menu');assert(!(await menu.evaluate(e=>e.open)));
    await menu.locator('summary').click();assert(await menu.evaluate(e=>e.open));assert.equal(await menu.locator('.site-nav-links a').count(),6);
    await menu.locator('a[href="#your-first"]').click();assert.equal(new URL(p.url()).hash,'#your-first');
    await p.goto(host+'/');assert.equal(await p.locator('a.app-discovery').getAttribute('href'),'app-guide/');assert.equal(await p.locator('a.personalized-discovery').getAttribute('href'),'https://bfittraining.tiiny.site/');
    await p.locator('.free-mission summary').click();assert(await p.locator('.free-mission details').evaluate(e=>e.open));
    await action.click();await p.waitForURL('**/start/');
   }else if(name==='Library'){
    await action.fill('chair');await p.waitForTimeout(150);assert.match(await p.locator('#total').innerText(),/\d/);assert(await p.locator('#domain').isVisible());
    await p.locator('#equipment-filter').selectOption('chair');await action.fill('');assert(await p.locator('#total').isVisible());await p.reload();assert.equal(await action.inputValue(),'');
   }else{
    const companion=name.startsWith('Conditioning')?'build-your-conditioning':'build-your-mobility';
    await action.click();assert(new URL(p.url()).hash);await p.goto(host+path);
    await p.locator('.hero a[href="../'+companion+'/"]').click();await p.waitForURL('**/'+companion+'/');
   }
  }
  assert.deepEqual(row.errors,[]);row.status='pass';
 }catch(e){row.status='fail';row.error=e.message.slice(0,500);}
 finally{rows.push(row);console.log('BFIT_HUB_REFERENCE '+JSON.stringify(row));await c.close();}
}
try{for(let i=0;i<40;i++){try{if((await fetch(host+'/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}browser=await chromium.launch();for(const w of [320,390,768,1280])for(const s of specs)await run(s,w);}
finally{if(browser)await browser.close();server.kill();writeFileSync(out+'/report.json',JSON.stringify(rows,null,2));console.log('BFIT_HUB_REFERENCE_DONE '+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status!=='pass').map(r=>({name:r.name,width:r.width,error:r.error}))}));}
if(rows.length!==16||rows.some(r=>r.status!=='pass'))process.exitCode=1;
