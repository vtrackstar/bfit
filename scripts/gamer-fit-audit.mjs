// Read the complete Gamer Fit HTML in the CI checkout; no user data, uploads or external submissions.
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const file='guides/gamer-fit/index.html';
const source=fs.readFileSync(file,'utf8');
const catalog=JSON.parse(fs.readFileSync('exercise-library/catalog.json','utf8'));
// Verify the embedded guide's exercise references against the reviewed catalog, not a name-based match.
const approvedIds=new Set(catalog.entries.map(e=>e.id));
// These exact-markup checks are structural proxies; preserve the reference contract if a future authorized UI change alters the representation.
const exerciseTags=[...source.matchAll(/<div class="gloss-card keep exercise-card"[^>]*>/g)].map(m=>m[0]);
assert.equal(exerciseTags.length,115,'Unexpected in-guide exercise card count');
for(const tag of exerciseTags){
 const ids=tag.match(/data-canonical-ids="([^"]+)"/)?.[1].split(',')||[];
 assert.ok(ids.length&&ids.every(id=>approvedIds.has(id)),'Invalid in-guide catalog ID: '+tag.slice(0,180));
 for(const id of ids)assert.ok(source.includes('href="https://vtrackstar.github.io/bfit/exercise-library/#'+id+'"'),'Missing standalone catalog destination '+id);
}
assert.ok(!exerciseTags.some(tag=>tag.includes('data-has-video="true"')),'Video metadata must not imply unvetted demos are available');
assert.match(source,/<div class="gloss-card keep exercise-card"[^>]*data-difficulty="Intermediate"[^>]*id="glossary-90-90-hip-lift-off"/);
assert.ok(source.includes('Do not improvise with a household towel, door handle or furniture anchor.'));
assert.ok(!/coaching inquiries reopen|coaching inquiries are paused/i.test(source),'Stale intake wording');
// Educational references preserve the reader's current page; deliberate companion navigation stays same-tab.
for(const [slug,anchor] of [['mobility','methods'],['understanding-macros','macros'],['conditioning','chapter-4']]){
 const url='https://vtrackstar.github.io/bfit/guides/'+slug+'/#'+anchor;
 const link=[...source.matchAll(/<a\b[^>]*>[^<]*<\/a>/g)].map(m=>m[0]).find(tag=>tag.includes('href="'+url+'"'));
 assert.ok(link,'Missing educational reference '+slug);
 assert.match(link,/target="_blank"/);
 assert.match(link,/rel="[^"]*\bnoopener\b[^"]*"/);
 assert.match(link,/\(new tab\)/);
 assert.ok(fs.readFileSync('guides/'+slug+'/index.html','utf8').includes('id="'+anchor+'"'),'Missing destination section '+slug);
}
for(const slug of ['build-your-mobility','build-your-conditioning']){
 const url='https://vtrackstar.github.io/bfit/guides/'+slug+'/';
 const link=[...source.matchAll(/<a\b[^>]*>[^<]*<\/a>/g)].map(m=>m[0]).find(tag=>tag.includes('href="'+url+'"'));
 assert.ok(link,'Missing companion destination '+slug);
 assert.ok(!/target="_blank"/.test(link),'Companion should remain same-tab '+slug);
}
assert.ok(source.includes('id="gamer-fit-local-exercises"'));
assert.ok(source.includes('Open the BFit Exercise Library (new tab)'));
const offline=fs.readFileSync('resources/gamer-fit-exercise-reference.html','utf8');
// The offline reference must preserve historical destinations, not merely match the number of online cards.
const offlineIds=new Set([...offline.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
const directory=[...source.matchAll(/<div class="gloss-card keep exercise-card"[^>]*>[\s\S]*?<\/div>/g)].map(m=>m[0]);
assert.equal(directory.length,115);
assert.equal([...offline.matchAll(/<article id="glossary-/g)].length,115);
const defaultSuffixes='how,cues,mistakes,easier,harder,equipment,similar,programs';
for(const card of directory){
 const slug=card.match(/ id="([^"]+)"/)[1];
 assert.ok(offlineIds.has(slug),'Offline movement missing: '+slug);
 const suffixes=(card.match(/data-legacy-suffixes="([^"]*)"/)?.[1]??defaultSuffixes).split(',').filter(Boolean);
 for(const suffix of suffixes)assert.ok(offlineIds.has(slug+'-'+suffix),'Offline legacy instruction missing: '+slug+'-'+suffix);
}
// Owner decision 2026-12-02: original condensation goal is a historical benchmark,
// not a release gate. Safety, navigation, reference separation and usability tests remain mandatory.
// Keep the prior size comparison as historical reporting; do not turn it into a pass/fail requirement.
const historicalBaseline=1131503;
const reductionPercent=100*(1-source.length/historicalBaseline);
console.log('Gamer Fit historical source-size reduction: '+reductionPercent.toFixed(2)+'%; original benchmark 40% (informational only).');
assert.ok(offline.includes('Do not improvise with a household towel, door handle or furniture anchor.'));
assert.ok(!source.includes('<section id="glossary-90-90-hip-lift-off-how">'),'Full exercise instructions should be separate from default guide');

console.log('PASS Gamer Fit canonical IDs, local exercise snapshots, equipment safety, and standalone external destinations');

const inlineData=[...source.matchAll(/data:[^"'\s<>]+/g)].map(m=>m[0]);
console.log(JSON.stringify({sourceBytes:Buffer.byteLength(source),gzipBytes:gzipSync(source).length,inlineDataCount:inlineData.length,inlineDataBytes:inlineData.reduce((n,x)=>n+Buffer.byteLength(x),0)},null,2));
const port=8796,base='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
  let ready=false;
  for(let i=0;i<60;i++){try{if((await fetch(base+'/')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,200))}
  assert.ok(ready,'Local server unavailable');
  browser=await chromium.launch({headless:true});
  for(const width of [320,390,1366]){
    // Fresh browser contexts isolate viewport and saved state during first-party guide verification.
    const context=await browser.newContext({viewport:{width,height:844}});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    // Isolate first-party page behavior. Do not load remote embeds or analytics.
    await page.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')?r.continue():r.abort());
    const response=await page.goto(base+'/guides/gamer-fit/',{waitUntil:'load'});
    assert.equal(response.status(),200);
    const report=await page.evaluate(()=>{
      const n=performance.getEntriesByType('navigation')[0];
      const visible=e=>!!(e.offsetWidth||e.offsetHeight||e.getClientRects().length);
      return {width:innerWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,domElements:document.querySelectorAll('*').length,domContentLoadedMs:Math.round(n.domContentLoadedEventEnd),loadMs:Math.round(n.loadEventEnd),documentTransferBytes:n.transferSize,visibleHeadings:[...document.querySelectorAll('h1,h2,h3')].filter(visible).map(e=>e.textContent.trim().slice(0,160)).slice(0,30),entry:document.querySelector('#guide-entry-choices')?.innerText,firstWorkout:document.querySelector('#first-workout')?.innerText.slice(0,2200)};
    });
    console.log('GAMER_FIT '+JSON.stringify(report));
    assert.ok(report.overflow<=2,'Page overflow at '+width+'px');
    assert.deepEqual(errors,[]);
    // The shorter Contents keeps every historical section and the central library is the primary online reference.
    const groups=await page.evaluate(()=>window.GamerFitPrimaryChapters);
    assert.equal(groups.filter(g=>g.number>0).length,22);
    assert.equal(new Set(groups.flatMap(g=>g.keys)).size,43);
    assert.equal(await page.locator('#toc-generated-books .gf-primary-chapter').count(),22);
    assert.equal(await page.locator('#toc-generated-books .toc-chapter').count(),43);
    const libraryTarget='#book-iii-build-a-routine-that-lasts-23-exercise-library';
    await page.goto(base+'/guides/gamer-fit/'+libraryTarget);
    const offline=page.locator('#gamer-fit-local-exercises');
    assert.equal(await offline.evaluate(el=>el.open),false,'Offline reference should be optional on library entry');
    const central=page.locator('article[data-nav-key="book3-23"] a[href="https://vtrackstar.github.io/bfit/exercise-library/"]');
    assert.equal(await central.getAttribute('target'),'_blank');
    await offline.locator(':scope > summary').click();
    assert.equal(await offline.evaluate(el=>el.open),true);
    assert.equal(await page.locator('#exercise-library-results .exercise-card').count(),115);
    await page.locator('#exercise-library-search').fill('90/90 hip lift-off');
    await page.waitForTimeout(150);
    assert.ok(await page.locator('#glossary-90-90-hip-lift-off').isVisible());
    await page.goto(base+'/guides/gamer-fit/#glossary-90-90-hip-lift-off-how');
    assert.equal(await offline.evaluate(el=>el.open),true);
    assert.equal(await page.locator('#glossary-90-90-hip-lift-off-how').count(),1);
    assert.ok(await page.locator('#glossary-90-90-hip-lift-off').isVisible());
    assert.ok((await page.locator('#glossary-90-90-hip-lift-off [data-gf-offline]').getAttribute('href')).endsWith('#glossary-90-90-hip-lift-off-how'));
    // Learning path must begin with education, not the personal assessment.
    await page.evaluate(()=>window.GamerGuideNavigation.startPath('walkthrough',0));
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActiveChapter()),'book1-1');
    assert.equal(await page.locator('#starting-assessment-fields').isVisible(),false);
    assert.ok(await page.evaluate(()=>!window.GamerGuideNavigation.getPath('walkthrough').includes('book3-1')));
    await page.evaluate(()=>window.GamerGuideNavigation.startPath('skilltree',0));
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActiveChapter()),'book3-1');
    assert.ok(await page.locator('#starting-assessment-fields').isVisible());
    await page.evaluate(()=>{sessionStorage.setItem('gamerGuidePathSessionV1',JSON.stringify({path:'walkthrough',index:0,chapter:'book3-1'}));history.replaceState(null,'',location.pathname);});
    await page.reload();
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getResumeChapter()),'book1-1');
    assert.deepEqual(errors,[]);
    // Verify the entire Learn path, not just its entry point.
    const learnLength=await page.evaluate(()=>window.GamerGuideNavigation.getPath('walkthrough').length);
    for(let i=0;i<learnLength;i++){
      await page.evaluate(i=>window.GamerGuideNavigation.startPath('walkthrough',i),i);
      assert.equal(await page.locator('article.chapter:visible input:visible, article.chapter:visible select:visible, article.chapter:visible textarea:visible').count(),0,'Learning route exposed worksheet controls at step '+i);
      assert.equal(await page.locator('#starting-assessment-fields').isVisible(),false);
      assert.ok(await page.locator('.gf-primary-reading-title:visible').count()===1);
    }
    // Separate resume positions survive switching paths and reloading.
    await page.evaluate(()=>{const n=window.GamerGuideNavigation;n.startPath('walkthrough',3);n.startPath('skilltree',1);});
    await page.reload();
    await page.evaluate(()=>window.GamerGuideNavigation.openNavigate());
    assert.ok(await page.locator('[data-gf-resume][data-return-path="walkthrough"]').isVisible());
    assert.ok(await page.locator('[data-gf-resume][data-return-path="skilltree"]').isVisible());
    await page.locator('[data-gf-resume][data-return-path="walkthrough"]').click();
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActivePathIndex()),3);
    await page.locator('.chapter-nav-bar [data-chapter-nav="back"]').click();
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActivePathIndex()),2);
    await page.locator('.chapter-nav-bar [data-chapter-nav="next"]').click();
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActivePathIndex()),3);
    await page.locator('.chapter-nav-bar [data-gf-contents]').click();
    assert.ok(await page.locator('.bfit-topic-browser').evaluate(el=>el.open));
    const homeToc=page.locator('.gf-entry-contents');
    assert.equal(await homeToc.locator('.gf-primary-chapter').count(),22);
    assert.equal(await homeToc.locator('.toc-book').count(),3);
    await homeToc.locator('.toc-book[data-generated-book="book2"] > summary').click();
    assert.ok(await homeToc.locator('.toc-book[data-generated-book="book2"]').evaluate(el=>el.open));
    assert.equal(await homeToc.locator('.toc-book[data-generated-book="book1"]').evaluate(el=>el.open),false);
    await homeToc.locator('.toc-book[data-generated-book="book2"] .gf-primary-chapter').first().click();
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActivePath()),'book2');
    await page.evaluate(()=>window.GamerGuideNavigation.openNavigate());
    await page.locator('[data-gf-resume][data-return-path="skilltree"]').click();
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActivePath()),'skilltree');
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getActivePathIndex()),1);
    assert.deepEqual(errors,[]);
    // Primary book paths advance by condensed chapter, while historical topics remain deep-linkable.
    const paths=await page.evaluate(()=>['book1','book2','book3'].map(k=>window.GamerGuideNavigation.getPath(k).length));
    assert.deepEqual(paths,[7,6,9]);
    const grouped=await page.evaluate(()=>window.GamerFitPrimaryChapters.find(g=>g.number>0&&g.keys.length>1));
    await page.evaluate(g=>window.GamerGuideNavigation.startPath(g.book,g.number-1),grouped);
    const shown=await page.locator('article.chapter:not(.gg-hidden-by-focus)').evaluateAll(els=>els.map(el=>el.dataset.navKey));
    assert.deepEqual(shown,grouped.keys);
    const heading=page.locator('.gf-primary-reading-title:visible');
    assert.equal(await heading.count(),1);
    assert.match(await heading.innerText(),new RegExp('Chapter '+grouped.number+':'));
    await page.evaluate(g=>{sessionStorage.setItem('gamerGuidePathSessionV1',JSON.stringify({path:g.book,index:99,chapter:g.keys[1]}));history.replaceState(null,'',location.pathname);},grouped);
    await page.reload();
    assert.equal(await page.evaluate(()=>window.GamerGuideNavigation.getResumePathIndex()),grouped.number-1);
    assert.deepEqual(errors,[]);
    await page.goto(base+'/guides/gamer-fit/',{waitUntil:'load'});
    // Explore cards and the expandable books/topics card share a consistent grid.
    const explore=page.locator('#guide-entry-choices .guide-entry-grid[data-generated-from="path-meta"]');
    const topCards=explore.locator(':scope > a.guide-entry-card');
    const topics=explore.locator(':scope > details.bfit-topic-browser');
    const summary=topics.locator(':scope > summary');
    assert.equal(await topCards.count(),2);
    assert.equal(await topics.count(),1);
    assert.equal(await topics.evaluate(el=>el.open),false);
    const geometry=await explore.evaluate(el=>{
      const box=n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return {x:r.x,y:r.y,w:r.width,h:r.height,margin:parseFloat(s.marginLeft),radius:parseFloat(s.borderTopLeftRadius),border:parseFloat(s.borderTopWidth),align:s.textAlign}};
      return {grid:box(el),cards:[...el.querySelectorAll(':scope > a.guide-entry-card')].map(box),topics:box(el.querySelector(':scope > details'))};
    });
    const {grid,cards,topics:disclosure}=geometry;
    assert.ok(Math.abs(disclosure.x-grid.x)<2&&Math.abs(disclosure.w-grid.w)<2&&disclosure.margin===0,'Explore disclosure must align to both grid edges');
    assert.ok(disclosure.radius>=10&&disclosure.border>=1,'Explore disclosure needs a visible card surface');
    for(const card of cards)assert.equal(card.align,'center','Explore card text must be centered');
    if(width<=600){assert.ok(cards[1].y>=cards[0].y+cards[0].h-1);for(const card of cards)assert.ok(Math.abs(card.w-grid.w)<2,'Mobile Explore cards must fill the column');}
    else assert.ok(Math.abs(cards[0].y-cards[1].y)<2&&Math.abs(cards[0].w-cards[1].w)<2,'Desktop Explore cards must align');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert.equal(await topics.evaluate(el=>el.open),true,'Topic disclosure must open using keyboard');
    const subCards=topics.locator('.guide-entry-grid > a.guide-entry-card');
    assert.equal(await subCards.count(),4);
    assert.ok(await subCards.last().isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Expanded topics overflow');
    await summary.click();
    assert.equal(await topics.evaluate(el=>el.open),false);
    console.log('PASS Gamer Fit Explore navigation card geometry and disclosure at '+width+'px');
    // Screenshot-reported quick-start cards: test rendered surfaces and WCAG contrast.
    const entryCards=await page.locator('#guide-entry-choices .gg-entry-quick > a').evaluateAll(els=>{
      const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
      const lum=s=>rgb(s).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((v,n,i)=>v+n*[.2126,.7152,.0722][i],0);
      const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
      return els.map(el=>{const cs=getComputedStyle(el),r=el.getBoundingClientRect();return {label:el.textContent.trim(),bg:cs.backgroundColor,border:parseFloat(cs.borderTopWidth),radius:parseFloat(cs.borderTopLeftRadius),padding:parseFloat(cs.paddingLeft),decoration:cs.textDecorationLine,align:cs.textAlign,height:r.height,x:r.x,y:r.y,width:r.width,children:[...el.querySelectorAll('strong,span')].map(child=>({contrast:ratio(getComputedStyle(child).color,cs.backgroundColor),decoration:getComputedStyle(child).textDecorationLine}))}});
    });
    assert.equal(entryCards.length,2);
    for(const card of entryCards){assert.ok(card.height>=88&&card.padding>=16&&card.border>=1&&card.radius>=10,'Entry card missing visible surface or padding: '+JSON.stringify(card));assert.equal(card.align,'center');assert.equal(card.decoration,'none');assert.ok(card.children.every(v=>v.contrast>=4.5&&v.decoration==='none'),'Entry card contrast or decoration invalid: '+JSON.stringify(card));}
    if(width<=600)assert.ok(entryCards[1].y>=entryCards[0].y+entryCards[0].height,'Mobile entry cards must stack');
    else assert.ok(Math.abs(entryCards[0].y-entryCards[1].y)<2&&Math.abs(entryCards[0].height-entryCards[1].height)<2,'Desktop entry cards must align');
    console.log('PASS Gamer Fit quick-start card geometry and contrast at '+width+'px');
    const start=page.locator('#guide-entry-choices a[href="#first-workout"]');
    assert.equal(await start.count(),1);
    await start.click();
    assert.match(await page.locator('#first-workout').innerText(),/one set/i);
    if(width===390){
      // Test reader notes on a disposable browser context; never submit personal data.
      await page.goto(base+'/guides/gamer-fit/#book-iii-build-a-routine-that-lasts-1-assess-your-starting-point');
      const monday=page.locator('#starting-assessment-fields .day-chip-grid label').filter({hasText:'Mon'}).locator('input');
      await monday.check();
      assert.match(await page.locator('.gf-week-preview').innerText(),/Mon/);
      await page.reload();
      assert.ok(await monday.isChecked(),'Reader notes did not survive reload');
      const pending=page.waitForEvent('download');
      await page.locator('[data-gf-download-notes]').click();
      const backup=await pending;
      const exported=JSON.parse(fs.readFileSync(await backup.path(),'utf8'));
      assert.equal(exported.format,'gamer-fit-reader-notes');
      page.once('dialog',d=>d.accept());
      await page.locator('[data-gf-clear-notes]').click();
      assert.equal(await monday.isChecked(),false);
      await page.reload();
      assert.equal(await monday.isChecked(),false,'Clear reader notes did not persist');
      page.once('dialog',d=>d.accept());
      await page.locator('[data-gf-import-file]').setInputFiles(await backup.path());
      await page.waitForFunction(()=>document.querySelector('[data-gf-save-status]')?.textContent.includes('Reader notes imported'));
      assert.ok(await monday.isChecked(),'Backup restore lost selected day');
      assert.deepEqual(errors,[]);
      const cdp=await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
      await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:100000});
      await page.goto(base+'/guides/gamer-fit/',{waitUntil:'load'});
      const timing=await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {loadMs:Math.round(n.loadEventEnd),domContentLoadedMs:Math.round(n.domContentLoadedEventEnd),transferBytes:n.transferSize}});
      console.log('GAMER_FIT throttled local 1.6 Mbps (not production CDN or actual device): '+JSON.stringify(timing));
    }
    await context.close();
  }
}finally{if(browser)await browser.close();server.kill()}
console.log('PASS Gamer Fit local first-entry, layout and source/performance report. Human comprehension, remote demo playback and physical mobile performance remain separate.');
