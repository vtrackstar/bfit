// Current hosted Personal guide, separate from legacy guest release fixtures.
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {renderPersonalGuideReview} from './personal-guide-review.mjs';
const read=p=>readFileSync(p,'utf8'),base='https://vtrackstar.github.io/bfit/',url=base+'app-guide/';
const record=JSON.parse(read('config/bfit-personal-guide-review.json'));
const html=read('app-guide/index.html'),styles=['assets/bfit-design.css','assets/bfit-interaction.css','assets/bfit-visual-navigation.css'].map(read);
assert.equal(html,renderPersonalGuideReview(read('scripts/templates/bfit-personal-guide.html'),styles,record));
assert.equal(record.insightsActivation.signedInAcceptance,false);
const groups=['install','getting-started','features','plans','support'];
const children={'getting-started':['first-visit','tour'],features:['use','workflows'],support:['records','help','updates']};
const browser=await chromium.launch();mkdirSync('qa-screenshots/app-guide',{recursive:true});
try{
 for(const width of [320,390,768,1366])for(const js of [false,true]){
  const ctx=await browser.newContext({viewport:{width,height:844},javaScriptEnabled:js});
  let appRequests=0;
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.href===url)return r.fulfill({contentType:'text/html',body:html});
   if(u.href===record.appUrl){appRequests++;return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><title>Synthetic app</title><h1>Synthetic app destination</h1></html>'});}
   if(u.origin===new URL(base).origin&&u.pathname.startsWith('/bfit/app-guide/media/')){
    const name=u.pathname.split('/').pop();
    if(/^[a-zA-Z0-9._-]+$/.test(name)&&existsSync('app-guide/media/'+name))return r.fulfill({path:'app-guide/media/'+name});
   }
   return r.abort();
  });
  const p=await ctx.newPage();await p.goto(url);
  assert.equal(await p.getByRole('heading',{level:1}).innerText(),'BFIT Personal');
  assert.equal(await p.locator('meta[name=robots]').getAttribute('content'),'index,follow');
  assert.equal(await p.locator('.open-app').first().getAttribute('href'),record.appUrl);
  assert.deepEqual(await p.locator('main > section.app-guide-topic').evaluateAll(nodes=>nodes.map(n=>n.id)),groups);
  assert.equal(await p.locator('nav[aria-label="On this page"] a').count(),5);
  assert.notEqual(await p.locator('#install > details').getAttribute('open'),null);
  assert.equal(await p.locator('#getting-started > details').getAttribute('open'),null);
  for(const id of groups){
   const section=p.locator('#'+id),summary=section.locator(':scope > details > summary');
   await p.locator('nav[aria-label="On this page"] a[href="#'+id+'"]').click();
   assert.equal(new URL(p.url()).hash,'#'+id);
   if(await summary.locator('..').getAttribute('open')===null){await summary.focus();await p.keyboard.press('Enter');}
   assert.notEqual(await summary.locator('..').getAttribute('open'),null);
   assert.ok(await section.locator(':scope > details > .app-topic-body').isVisible());
   for(const nested of children[id]||[]){const sub=p.locator('#'+nested+' > details');if(await sub.getAttribute('open')===null)await sub.locator(':scope > summary').click();assert.notEqual(await sub.getAttribute('open'),null);}
  }
  const plans=p.locator('#plans');assert.match(await plans.innerText(),/\$4\.99 every 30 days/);
  const future=plans.getByRole("row").filter({has:p.getByRole("rowheader",{name:"Create and import future workout plans",exact:true})});
  assert.equal(await future.count(),1);assert.deepEqual(await future.locator(".sr-only").allTextContents(),["Included","Included"]);
  assert.match(await plans.innerText(),/Two types of importing:/);
  for(const label of ["Save imported past workout results to connected history","Compare imported past results with new training"]){
   const row=plans.getByRole("row").filter({has:p.getByRole("rowheader",{name:label,exact:true})});
   assert.equal(await row.locator("td").nth(1).locator(".yes").innerText(),"✓");
   assert.equal(await row.locator("td").nth(1).locator(".sr-only").innerText(),"Included");
  }
  assert.match(await plans.innerText(),/Written assessment checkout is enabled for public and eligible Plus purchases, subject to shared slot availability/);
  assert.match(await plans.innerText(),/\$79\.99.*\$71\.99/);
  assert.match(await plans.innerText(),/Both prices use the same available assessment slot/);
  assert.equal(await plans.getByRole('link',{name:'public checkout',exact:true}).getAttribute('href'),'https://bfit-app.trainwithbfit.workers.dev/bfit/app/assessment/written-assessment.html');
  assert.equal(record.assessmentActivation.sharedCheckoutEnabled,true);
  assert.equal(record.assessmentActivation.paidCheckoutVerified,false);
  assert.match(await plans.innerText(),/10%/);
  assert.match(await p.locator('#records').innerText(),/encrypted/i);
  assert.match(await p.locator('#install').innerText(),/physical-device testing/);
  const media=p.locator('#tour img,#install .phone-link img');assert.ok(await media.count()>=4);
  for(const img of await media.all()){assert.ok(await img.getAttribute('alt'));const src=await img.getAttribute('src');assert.ok(src.startsWith('media/')&&existsSync('app-guide/'+src));}
  const open=p.locator('#help summary').filter({hasText:'I can’t find my saved workouts'});await open.focus();await p.keyboard.press('Enter');assert.notEqual(await open.locator('..').getAttribute('open'),null);assert.match(await open.locator('..').innerText(),/Don’t clear data, delete the app or start over/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page width');
  await p.evaluate(()=>document.documentElement.style.fontSize='200%');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'200% text reflow');await p.evaluate(()=>document.documentElement.style.fontSize='');
  if(js){
   const results=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
   assert.deepEqual(results.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
  }
  if(js){await p.goto(url+'#tour');assert.notEqual(await p.locator('#getting-started > details').getAttribute('open'),null);assert.notEqual(await p.locator('#tour > details').getAttribute('open'),null);await p.goto(url+'#records');assert.notEqual(await p.locator('#support > details').getAttribute('open'),null);assert.notEqual(await p.locator('#records > details').getAttribute('open'),null);}
  await p.goto(url);await p.screenshot({path:'qa-screenshots/app-guide/personal-current-'+width+'-'+js+'.png',fullPage:true});
  assert.equal(appRequests,0);
  await Promise.all([p.waitForURL(record.appUrl),p.locator('.open-app').first().click()]);
  assert.equal(appRequests,1);await ctx.close();
  console.log('PASS current Personal guide '+width+'px JS='+js+'; disclosure, copy, local media, reflow and navigation; no authenticated app acceptance');
 }
}finally{await browser.close();}
