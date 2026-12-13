// Cross-screen theme and accessible mobile/desktop smoke test. Local fictional roles only.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {startStationDemo} from './station-demo.mjs';
import {startIndividualDemo} from './individual-demo.mjs';
import {startBulkAssignmentDemo} from './bulk-assignment-demo.mjs';
import {startHistoryDemo} from './history-demo.mjs';
export async function qualifyCoachTheme(){
 const dir=mkdtempSync(join(tmpdir(),'bfit-coach-theme-'));let browser;const demos=[];
 try{
  browser=await chromium.launch();
  const team=await startStationDemo({path:join(dir,'team.sqlite'),teamMode:true});demos.push(team);
  const individual=await startIndividualDemo({path:join(dir,'individual.sqlite')});demos.push(individual);
  const bulk=await startBulkAssignmentDemo({path:join(dir,'bulk.sqlite')});demos.push(bulk);
  const history=await startHistoryDemo({path:join(dir,'history.sqlite'),existing:true});demos.push(history);
  const views=[[team,'/','team overview'],[team,'/station','field station'],[team,'/runner','timing station'],[team,'/templates','templates'],[team,'/inbox','inbox'],[team,'/coach-dashboard','dashboard'],[team,'/review','review shell'],[individual,'/','workout import'],[individual,'/athlete','individual athlete'],[bulk,'/','team assignment'],[bulk,'/athlete/blair','team athlete'],[history,'/','history proposal'],[history,'/athlete','history decision']];
  let count=0;
  for(const [demo,path,label] of views){
   const ctx=await browser.newContext({viewport:{width:320,height:680},colorScheme:'light',hasTouch:true,isMobile:true});
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   try{
    await page.goto(demo.url+path);
    await page.waitForFunction(()=>!['Connecting…','Loading…'].includes(document.getElementById('status')?.textContent));
    for(const mode of ['light','dark']){
     await page.emulateMedia({colorScheme:mode});
     const check=await page.evaluate(()=>({theme:getComputedStyle(document.documentElement).getPropertyValue('--coach-bg').trim(),overflow:document.documentElement.scrollWidth>window.innerWidth+1,main:!!document.querySelector('main'),skip:!!document.querySelector('.skip-link'),small:[...document.querySelectorAll('button:not([hidden])')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<47).map(e=>e.textContent)}));
     assert.equal(check.theme,mode==='light'?'#f6f8fa':'#10171e');assert.equal(check.overflow,false,label+' '+mode+' overflow');assert(check.main&&check.skip);assert.deepEqual(check.small,[],label+' small targets');
     const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
     assert.deepEqual(results.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],label+' '+mode);count++;
    }
    await page.setViewportSize({width:1280,height:800});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));assert.deepEqual(errors,[]);
    console.log('PASS shared coach theme '+label+' light/dark/narrow/desktop');
   }finally{await ctx.close();}
  }
  console.log(count+'/'+count+' shared theme color-mode accessibility checks passed');
 }finally{await browser?.close();for(const d of demos.reverse())await d.close();rmSync(dir,{recursive:true,force:true});}
}
