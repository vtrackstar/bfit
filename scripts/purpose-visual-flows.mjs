// Contextual visual checks; no click-rate prediction. Existing design-browser suite handles general design.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const {visualGroups:{groups}}=JSON.parse(fs.readFileSync('config/bfit-journeys.json','utf8'));
const port=8797,host='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
const output='qa-screenshots/purpose-visual';
const report=[];
let browser;
async function measure(page,selector,width,{diagnostic=false,utility=false}={}){
 const el=page.locator(selector);
 assert.equal(await el.count(),1,selector+' is ambiguous/missing');
 assert.ok(await el.isVisible(),selector+' hidden');
 const m=await el.evaluate(el=>{
   const r=el.getBoundingClientRect(),s=getComputedStyle(el);
   return {label:(el.innerText||el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.id||'').trim(),href:el.getAttribute('href'),x:r.x,y:r.y,width:r.width,height:r.height,radius:s.borderTopLeftRadius,background:s.backgroundColor,color:s.color,border:s.borderTopColor,fontWeight:s.fontWeight,fontSize:s.fontSize,padding:s.padding,decoration:s.textDecorationLine};
 });
 m.candidates=[];
 if(m.height<43&&!utility)m.candidates.push('target under 43px');
 if(m.x< -2||m.x+m.width>width+2)m.candidates.push('horizontal clipping');
 if(m.decoration.includes('underline')&&!utility)m.candidates.push('underlined action');
 if(!diagnostic)assert.deepEqual(m.candidates,[],selector+' visual geometry');
 return m;
}
try{
 let ready=false;
 for(let i=0;i<60;i++){try{if((await fetch(host+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready,'Local site unavailable');
 browser=await chromium.launch({headless:true});
 fs.mkdirSync(output,{recursive:true});
 for(const width of [320,390,768,1366]){
   for(const group of groups){
     const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
     try{
       await context.route('**/*',r=>r.request().url().startsWith(host)||r.request().url().startsWith('data:')?r.continue():r.abort());
       const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
       await page.goto(host+'/'+group.path,{waitUntil:'load'});
       const diagnostic=group.type==='observe';
       if(group.id==='mobility-builder-entry'){assert.equal(await page.locator('#saved-routine-link').isVisible(),false,'Fresh user sees saved routine action');}
       const before=group.verifyCancel?await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())):null;
       for(const selector of group.setup||[])await page.locator(selector).click();
       const selectors=diagnostic?group.selectors:group.type==='peers'?group.peers:[group.primary,...(group.secondary||[])];
       const items=[];
       for(const selector of selectors){
         try{items.push(await measure(page,selector,width,{diagnostic,utility:!!group.utility}));}
         catch(error){if(!diagnostic)throw error;items.push({selector,candidates:[error.message]});}
       }
       if(group.type==='peers'){
         const first=items[0];
         for(const item of items.slice(1))for(const k of ['radius','background','color','border','fontWeight','fontSize','padding'])
           assert.equal(item[k],first[k],group.id+' unequal peer treatment '+k);
         // Wrapping can change height; do not force identical geometry on distinct labels.
       }
       if(group.type==='priority'){
         const [primary,...secondary]=items;
         for(const item of secondary){
           assert.notEqual(primary.background,item.background,group.id+' primary fill not distinct');
           assert.ok(primary.y<=item.y+2,group.id+' primary action follows secondary vertically');
           if(Math.abs(primary.y-item.y)<=2)assert.ok(primary.x<item.x,group.id+' primary action follows secondary horizontally');
         }
       }
       if(group.id==='conditioning-builder-entry')assert.equal(items[0].href,'#plan');
       if(group.id==='coaching-entry')assert.equal(items[0].href,'https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform');
       if(await page.locator(selectors[0]).count()===1&&await page.locator(selectors[0]).isVisible())await page.locator(selectors[0]).scrollIntoViewIfNeeded();
       await page.screenshot({path:output+'/'+group.id+'-'+width+'.png',animations:'disabled'});
       if(group.verifyCancel){assert.equal(await page.evaluate(()=>document.activeElement.id),'keepChoices');await page.locator('#keepChoices').click();assert.equal(await page.locator('#resetPanel').isVisible(),false);assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),before,'Cancel reset altered saved records');}
       assert.deepEqual(errors,[]);
       const status=diagnostic?'REVIEW: contextual triage required':'measured pass';
       report.push({id:group.id,width,items,status,rationale:group.rationale});
       console.log((diagnostic?'REVIEW':'PASS')+' visual purpose '+group.id+' '+width);
       // Include machine-readable findings in logs as well as artifacts for follow-up triage.
       if(diagnostic)console.log('PURPOSE_VISUAL_DIAGNOSTIC '+JSON.stringify({id:group.id,width,items}));
     }finally{await context.close();}
   }
 }
 // The About page is a new destination in this Hub redesign. Capture it explicitly
 // rather than relying only on DOM assertions from the general navigation test.
 for(const width of [390,1366]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   try{
     await context.route('**/*',r=>r.request().url().startsWith(host)||r.request().url().startsWith('data:')?r.continue():r.abort());
     const page=await context.newPage(),errors=[];
     page.on('pageerror',e=>errors.push(e.message));
     await page.goto(host+'/about/',{waitUntil:'load'});
     assert.equal(await page.locator('h1').innerText(),'Meet Coach Bryan.');
     assert.equal(await page.locator('nav[aria-label="About navigation"] a[aria-current="page"]').innerText(),'About / Connect','About page must identify its own current navigation destination');
     assert.equal(await page.locator('nav[aria-label="About navigation"] a[href="../"][aria-current]').count(),0,'Home must not appear active on the About page');
     assert.equal(await page.locator('[data-bfit-photo-slot]').count(),3,'About page must retain all three original-photo placements');
     for(const href of ['https://www.instagram.com/_trainwithbfit/','https://www.tiktok.com/@_trainwithbfit','https://discord.gg/9yfqjvZPg'])
       assert.equal(await page.locator('a[href="'+href+'"]').count(),1,'Missing social destination '+href);
     assert.ok(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth),'About page horizontal overflow at '+width+'px');
     assert.deepEqual(errors,[]);
     await page.screenshot({path:output+'/about-entry-'+width+'.png',fullPage:true,animations:'disabled'});
     console.log('PASS About page visual evidence '+width);
   }finally{await context.close();}
 }

}finally{
 if(browser)await browser.close();server.kill();
 fs.mkdirSync(output,{recursive:true});
 fs.writeFileSync(output+'/measurements.json',JSON.stringify({scope:'25 entry/confirmation groups covering 24 pages; diagnostic groups require triage; human first-click and full dynamic states pending',report},null,2));
}
