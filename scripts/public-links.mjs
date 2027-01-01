import { chromium } from 'playwright';
import fs from 'node:fs';
import { INQUIRY_URL } from './coaching-inquiry-contract.mjs';
// Lightweight, non-blocking check of public destinations.
// An HTTP error or bot challenge does not necessarily prove a link is broken.
// Run: node scripts/public-links.mjs
const urls = [
  ['Hub', 'https://vtrackstar.github.io/bfit/'],
  ['Learn', 'https://vtrackstar.github.io/bfit/learn/'],
  ['App installation guide', 'https://vtrackstar.github.io/bfit/app-guide/'],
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
  ['Personalized services', 'https://vtrackstar.github.io/bfit/services/'],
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

// Current public-price observation snapshot, not a checkout source or authorization.
// Historical closed-preview catalog is intentionally separate. No private link IDs.
const currentPublicCatalog={
  "version": "balanced-2026-12-22",
  "programs": [
    {
      "key": "mobility",
      "cents": 5999,
      "weeks": 4
    },
    {
      "key": "wrestling",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "volleyball",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "soccer",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "basketball",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "football",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "distance-running",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "high-jump",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "800m",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "400m",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "short-sprints",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "horizontal-jumps",
      "cents": 17999,
      "weeks": 12
    },
    {
      "key": "hybrid-athlete",
      "cents": 12999,
      "weeks": 8
    },
    {
      "key": "power",
      "cents": 12999,
      "weeks": 8
    },
    {
      "key": "athleticism",
      "cents": 12999,
      "weeks": 8
    },
    {
      "key": "agility",
      "cents": 12999,
      "weeks": 8
    },
    {
      "key": "jump",
      "cents": 12999,
      "weeks": 8
    },
    {
      "key": "speed",
      "cents": 12999,
      "weeks": 8
    },
    {
      "key": "endurance",
      "cents": 9999,
      "weeks": 8
    },
    {
      "key": "strength",
      "cents": 9999,
      "weeks": 8
    },
    {
      "key": "active-after-50",
      "cents": 5999,
      "weeks": 4
    },
    {
      "key": "foundation",
      "cents": 5999,
      "weeks": 4
    },
    {
      "key": "glutes",
      "cents": 5999,
      "weeks": 4
    },
    {
      "key": "weekend_warrior",
      "cents": 5999,
      "weeks": 4
    },
    {
      "key": "conditioning",
      "cents": 5999,
      "weeks": 4
    },
    {
      "key": "hypertrophy",
      "cents": 9999,
      "weeks": 8
    },
    {
      "key": "body-recomposition",
      "cents": 9999,
      "weeks": 8
    },
    {
      "key": "bodyweight-strength",
      "cents": 5999,
      "weeks": 4
    }
  ],
  "reviews": [
    {
      "key": "video-athletic-5",
      "cents": 27500
    },
    {
      "key": "video-athletic-3",
      "cents": 17500
    },
    {
      "key": "video-athletic-1",
      "cents": 6500
    },
    {
      "key": "video-exercise-5",
      "cents": 15000
    },
    {
      "key": "video-exercise-3",
      "cents": 9500
    },
    {
      "key": "video-exercise-1",
      "cents": 3500
    }
  ],
  "coaching": {
    "coaching_premium": 24900,
    "coaching_elite": 59900
  }
};
function section(html,key){const marker='id="'+key+'"',i=html.indexOf(marker);if(i<0||html.indexOf(marker,i+marker.length)>=0)return "";const start=html.lastIndexOf("<section",i),end=html.indexOf("</section>",i);return start>=0&&end>=0&&html.indexOf(">",start)>i?html.slice(start,end+10):""}
function articles(html){return [...html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/gi)].map(m=>m[0])}
function prices(html,cls){return [...html.matchAll(new RegExp('<(?:p|span)\\b[^>]*class="'+cls+'"[^>]*>\\s*\\$([0-9]+(?:\\.[0-9]{2})?)','g'))].map(m=>Math.round(Number(m[1])*100))}
function auditStore(html,cfg){const misses=[],links=[];for(const p of cfg.programs){const b=section(html,p.key),eye=b.match(/<p class="eyebrow">(\d+)-week plan · \$([0-9]+(?:\.[0-9]{2})?) one-time<\/p>/);if(!eye||Number(eye[1])!==p.weeks||Math.round(Number(eye[2])*100)!==p.cents)misses.push(p.key+":price/duration");const pay=[...b.matchAll(/href="(https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+)"/g)].map(m=>m[1]);if(pay.length!==1||!b.includes('data-interest-offer="'+p.key+'"'))misses.push(p.key+":checkout");else links.push(pay[0]);}if(links.length!==28||new Set(links).size!==28)misses.push("program checkout uniqueness");for(const p of cfg.reviews){const family=p.key.startsWith("video-exercise-")?"review-exercise":"review-athletic";const matches=articles(section(html,family)).filter(b=>b.includes('data-interest-offer="'+p.key+'"'));const b=matches.length===1?matches[0]:"";const v=prices(b,"price");if(v.length!==1||v[0]!==p.cents)misses.push(p.key+":price");const n=Number(p.key.split("-").at(-1));if(!b.includes("$"+(p.cents/100/n).toFixed(2)+" per review"))misses.push(p.key+":unit price");if(!b.includes('href="mailto:')||/buy\.stripe\.com|checkout\.stripe\.com/.test(b))misses.push(p.key+":inquiry route");}for(const [key,cents] of Object.entries(cfg.coaching)){const m=articles(section(html,"coaching-options")).filter(b=>b.includes('data-billing-option="'+key+'_30d"'));const b=m.length===1?m[0]:"";const v=prices(b,"bfit-billing-charge");if(v.length!==1||v[0]!==cents||!b.includes("every 30 days"))misses.push(key+":price/billing");if(!b.includes("Questionnaire first")||/buy\.stripe\.com|checkout\.stripe\.com/.test(b))misses.push(key+":inquiry route");}return misses}
function auditHubServices(html){return ["From $59.99","From $35","From $249 every 30 days","Premium $249 · Elite $599 · each every 30 days","request availability","before sending payment instructions"].filter(x=>!html.includes(x)).map(x=>"missing "+x)}
function auditHubCoaching(html){return ["$249.00","$599.00","Premium · $249 every 30 days","Elite · $599 every 30 days","coaching_premium_30d","coaching_elite_30d"].filter(x=>!html.includes(x)).map(x=>"missing "+x)}
async function probeCatalogParity(){
 const sites=[['Hub services','https://vtrackstar.github.io/bfit/services/',auditHubServices],['Hub coaching','https://vtrackstar.github.io/bfit/coaching/',auditHubCoaching],['Current Cloudflare storefront','https://bfit-storefront.pages.dev/',html=>auditStore(html,currentPublicCatalog)]];
 for(const [name,url,check] of sites){try{const response=await fetch(url,{redirect:'follow',cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok){console.log('REVIEW '+name+' hosted parity: HTTP '+response.status);continue;}const misses=check(await response.text());console.log((misses.length?'REVIEW':'MATCH')+' '+name+' public prices/routes against '+currentPublicCatalog.version+': '+(misses.length?misses.join(', '):'expected visible markers match')+'; response '+response.url);}catch(e){console.log('REVIEW '+name+' hosted parity unavailable: '+e.message);}}
 console.log('Price/route observations do not verify Stripe link IDs, exact checkout amounts, taxes, payment or fulfillment. Update the snapshot after approved cutover.');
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
