import { chromium } from 'playwright';
import fs from 'node:fs';
import { INQUIRY_URL } from './coaching-inquiry-contract.mjs';
// Lightweight, non-blocking check of public destinations.
// An HTTP error or bot challenge does not necessarily prove a link is broken.
// Run: node scripts/public-links.mjs
const urls = [
  ['Hub', 'https://vtrackstar.github.io/bfit/'],
  ['foundation example guide (candidate until deployed)', 'https://vtrackstar.github.io/bfit/guides/foundation/example-week.html'],
  ['athleticism example guide (candidate until deployed)', 'https://vtrackstar.github.io/bfit/guides/athleticism/example-week.html'],
  ['gamer-fit example guide (candidate until deployed)', 'https://vtrackstar.github.io/bfit/guides/gamer-fit/walkthrough.html'],
  ['run-strong example guide (candidate until deployed)', 'https://vtrackstar.github.io/bfit/guides/run-strong/example-week.html'],
  ['conditioning example guide (candidate until deployed)', 'https://vtrackstar.github.io/bfit/guides/conditioning/example-week.html'],
  ['50-plus example guide (candidate until deployed)', 'https://vtrackstar.github.io/bfit/guides/50-plus/example-week.html'],
  ['mobility example guide (candidate until deployed)', 'https://vtrackstar.github.io/bfit/guides/mobility/example-week.html'],
  ['Foundation', 'https://vtrackstar.github.io/bfit/guides/foundation/'],
  ['Athleticism', 'https://vtrackstar.github.io/bfit/guides/athleticism/'],
  ['Gamer Fit', 'https://vtrackstar.github.io/bfit/guides/gamer-fit/'],
  ['Run Strong', 'https://vtrackstar.github.io/bfit/guides/run-strong/'],
  ['Conditioning', 'https://vtrackstar.github.io/bfit/guides/conditioning/'],
  ['Build Your Conditioning', 'https://vtrackstar.github.io/bfit/guides/build-your-conditioning/'],
  ['Mobility', 'https://vtrackstar.github.io/bfit/guides/mobility/'],
  ['Understanding Macros', 'https://vtrackstar.github.io/bfit/guides/understanding-macros/'],
  ['Build Your Mobility', 'https://vtrackstar.github.io/bfit/guides/build-your-mobility/'],
  ['Keep Moving', 'https://vtrackstar.github.io/bfit/guides/50-plus/'],
  ['Weekend Warrior', 'https://vtrackstar.github.io/bfit/guides/weekend-warrior/'],
  ['Build Your Glutes', 'https://vtrackstar.github.io/bfit/guides/build-your-glutes/'],
  ['Your First Push-Up', 'https://vtrackstar.github.io/bfit/milestones/first-push-up/'],
  ['Your First Pull-Up', 'https://vtrackstar.github.io/bfit/milestones/first-pull-up/'],
  ['Your First Pistol Squat', 'https://vtrackstar.github.io/bfit/milestones/first-pistol-squat/'],
  ['Your First 5K', 'https://vtrackstar.github.io/bfit/milestones/first-5k/'],
  ['Exercise library', 'https://vtrackstar.github.io/bfit/exercise-library/'],
  ['Coaching availability', 'https://vtrackstar.github.io/bfit/coaching/'],
  ['Coaching inquiry form (read-only)', INQUIRY_URL],
  ['Instagram', 'https://www.instagram.com/_trainwithbfit/'],
  ['TikTok', 'https://www.tiktok.com/@_trainwithbfit'],
  ['BFit Lounge Discord', 'https://discord.gg/9yfqjvZPg']
];
for (const [name,url] of urls) {
  try {
    let r=await fetch(url,{method:'HEAD',redirect:'follow',signal:AbortSignal.timeout(12000)});
    if (r.status===405 || r.status===403) r=await fetch(url,{method:'GET',redirect:'follow',signal:AbortSignal.timeout(12000)});
    const label=/\/closedform(?:\?|$)/.test(r.url)?'PAUSED':r.ok?'OK':'REVIEW';
    console.log(label+' '+name+': HTTP '+r.status+'; destination '+r.url);
  }catch(e){console.log('REVIEW '+name+': '+e.message);}
}
console.log('Public-link results are observational; browser or provider restrictions may affect these statuses.');

 // Compare hosted catalog markers against the checked-out source. On a PR these
 // are candidate expectations, not a demand that unpublished content be live.
 // Report independently from local CI; never treat HTTP 200 as content parity.
async function probeCatalogParity(){
  let catalog;
  try{catalog=JSON.parse(fs.readFileSync('config/bfit-program-catalog.json','utf8'));}catch(e){console.log('REVIEW Hosted catalog parity: canonical catalog unavailable');return;}
  const offers=catalog.groups.flatMap(g=>g.items.map(p=>({key:p.id,price:(g.priceCents/100).toFixed(2),weeks:g.weeks,state:p.state})));
  const sites=[['Hub','https://vtrackstar.github.io/bfit/','hub'],['Current Tiiny','https://bfittraining.tiiny.site/','store']];
  for(const [name,url,kind] of sites){
    try{
      const response=await fetch(url,{redirect:'follow',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!response.ok){console.log('REVIEW '+name+' hosted parity: HTTP '+response.status);continue;}
      const html=await response.text();
      const misses=[];
      for(const p of offers){
        const marker=kind==='hub'?'data-paid-program="'+p.key+'"':'id="'+p.key+'"';
        const at=html.indexOf(marker);
        const end=at<0?-1:html.indexOf(kind==='hub'?'</a>':'</section>',at);
        const block=end<0?'':html.slice(at,end);
        if(!block.includes('


// Read-only browser check of representative direct links. A matching name in the page
// is useful evidence, but does not independently validate an exercise video.
const libraryBase='https://vtrackstar.github.io/bfit/exercise-library/';
const samples=[
  ['BFIT-00001','Goblet Squat'],
  ['BFIT-00014','A-Skip'],
  ['BFIT-00176','Easy Run'],
  ['BFIT-00193','Short-Lever Copenhagen Hold'],
  ['BFIT-00228','Single-Leg Hop-and-Stick']
];
let browser;
try {
  browser=await chromium.launch({headless:true});
  fs.mkdirSync('qa-screenshots',{recursive:true});
  for(const [id,name] of samples) {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try {
      const response=await page.goto(libraryBase+'#'+id,{waitUntil:'domcontentloaded',timeout:20000});
      await page.waitForFunction(name => [...document.querySelectorAll('h1,h2,h3,h4')].some(e => {
        const r=e.getBoundingClientRect();
        return e.textContent.trim().toLowerCase().includes(name.toLowerCase()) && r.bottom>0 && r.top<window.innerHeight;
      }),name,{timeout:6500}).catch(()=>{});
      const state=await page.evaluate(name => {
        const body=document.body.innerText||'';
        const target=document.querySelector(':target');
        const dialog=document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]');
        const matches=[...document.querySelectorAll('h1,h2,h3,h4')].filter(e=>e.textContent.trim().toLowerCase().includes(name.toLowerCase()));
        const targetRect=(matches.find(e=>e.textContent.trim().toLowerCase()===name.toLowerCase())||matches[0])?.getBoundingClientRect();
        const targetVisible=!!targetRect && targetRect.bottom>0 && targetRect.top<window.innerHeight;
        return {
          title:document.title,
          length:body.length,
          targetText:target?.innerText?.slice(0,100)||'',
          dialogText:dialog?.innerText?.slice(0,160)||'',
          headings:[...document.querySelectorAll('h1,h2')].filter(x=>x.getClientRects().length).slice(0,4).map(x=>x.innerText.slice(0,80)),
          visibleText:body.slice(0,350),
          scrollY:Math.round(window.scrollY),
          intendedHeadingVisible:targetVisible,
          intendedHeadingTop:targetRect?Math.round(targetRect.top):null,
          hash:location.hash,
          visibleHeadings:[...document.querySelectorAll('h1,h2,h3')].filter(x=>{let y=x.getBoundingClientRect();return y.top>=0&&y.top<window.innerHeight&&y.bottom>0;}).slice(0,6).map(x=>x.innerText.slice(0,90)),
          topVisibleText:(document.elementFromPoint(window.innerWidth/2,Math.round(window.innerHeight/2))?.closest('article,section,div')?.innerText||'').slice(0,160)
        };
      },name);
      const found=(await page.locator('body').innerText()).toLowerCase().includes(name.toLowerCase());
      const noLogin=!/sign in to continue|sign in with google|log in to continue/i.test(state.visibleText);
      const result= response?.ok() && page.url().endsWith('#'+id) && found && noLogin && state.intendedHeadingVisible ? 'PASS' : 'REVIEW';
      console.log(result+' Library deep link '+id+' ('+name+'): HTTP '+(response?.status()||'unknown')+'; name on page '+found+'; no sign-in text '+noLogin+'; '+JSON.stringify({scrollY:state.scrollY,hash:state.hash,intendedHeadingVisible:state.intendedHeadingVisible,intendedHeadingTop:state.intendedHeadingTop,visibleHeadings:state.visibleHeadings}).slice(0,650));
      await page.screenshot({path:'qa-screenshots/library-'+id+'.png',fullPage:false,animations:'disabled'});
    } catch(e) {
      console.log('REVIEW Library deep link '+id+': '+e.message);
    } finally {await page.close();}
  }
} catch(e) {console.log('REVIEW Library browser probe: '+e.message);}
finally {if(browser) await browser.close();}
console.log('Library deep-link candidates require a human check of the opened exercise card and demonstration; name presence alone does not prove the intended card opened.');
+p.price)||!block.includes(kind==='hub'?p.weeks+' weeks':p.weeks+'-week plan'))misses.push(p.key);
        if(kind==='hub'&&at>=0){
          const start=html.lastIndexOf('<a ',at);
          if(start<0||!html.slice(start,at).includes('https://bfittraining.tiiny.site/#'+p.key+'"'))misses.push(p.key+':destination');
        }
      }
      if(kind==='hub'&&(html.includes('bfithub.tiiny.site')||html.indexOf('id="your-first"')<0||html.indexOf('id="your-first"')>html.indexOf('id="more-training-plans"')))misses.push('hub-order-or-old-domain');
      if(kind==='store'&&(!html.includes('Programs are not accepting orders yet')||html.includes('buy.stripe.com/')||html.includes('checkout.stripe.com/')))misses.push('closed-order-status');
      const state=misses.length?'REVIEW':'MATCH';
      console.log(state+' '+name+' hosted catalog markers against '+catalog.version+': '+(misses.length?misses.join(', '):offers.length+' offers, prices and destinations match expected markers')+'; response '+response.url);
    }catch(e){console.log('REVIEW '+name+' hosted parity unavailable: '+e.message);}
  }
}
await probeCatalogParity();



// Read-only browser check of representative direct links. A matching name in the page
// is useful evidence, but does not independently validate an exercise video.
const libraryBase='https://vtrackstar.github.io/bfit/exercise-library/';
const samples=[
  ['BFIT-00001','Goblet Squat'],
  ['BFIT-00014','A-Skip'],
  ['BFIT-00176','Easy Run'],
  ['BFIT-00193','Short-Lever Copenhagen Hold'],
  ['BFIT-00228','Single-Leg Hop-and-Stick']
];
let browser;
try {
  browser=await chromium.launch({headless:true});
  fs.mkdirSync('qa-screenshots',{recursive:true});
  for(const [id,name] of samples) {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try {
      const response=await page.goto(libraryBase+'#'+id,{waitUntil:'domcontentloaded',timeout:20000});
      await page.waitForFunction(name => [...document.querySelectorAll('h1,h2,h3,h4')].some(e => {
        const r=e.getBoundingClientRect();
        return e.textContent.trim().toLowerCase().includes(name.toLowerCase()) && r.bottom>0 && r.top<window.innerHeight;
      }),name,{timeout:6500}).catch(()=>{});
      const state=await page.evaluate(name => {
        const body=document.body.innerText||'';
        const target=document.querySelector(':target');
        const dialog=document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]');
        const matches=[...document.querySelectorAll('h1,h2,h3,h4')].filter(e=>e.textContent.trim().toLowerCase().includes(name.toLowerCase()));
        const targetRect=(matches.find(e=>e.textContent.trim().toLowerCase()===name.toLowerCase())||matches[0])?.getBoundingClientRect();
        const targetVisible=!!targetRect && targetRect.bottom>0 && targetRect.top<window.innerHeight;
        return {
          title:document.title,
          length:body.length,
          targetText:target?.innerText?.slice(0,100)||'',
          dialogText:dialog?.innerText?.slice(0,160)||'',
          headings:[...document.querySelectorAll('h1,h2')].filter(x=>x.getClientRects().length).slice(0,4).map(x=>x.innerText.slice(0,80)),
          visibleText:body.slice(0,350),
          scrollY:Math.round(window.scrollY),
          intendedHeadingVisible:targetVisible,
          intendedHeadingTop:targetRect?Math.round(targetRect.top):null,
          hash:location.hash,
          visibleHeadings:[...document.querySelectorAll('h1,h2,h3')].filter(x=>{let y=x.getBoundingClientRect();return y.top>=0&&y.top<window.innerHeight&&y.bottom>0;}).slice(0,6).map(x=>x.innerText.slice(0,90)),
          topVisibleText:(document.elementFromPoint(window.innerWidth/2,Math.round(window.innerHeight/2))?.closest('article,section,div')?.innerText||'').slice(0,160)
        };
      },name);
      const found=(await page.locator('body').innerText()).toLowerCase().includes(name.toLowerCase());
      const noLogin=!/sign in to continue|sign in with google|log in to continue/i.test(state.visibleText);
      const result= response?.ok() && page.url().endsWith('#'+id) && found && noLogin && state.intendedHeadingVisible ? 'PASS' : 'REVIEW';
      console.log(result+' Library deep link '+id+' ('+name+'): HTTP '+(response?.status()||'unknown')+'; name on page '+found+'; no sign-in text '+noLogin+'; '+JSON.stringify({scrollY:state.scrollY,hash:state.hash,intendedHeadingVisible:state.intendedHeadingVisible,intendedHeadingTop:state.intendedHeadingTop,visibleHeadings:state.visibleHeadings}).slice(0,650));
      await page.screenshot({path:'qa-screenshots/library-'+id+'.png',fullPage:false,animations:'disabled'});
    } catch(e) {
      console.log('REVIEW Library deep link '+id+': '+e.message);
    } finally {await page.close();}
  }
} catch(e) {console.log('REVIEW Library browser probe: '+e.message);}
finally {if(browser) await browser.close();}
console.log('Library deep-link candidates require a human check of the opened exercise card and demonstration; name presence alone does not prove the intended card opened.');
