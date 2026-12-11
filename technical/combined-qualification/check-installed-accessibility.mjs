// Bounded actual keyboard and responsive accessibility review. Report
// heuristic candidates separately from verified behavioral failures.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {startInstalledConsentServer} from "./installed-consent-server.mjs";
const server=await startInstalledConsentServer(),base=server.base;
const tabs=["Home","Today","Train","Progress","Learn","More"];
const routes=[
 ["Push-Up","milestones/first-push-up/index.html#setup"],["Pull-Up","milestones/first-pull-up/index.html#setup"],
 ["Pistol Squat","milestones/first-pistol-squat/index.html#assessment"],["5K","milestones/first-5k/index.html"],
 ["Glutes","guides/build-your-glutes/index.html"],["Mobility","guides/build-your-mobility/index.html"],
 ["Conditioning","guides/build-your-conditioning/index.html"],["Keep Moving","guides/50-plus/progress/index.html"],
 ["Weekend Warrior","guides/weekend-warrior/index.html"],["Safety","app/safety-center.html"]
];
const observations=[],readiness=[],shellNameReview=[],expandedChecks=[];let keyboardChecks=0,downloadTargetChecks=0;
const snap=p=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
// The shell's navigate() calls refresh({focus:true}). A hash change alone
// is not proof that the redraw and deliberate content focus have finished.
async function ready(p,tab){
 await p.waitForFunction(t=>{
  const screen=document.getElementById("screen"),heading=screen?.querySelector("h1")?.textContent||"";
  return location.hash==="#"+t.toLowerCase()&&screen&&!screen.hasAttribute("aria-busy")&&(t==="Home"?/^Welcome (?:back )?to BFit$/.test(heading.trim()):heading.trim()===t);
 },tab,{timeout:10000});
}
async function homeReady(p){await p.goto(base+"app/index.html#home");await ready(p,"Home");await p.getByRole("button",{name:"View today",exact:true}).waitFor();}
async function measure(p,engine,route,width){
 const findings=await p.evaluate(()=>{
  const visible=e=>{
   if(!e.getClientRects().length||getComputedStyle(e).visibility==="hidden"||e.closest("[hidden],[inert],[aria-hidden=true]"))return false;
   // In a closed details only the first direct summary (and its content)
   // is rendered/accessibly exposed; DOM rects alone are insufficient.
   for(let d=e.closest("details:not([open])");d;d=d.parentElement?.closest("details:not([open])")){
    const summary=[...d.children].find(x=>x.tagName==="SUMMARY");
    if(e!==d&&(!summary||!summary.contains(e)))return false;
   }
   return true;
  };
  const label=e=>{const ref=(e.getAttribute("aria-labelledby")||"").split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)?.textContent||"").join(" ");return (ref||e.getAttribute("aria-label")||[...(e.labels||[])].map(l=>l.textContent).join(" ")||((e.tagName==="BUTTON"||e.tagName==="A"||e.tagName==="SUMMARY")?e.innerText:"")||e.getAttribute("title")||(e.type==="button"||e.type==="submit"?e.value:"")||"").trim();};
  const selector="button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[tabindex]";
  const all=[...document.querySelectorAll(selector)],controls=all.filter(e=>visible(e)&&!e.disabled&&e.tabIndex>=0);
  const candidates=[];
  const desc=e=>({tag:e.tagName.toLowerCase(),id:e.id.slice(0,100),type:e.getAttribute("type")||"",role:e.getAttribute("role")||""});
  for(const e of controls){
   const r=e.getBoundingClientRect(),s=getComputedStyle(e);
   if(!label(e))candidates.push({...desc(e),kind:"accessible-name-review",domIndex:all.indexOf(e)});
   if(r.width<24||r.height<24){
    const group=e.closest("label");const g=group?.getBoundingClientRect();
    if(!g||g.width<24||g.height<24)candidates.push({...desc(e),kind:"target-size-review",width:Math.round(r.width),height:Math.round(r.height)});
   }
   if(s.display==="none")candidates.push({...desc(e),kind:"hidden-control-review"});
  }
  return {controls:controls.length,viewport:innerWidth,scroll:document.documentElement.scrollWidth,headings:[...document.querySelectorAll("h1,h2,h3")].filter(visible).length,candidates:candidates.slice(0,80),candidateCount:candidates.length};
 });
 // Inspect the actual accessibility tree for flagged shell buttons only,
 // on a fixed fictional installed context. This is a diagnostic, not a
 // replacement for screen-reader or human review.
 if(tabs.includes(route)){
  const controls=p.locator("button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[tabindex]");
  for(const c of findings.candidates.filter(x=>x.kind==="accessible-name-review"&&x.tag==="button")){
   const target=controls.nth(c.domIndex);
   try{
    const info=await target.evaluate(e=>({tag:e.tagName.toLowerCase(),type:e.getAttribute("type")||"",text:e.textContent.trim().slice(0,160),aria:e.getAttribute("aria-label"),title:e.getAttribute("title"),inDetails:!!e.closest("details:not([open])"),disabled:e.disabled,visible:e.getClientRects().length>0}));
    if(info.tag!==c.tag||info.type!==c.type||info.disabled||!info.visible){shellNameReview.push({engine,route,width,status:"changed-before-review"});continue;}
    const snapshot=(await target.ariaSnapshot({timeout:2000})).slice(0,500);
    shellNameReview.push({engine,route,width,status:"reviewed",info,snapshot});
   }catch{shellNameReview.push({engine,route,width,status:"unresolved"});}
  }
 }
 observations.push({engine,route,width,...findings});
}
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch(),ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"}),p=await ctx.newPage();
 try{
  await server.install(p);const before=await snap(p),cache=await server.cacheFingerprint(p);
  await ctx.setOffline(true);server.disconnect(true);
  for(const width of [320,390,768,1200]){
   await p.setViewportSize({width,height:844});
   for(const tab of tabs){
    await homeReady(p);
    const button=tab==="Today"?p.getByRole("button",{name:"View today",exact:true}):tab==="Progress"?p.getByRole("button",{name:"View my progress",exact:true}):p.locator('button[data-tab="'+tab+'"]');await button.waitFor();
    await button.focus();
    const targetFocused=await button.evaluate(async e=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const a=document.activeElement;return {ok:a===e,active:a?.tagName||"",activeId:a?.id||"",activeTab:a?.getAttribute("data-tab")||"",busy:document.getElementById("screen")?.getAttribute("aria-busy")||""};});
    assert(targetFocused.ok,engine+" "+tab+" "+width+" focus "+JSON.stringify(targetFocused));
    const focus=await button.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {width:r.width,height:r.height,outline:s.outlineStyle,shadow:s.boxShadow};});
    assert(focus.width>0&&focus.height>0,engine+" "+tab+" focused target visible");
    await p.keyboard.press("Enter");
    await ready(p,tab);
    // Existing shell intentionally focuses the main content after navigation.
    await p.waitForFunction(()=>document.activeElement===document.getElementById("screen"),{},{timeout:10000});
    assert.equal(new URL(p.url()).hash,"#"+tab.toLowerCase());keyboardChecks++;
    // Only the newly reviewed shell candidate contains this opt-in style.
    if(await p.locator('#bfit-download-target-review').count()){
     const links=p.locator('aside[aria-label="Offline downloads"] a');
     assert.equal(await links.count(),2);
     for(const link of await links.all()){
      const box=await link.boundingBox();assert(box&&box.height>=44&&box.width>=24,engine+" "+tab+" "+width+" download action size");
      downloadTargetChecks++;
     }
    }
    await measure(p,engine,tab,width);
    const expected=tab==="Today"||tab==="Train"?"Save training choice":tab==="More"?"Check how your browser saves records":null;
    if(expected){
     const target=p.getByRole("button",{name:expected,exact:true,includeHidden:true});
     assert.equal(await target.count(),1,engine+" "+tab+" expanded button");
     const details=target.locator("xpath=ancestor::details");
     const opened=[];
     for(let i=await details.count()-1;i>=0;i--){
      const d=details.nth(i);
      if(await d.getAttribute("open")===null){
       const summary=d.locator(":scope > summary").first();
       await summary.focus();
       assert(await summary.evaluate(e=>document.activeElement===e));
       await p.keyboard.press("Enter");
       await p.waitForFunction(e=>e.open,await d.elementHandle());
       opened.push(d);
      }
     }
     const visibleTarget=p.getByRole("button",{name:expected,exact:true});
     assert.equal(await visibleTarget.count(),1);
     assert(await visibleTarget.isVisible());
     const aria=await visibleTarget.ariaSnapshot();
     assert(aria.includes(expected),engine+" "+tab+" expanded accessible name");
     await visibleTarget.focus();
     assert(await visibleTarget.evaluate(e=>document.activeElement===e),engine+" "+tab+" expanded focus");
     // Do not submit training choice or change any workout records.
     for(const d of opened.reverse()){
      const summary=d.locator(":scope > summary").first();
      await summary.focus();await p.keyboard.press("Enter");
      await p.waitForFunction(e=>!e.open,await d.elementHandle());
     }
     assert.equal(await p.getByRole("button",{name:expected,exact:true}).count(),0);
     expandedChecks.push({engine,tab,width,name:expected,keyboardExpanded:true,focus:true,collapsedHidden:true});
    }
   }
   // A bounded forward Tab/Shift+Tab traversal of actual Home controls.
   await homeReady(p);const home=p.locator('button[data-tab="Home"]');await home.focus();assert(await home.evaluate(e=>document.activeElement===e),engine+" Home traversal starts at actual focus");
   for(let i=0;i<6;i++){await p.keyboard.press("Tab");const f=await p.evaluate(()=>({tag:document.activeElement?.tagName,visible:!!document.activeElement?.getClientRects().length}));assert(f.tag&&f.visible,engine+" forward focus visible");keyboardChecks++;}
   await p.keyboard.press("Shift+Tab");assert(await p.evaluate(()=>!!document.activeElement?.getClientRects().length));keyboardChecks++;
  }
  assert.deepEqual(await snap(p),before,"shell keyboard navigation must preserve native records");
  for(const width of [320,390,1200]){
   await p.setViewportSize({width,height:844});
   for(const [title,path] of routes){
    await p.goto(base+path);await p.waitForFunction(()=>document.body.innerText.trim().length>100);
    // Do not count a blank/loading route as evidence of accessible content.
    // Bounded wait for a visible heading and at least one visible control.
    // Record unresolved readiness separately instead of silently ignoring it.
    try{await p.waitForFunction(()=>{
     const visible=e=>{
   if(!e.getClientRects().length||getComputedStyle(e).visibility==="hidden"||e.closest("[hidden],[inert],[aria-hidden=true]"))return false;
   // In a closed details only the first direct summary (and its content)
   // is rendered/accessibly exposed; DOM rects alone are insufficient.
   for(let d=e.closest("details:not([open])");d;d=d.parentElement?.closest("details:not([open])")){
    const summary=[...d.children].find(x=>x.tagName==="SUMMARY");
    if(e!==d&&(!summary||!summary.contains(e)))return false;
   }
   return true;
  };
     return [...document.querySelectorAll("h1,h2,h3")].some(visible)&&[...document.querySelectorAll("a[href],button,input,summary,select,textarea")].some(visible);
    },null,{timeout:3000});readiness.push({engine,route:title,width,ready:true});}
    catch{readiness.push({engine,route:title,width,ready:false});}
    await measure(p,engine,title,width);
   }
  }
  assert.deepEqual(await server.cacheFingerprint(p),cache);
 }finally{await ctx.setOffline(false);server.disconnect(false);await ctx.close();await browser.close();}
}}finally{await server.close();}
const findings=observations.filter(x=>x.candidateCount||x.scroll>x.viewport+2||!x.headings);
console.log(JSON.stringify({audit:"installed-shell-accessible-name-review",observations:shellNameReview,releaseAdmission:false}));
console.log(JSON.stringify({audit:"installed-keyboard-and-responsive-review",keyboardChecks,downloadTargetChecks,expandedShellChecks:expandedChecks.length,routeReadinessFailures:readiness.filter(x=>!x.ready),screens:observations.length,engines:3,findings:findings.length,observations:findings,scope:"bounded keyboard behavior and heuristic name/target/overflow review; not WCAG certification; manual review required",releaseAdmission:false}));
