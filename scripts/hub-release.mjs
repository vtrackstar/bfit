// Focused publishing checks for the multi-destination BFit Hub experience.
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const host='http://127.0.0.1:8788';
const screens=[{label:'small-phone',width:320,height:700},{label:'phone',width:390,height:844},{label:'tablet',width:768,height:1024},{label:'desktop',width:1366,height:900}];
const server=spawn('python3',['-m','http.server','8788','--bind','127.0.0.1'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const failures=[];
let browser;
fs.mkdirSync('qa-screenshots',{recursive:true});
async function ready(){for(let i=0;i<60;i++){try{if((await fetch(host+'/')).ok)return}catch{}await sleep(200)}throw Error('Static server failed to start')}
async function check(name,fn){try{await fn();console.log('PASS '+name)}catch(e){failures.push(name+': '+e.message);console.error('FAIL '+name+': '+(e.stack||e.message))}}
async function noOverflow(page,width,label){const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(overflow<=2,label+' horizontal overflow '+overflow+'px')}
async function axeViolations(page){const context=await browser.newContext({viewport:page.viewportSize()});try{const auditPage=await context.newPage();await auditPage.goto(page.url(),{waitUntil:'load'});const result=await new AxeBuilder({page:auditPage}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();return result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length}))}finally{await context.close()}}
try{
 await ready();browser=await chromium.launch({headless:true});
 for(const screen of screens){
  await check('Homepage layout '+screen.label+' '+screen.width+'px',async()=>{
   const page=await browser.newPage({viewport:{width:screen.width,height:screen.height},reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    const response=await page.goto(host+'/',{waitUntil:'load'});assert.equal(response.status(),200);
    assert.equal(await page.locator('main').count(),1);assert.equal(await page.locator('h1').count(),1);
    assert.match(await page.title(),/BFit Training Hub/);
    assert.equal(await page.locator('.hero-actions a.start-discovery[href="start/"]').count(),1);
    assert.equal(await page.locator('.hero-actions a.hero-secondary[href="guides/"]').count(),1);
    assert.equal(await page.locator('.discovery-paths > a').count(),2);
    assert.equal(await page.locator('.discovery-paths [data-app-guide]').count(),1);
    assert.equal(await page.locator('.discovery-paths .personalized-discovery[href="services/"]').count(),1);
    assert.equal(await page.locator('.preview-grid a').count(),2);
    assert.equal(await page.locator('#guides-content .cards').count(),0,'Full guide catalog belongs on the Browse Free Guides page');
    assert.equal(await page.locator('#your-first-content .cards').count(),0,'Full milestone catalog belongs on the Browse Free Guides page');
    assert.equal(await page.locator('nav a[href="guides/"]').count(),1);
    assert.equal(await page.locator('nav a[href="guides/#your-first"]').count(),1);
    assert.equal(await page.locator('nav a[href="app-guide/"]').count(),1);
    assert.equal(await page.locator('nav a[href="about/"]').count(),1);
    assert.equal(await page.locator('.about-preview a[href="about/"]').count(),1);
    assert.equal(await page.locator('#why-free').count(),0,'Free-resource philosophy belongs on the library page');
    assert.equal(await page.locator('#connect').count(),0,'Social links belong on About / Connect');
    await page.locator('.nav-more > summary').click();assert.equal(await page.locator('.nav-more a[href="services/"]').isVisible(),true);assert.equal(await page.locator('.nav-more a[href="guides/#exercise-library"]').isVisible(),true);await page.locator('.nav-more > summary').click();assert.equal(await page.locator('.nav-more a[href="services/"]').isVisible(),false,'More menu should be closed for the clean homepage screenshot');
    assert.equal(await page.locator('.about-preview').isVisible(),true);
    const nav=await page.locator('nav').first().evaluate(el=>[...el.querySelectorAll('a,summary')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.height}).map(el=>({text:el.textContent.trim(),box:el.getBoundingClientRect().toJSON()})));
    for(const item of nav){assert.ok(item.box.height>=44,'Navigation target under 44px: '+item.text);assert.ok(item.box.left>=-1&&item.box.right<=screen.width+1,'Navigation clipped: '+item.text)}
    if(screen.width<=390)for(let i=0;i<nav.length;i++)for(const other of nav.slice(i+1)){const a=nav[i].box,b=other.box;assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,'Navigation targets overlap')}
    await noOverflow(page,screen.width,'homepage');
    if(screen.width===320||screen.width===390){const hero=await page.locator('.hero-actions').boundingBox();assert.ok(hero&&hero.width<=screen.width+1)}
    if(screen.width===390){const violations=await axeViolations(page);assert.deepEqual(violations,[],'Homepage axe violations')}
    await page.screenshot({path:path.join('qa-screenshots','hub-home-'+screen.label+'.png'),fullPage:true,animations:'disabled'});
    assert.deepEqual(errors,[],'Homepage JavaScript errors');
   }finally{await page.close()}
  });
  await check('Resource library layout '+screen.label+' '+screen.width+'px',async()=>{
   const page=await browser.newPage({viewport:{width:screen.width,height:screen.height},reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    const response=await page.goto(host+'/guides/',{waitUntil:'load'});assert.equal(response.status(),200);
    assert.equal(await page.locator('h1').count(),1);
    assert.equal(await page.locator('#guides-content .cards > a.card').count(),8);
    assert.equal(await page.locator('#your-first-content .cards > a.card').count(),6);
    assert.equal(await page.locator('#guides-content .cards > a.card').first().getAttribute('href'),'foundation/example-week.html');
    assert.equal(await page.locator('#guides-content .cards > a.card').first().evaluate(el=>el.classList.contains('card--featured')),true);
    assert.equal(await page.locator('#your-first').isVisible(),true);
    assert.equal(await page.locator('#exercise-library').isVisible(),true);
    assert.equal(await page.locator('.library-cta').getAttribute('href'),'../exercise-library/');
    assert.equal(await page.locator('a.bfit-common-hub').innerText(),'BFit Hub');
    assert.equal(await page.locator('#why-free').isVisible(),true,'Why-free explanation should appear on the resource library');
    await noOverflow(page,screen.width,'resource library');
    for(const id of ['guides-content','your-first-content']){
     const section=page.locator('#'+id),row=section.locator('.cards'),tools=row.locator('xpath=preceding-sibling::*[1]');
     const overflow=await row.evaluate(el=>el.scrollWidth>el.clientWidth+1);
     assert.equal(await tools.isVisible(),overflow,'Scroll controls visibility should match actual horizontal overflow');
     if(overflow)assert.equal(await tools.locator('.scroll-hint').isVisible(),true,'Overflowing card rows should show the swipe hint');
     if(overflow){
      const next=tools.locator('[data-scroll="1"]'),previous=tools.locator('[data-scroll="-1"]');
      await row.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));
      assert.equal(await previous.isDisabled(),true);assert.equal(await next.isEnabled(),true);
      await next.click();await page.waitForFunction(id=>{const row=document.querySelector('#'+id+' .cards'),previous=document.querySelector('#'+id+' [data-scroll="-1"]');return row.scrollLeft>2&&!previous.disabled},id);
      assert.equal(await previous.isEnabled(),true);await previous.click();await page.waitForFunction(id=>{const row=document.querySelector('#'+id+' .cards'),previous=document.querySelector('#'+id+' [data-scroll="-1"]');return row.scrollLeft<=1&&previous.disabled},id);
      const all=tools.locator('.bfit-view-all');assert.equal(await all.isVisible(),true);
      await all.click();assert.equal(await all.getAttribute('aria-expanded'),'true');assert.equal((await all.innerText()).trim(),'Show scrolling row');
      const expanded=await row.evaluate(el=>{const r=el.getBoundingClientRect();return [...el.children].map(c=>{const b=c.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1})});
      assert.ok(expanded.every(Boolean),id+' expanded grid clipped cards');
      await all.click();assert.equal(await all.getAttribute('aria-expanded'),'false');
     }
    }
    if(screen.width===390){const violations=await axeViolations(page);assert.deepEqual(violations,[],'Resource library axe violations')}
    await page.screenshot({path:path.join('qa-screenshots','hub-library-'+screen.label+'.png'),fullPage:true,animations:'disabled'});
    assert.deepEqual(errors,[],'Resource library JavaScript errors');
   }finally{await page.close()}
  });
 }
 await check('About / Connect page keeps the longer Coach Bryan story and social links',async()=>{
  for(const screen of screens){
   const page=await browser.newPage({viewport:{width:screen.width,height:screen.height},reducedMotion:'reduce'});
   try{
    const response=await page.goto(host+'/about/',{waitUntil:'load'});assert.equal(response.status(),200);
    assert.equal(await page.locator('h1').innerText(),'Meet Coach Bryan.');
    assert.equal(await page.locator('.social-links a').count(),3);
    for(const href of ['https://www.instagram.com/_trainwithbfit/','https://www.tiktok.com/@_trainwithbfit','https://discord.gg/9yfqjvZPg'])assert.equal(await page.locator('.social-links a[href="'+href+'"]').count(),1);
    assert.equal(await page.locator('a[href="../services/"]').count(),2,'Services appears in the page navigation and story CTA');
    await noOverflow(page,screen.width,'About / Connect');
    if(screen.width===390){const violations=await axeViolations(page);assert.deepEqual(violations,[],'About page axe violations');}
    await page.screenshot({path:path.join('qa-screenshots','hub-about-'+screen.label+'.png'),fullPage:true,animations:'disabled'});
   }finally{await page.close()}
  }
 });
 await check('Direct browsing and legacy Hub fragments reach the resource library',async()=>{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  try{
   await page.goto(host+'/',{waitUntil:'load'});
   await page.locator('.hero-secondary').click();await page.waitForURL('**/guides/');
   assert.equal(await page.locator('#guides').isVisible(),true);
   await page.goto(host+'/#your-first',{waitUntil:'load'});await page.waitForURL('**/guides/#your-first');
   assert.equal(await page.locator('#your-first').isVisible(),true);
   await page.goto(host+'/guides/#exercise-library',{waitUntil:'load'});assert.equal(await page.locator('#exercise-library').isVisible(),true);
   await page.locator('.library-cta').click();await page.waitForURL('**/exercise-library/');assert.equal(new URL(page.url()).pathname,'/exercise-library/');
   await page.goto(host+'/guides/');await page.locator('#guides-content .cards a.card').first().click();await page.waitForURL('**/guides/foundation/example-week.html');assert.match(await page.locator('h1').innerText(),/Foundation/i);
   await page.goto(host+'/guides/#your-first');await page.locator('#your-first-content .cards a.card').first().click();await page.waitForURL('**/milestones/first-push-up/');assert.match(await page.locator('h1').innerText(),/Push-Up/i);
  }finally{await page.close()}
 });
 await check('Primary navigation, keyboard focus, app and coaching destinations',async()=>{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  try{
   await page.goto(host+'/',{waitUntil:'load'});
   const start=page.locator('.hero-actions a.start-discovery');await start.focus();assert.equal(await start.evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Enter');await page.waitForURL('**/start/');
   await page.goto(host+'/',{waitUntil:'load'});
   await page.locator('.discovery-paths a[href="app-guide/"]').click();await page.waitForURL('**/app-guide/');
   await page.goto(host+'/',{waitUntil:'load'});
   assert.equal(await page.locator('.discovery-paths a.personalized-discovery').getAttribute('href'),'services/');
  }finally{await page.close()}
 });
}finally{if(browser)await browser.close();server.kill()}
if(failures.length){for(const failure of failures)console.error('FAIL '+failure);process.exitCode=1}else console.log('PASS BFit Hub homepage, resource library, About / Connect, navigation, collection, keyboard and accessibility checks');
