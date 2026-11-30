// Read the complete Gamer Fit HTML in the CI checkout; no user data, uploads or external submissions.
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const file='guides/gamer-fit/index.html';
const source=fs.readFileSync(file,'utf8');
const catalog=JSON.parse(fs.readFileSync('exercise-library/catalog.json','utf8'));
const approvedIds=new Set(catalog.entries.map(e=>e.id));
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
for(const slug of ['mobility','build-your-mobility','understanding-macros','conditioning','build-your-conditioning'])assert.ok(source.includes('href="https://vtrackstar.github.io/bfit/guides/'+slug+'/"'),'Missing optional related guide '+slug);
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
      // The assessment should suggest a routine matching the number of available days.
      const setup=page.locator('#starting-assessment-fields');
      await setup.locator('label.quick-question').filter({hasText:'How active are you right now?'}).locator('select').selectOption('Exercise consistently');
      await setup.locator('label.quick-question').filter({hasText:'What equipment can you use?'}).locator('select').selectOption('Full gym');
      await page.locator('#primary-goal-branch label').filter({hasText:'Build muscle'}).locator('input').check();
      assert.match(await page.locator('[data-gf-program-link]').innerText(),/Machines & Cardio/);
      const wed=setup.locator('.day-chip-grid label').filter({hasText:'Wed'}).locator('input');
      const fri=setup.locator('.day-chip-grid label').filter({hasText:'Fri'}).locator('input');
      await wed.check();
      assert.match(await page.locator('[data-gf-program-description]').innerText(),/both available days/);
      await fri.check();
      assert.match(await page.locator('[data-gf-program-link]').innerText(),/Muscle-Building/);
      // Compare the downloaded text with the source prescription, including guidance outside the table.
      for(const [chapter,slug,expected] of [
        [12,'home-gym',[/3 total laps/,/rest 1–2 minutes/,/one or two circuit laps/]],
        [13,'recreational-athlete',[/Complete four laps/,/40 seconds of work and 20 seconds/,/Start with two laps instead of four/]]
      ]){
        const outputs=[];
        for(const selector of ['p:'+chapter+':2',chapter+':2']){
          // Separate first-use download paths from Chromium's multiple-download permission.
          const downloadContext=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
          try{
            const downloadPage=await downloadContext.newPage();
            const downloadErrors=[];
            downloadPage.on('pageerror',e=>downloadErrors.push(e.message));
            await downloadPage.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')||r.request().url().startsWith('blob:')?r.continue():r.abort());
            await downloadPage.goto(base+'/guides/gamer-fit/#book-iii-build-a-routine-that-lasts-'+chapter+'-'+slug+'-program',{waitUntil:'load'});
            const button=downloadPage.locator('[data-workout-download="'+selector+'"]');
            console.log('Checking Gamer Fit download '+selector);
            const detailKey=chapter+':2';
            assert.equal(await downloadPage.locator('[data-workout-download="'+detailKey+'"]').evaluate(el=>!!el.closest('.workout-block')?.querySelector('.workout-table')),true,'Missing detailed workout table for '+selector);
            await button.evaluate(el=>{for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
            await button.scrollIntoViewIfNeeded();
            const [download]=await Promise.all([downloadPage.waitForEvent('download',{timeout:15000}),button.click()]).catch(err=>{throw Error('Download '+selector+' failed; browser errors: '+JSON.stringify(downloadErrors)+'; '+err.message)});
            const body=fs.readFileSync(await download.path(),'utf8');
            for(const expression of expected)assert.match(body,expression,'Missing circuit instructions in '+selector);
            assert.doesNotMatch(body,/Tap the exercise name for instructions/,'Offline text should not imply interactive controls');
            assert.match(body,/Workout C/i);
            assert.deepEqual(downloadErrors,[]);
            outputs.push(body);
          }finally{await downloadContext.close();}
        }
        assert.equal(outputs[0],outputs[1],'Shortcut and detailed workout exports differ for chapter '+chapter);
      }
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
