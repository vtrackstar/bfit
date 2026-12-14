// Exact sealed app: independent fictional contexts, no hosted traffic or provider writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.argv[2],'assets'),origin='https://bfit-connected-qa.netlify.app',base=origin+'/bfit/app/';
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const b=await chromium.launch();
let failures=[];
async function review(name,exercise){
 const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true,isMobile:true});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(9000);
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!==origin||r.request().method()!=='GET')return r.abort();
  const f=resolve(root,'.'+decodeURIComponent(u.pathname));if(!f.startsWith(root+sep))return r.abort();
  try{return await r.fulfill({contentType:mime[extname(f)]??'application/octet-stream',body:readFileSync(f)});}catch{return r.fulfill({status:404,body:'Not found'});}
 });
 try{
  await p.goto(base+'app/index.html#today');
  await p.getByRole('checkbox',{name:/starting fresh/i}).check();
  await p.getByRole('button',{name:'Start saving workouts on this device',exact:true}).click();
  await p.getByRole('heading',{name:'Choose what to work on',exact:true}).waitFor();
  await exercise(p);assert.deepEqual(errors,[]);
  console.log('BFIT_REMAINING_NATIVE_ENTRY_PASS '+name);
 }catch(e){failures.push(name);console.log('BFIT_REMAINING_NATIVE_ENTRY_HOLD '+name+' '+String(e).slice(0,1800));console.log('BFIT_REMAINING_VISIBLE '+name+' '+(await p.locator('body').innerText()).slice(0,1500));}
 finally{await ctx.close();}
}
try{
 await review('push-up',async p=>{
  await p.goto(base+'milestones/first-push-up/index.html');
  await p.getByRole('button',{name:'Find my starting point',exact:true}).click();
  await p.locator('#pain').selectOption('no');await p.locator('#height').selectOption('Wall');await p.getByRole('button',{name:'Continue to movement check',exact:true}).click();
  await p.locator('#checkReps').fill('2');await p.locator('#checkResult').selectOption('manageable');await p.getByRole('button',{name:'Record check',exact:true}).click();
  await p.getByRole('button',{name:'Use this surface',exact:true}).click();await p.locator('#logForm').waitFor();
  await p.locator('[data-bfit-focused][data-bfit-active-view]').waitFor();assert.equal(await p.locator('#logForm input[id^=rep]:visible').count(),1);
  assert(await p.locator('input[name=logPainChoice][value=no]').isVisible());
  await p.getByRole('button',{name:'Show full workout',exact:true}).click();assert((await p.locator('#logForm input[id^=rep]:visible').count())>=2);
 });
 await review('pull-up',async p=>{
  await p.goto(base+'milestones/first-pull-up/index.html');await p.getByRole('link',{name:'Find my starting point',exact:true}).click();
  for(const [k,v] of [['method','machine'],['mode','solo'],['days','2'],['pain','no']])await p.locator('#setup input[name='+k+'][value='+v+']').check();
  await p.locator('#setting').fill('70 lb assistance');await p.getByRole('button',{name:'Continue to movement check',exact:true}).click();
  await p.locator('#checkReps').fill('3');await p.locator('#check input[name=effort][value=steady]').check();await p.locator('#check input[name=pain][value=no]').check();
  await p.getByRole('button',{name:'Save my starting check',exact:true}).click();await p.locator('form#workout').waitFor();
  await p.locator('[data-bfit-focused][data-bfit-active-view]').waitFor();assert(await p.locator('#r2').isVisible());assert(await p.locator('#workout input[name=pain][value=no]').isVisible());
 });
 await review('5k',async p=>{
  await p.goto(base+'milestones/first-5k/index.html');await p.locator('#walk').selectOption('5');await p.locator('#days').selectOption('2');await p.locator('#ready').check();await p.locator('#intake button').click();
  await p.locator('#recovery').selectOption('normal');await p.locator('#symptoms').selectOption('none');await p.getByRole('button',{name:'Show my workout',exact:true}).click();await p.locator('#workout').waitFor();
  await p.locator('#start').click();await p.locator('#workout.bfit-timed-active').waitFor();assert(await p.locator('.timer-panel').isVisible());assert(await p.locator('#pause').isVisible());await p.locator('#pause').click();
 });
 await review('conditioning',async p=>{
  await p.goto(base+'guides/build-your-conditioning/index.html');await p.locator('#bfit-routine-transaction-status').filter({hasText:'Records checked and saved on this device.'}).waitFor();
  await p.locator('#setup-next').click();await p.locator('[name=setup]').fill('Fictional walk');await p.locator('[name=comfortableMinutes]').fill('10');await p.locator('#setup-next').click();
  await p.locator('[name=restricted]').selectOption('false');await p.locator('[name=vigorousSuitable]').selectOption('true');await p.locator('#setup-next').click();await p.locator('#setup-next').click();await p.locator('#setup-save').click();
  await p.locator('#start-workout [name=recovery]').selectOption('normal');await p.locator('#start-workout [name=method]').selectOption('timer');await p.locator('#start-workout button[type=submit]').click();
  await p.locator('[data-bfit-conditioning-focus]').waitFor();assert(await p.locator('#clock').isVisible());assert(await p.locator('[data-stop-warning]').isVisible());
 });
}finally{await b.close();}
assert.deepEqual(failures,[],'remaining native entry holds');
