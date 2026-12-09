// Actual installed guest UX and symptom-stop checks. Fictional inputs only.
// This is a bounded behavioral audit, not independent medical review.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {startInstalledConsentServer} from "./installed-consent-server.mjs";
const server=await startInstalledConsentServer(),base=server.base;
const routes=[
 ["Push-Up","milestones/first-push-up/index.html#setup"],["Pull-Up","milestones/first-pull-up/index.html#setup"],
 ["Pistol Squat","milestones/first-pistol-squat/index.html#assessment"],["5K","milestones/first-5k/index.html"],
 ["Glutes","guides/build-your-glutes/index.html"],["Mobility","guides/build-your-mobility/index.html"],
 ["Conditioning","guides/build-your-conditioning/index.html"],["Keep Moving","guides/50-plus/progress/index.html"],
 ["Weekend Warrior","guides/weekend-warrior/index.html"]
];
const tabs=["Home","Today","Train","Progress","Learn","More"];
let checks=0;
const ck=(v,m)=>{assert(v,m);checks++;};
const snap=p=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
const visibleText=p=>p.locator("body").innerText();
try{for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const c=await browser.newContext({viewport:{width:390,height:844}}),p=await c.newPage();
  try{
   await server.install(p);const before=await snap(p);
   for(const tab of tabs){
    await p.goto(base+"app/index.html#"+tab.toLowerCase());
    await p.waitForFunction(t=>{
     const screen=document.getElementById("screen"),heading=screen?.querySelector("h1")?.textContent?.trim()||"";
     return location.hash==="#"+t.toLowerCase()&&screen&&!screen.hasAttribute("aria-busy")&&(t==="Home"?/^Welcome (?:back )?to BFit$/.test(heading):heading===t);
    },tab,{timeout:10000});
    const copy=await visibleText(p);
    ck(!/\b(?:fictional|synthetic|fixture-native|quarantined)\b/i.test(copy),name+" "+tab+" user-facing terminology");
    ck(await p.locator("body").evaluate(e=>e.scrollWidth<=document.documentElement.clientWidth+2),name+" "+tab+" no horizontal overflow");
   }
   ck(JSON.stringify(await snap(p))===JSON.stringify(before),name+" navigation cannot change authority");
   for(const [title,path] of routes){
    await p.goto(base+path);
    // A native controller loads asynchronously. Body copy alone can be
    // present in the shell before the real instructional view is mounted.
    const heading=p.locator("h1,h2").filter({visible:true}).first();
    await heading.waitFor({state:"visible",timeout:15000});
    if(title==="Push-Up"||title==="Pull-Up")await p.waitForFunction(()=>window.bfitSnapshotRuntime?.current?.safety?.ok===true);
    await p.waitForFunction(()=>document.body.innerText.trim().length>100);
    const text=await visibleText(p);
    ck(!/\b(?:fictional|synthetic|fixture-native|quarantined)\b/i.test(text),name+" "+title+" user-facing terminology");
    ck(await p.locator("body").evaluate(e=>e.scrollWidth<=document.documentElement.clientWidth+2),name+" "+title+" mobile width");
    ck(await p.locator("h1,h2").filter({visible:true}).count()>0,name+" "+title+" visible section heading");
   }
  }finally{await c.close();}
  for(const [title,path,key,answer] of [["Push-Up",routes[0][1],"bfit-first-pushup-v1","yes"],["Pull-Up",routes[1][1],"bfit-first-pullup-v1","unsure"]]){
   const c=await browser.newContext({viewport:{width:390,height:844}}),p=await c.newPage();
   try{
    await server.install(p);const cache=await server.cacheFingerprint(p);
    await c.setOffline(true);server.disconnect(true);
    await p.goto(base+path);
    if(title==="Push-Up")await p.locator("#pain").selectOption(answer);
    else {
     // Equipment selection reveals the remaining setup questions. Never
     // force-click a hidden symptom field or bypass real user navigation.
     await p.locator('#setup [name="method"][value="machine"]').check();
     await p.locator("#setting").fill("70 lb assistance");
     await p.locator('#setup [name="mode"][value="solo"]').check();
     await p.locator('#setup [name="days"][value="2"]').check();
     await p.locator('#setup [name="pain"][value="'+answer+'"]').check();
    }
    await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
    await p.waitForFunction(()=>window.bfitSnapshotRuntime?.current?.safety?.blocked===true);
    const guide=title==="Push-Up"?"first-push-up":"first-pull-up";
    const safety=await p.evaluate(()=>window.bfitSnapshotRuntime.current.safety);
    ck(safety.ok&&safety.active.some(h=>h.source===guide),name+" "+title+" originating safety hold");
    const region=p.getByRole("group",{name:"Review your recorded safety concern",exact:true});await region.waitFor();
    const copy=await region.innerText();
    ck(/stop the affected exercise now/i.test(copy)&&/qualified healthcare professional/i.test(copy)&&/unfinished practice does not count/i.test(copy)&&/emergency care/i.test(copy),name+" "+title+" native safety instructions");
    const confirmation=region.getByRole("checkbox",{name:"I have reviewed the safety guidance.",exact:true});await confirmation.check();
    ck(await confirmation.isChecked(),name+" "+title+" explicit review");
    // Reviewing guidance alone must not remove the hold, even if the user
    // tries the return action before meeting the required conditions.
    const returnButton=region.getByRole("button",{name:"Record return and reassess",exact:true});
    if(await returnButton.isEnabled())await returnButton.click();
    await p.waitForFunction(()=>window.bfitSnapshotRuntime?.current?.safety?.blocked===true);
    const stopped=await snap(p);
    await p.reload();await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
    await p.waitForFunction(()=>window.bfitSnapshotRuntime?.current?.safety?.blocked===true);
    const after=await snap(p),raw=after.snapshot.rows.find(([a])=>a===key)?.[1];
    ck(!raw||JSON.parse(raw).history.length===0,name+" "+title+" no false completion");
    ck(JSON.stringify(stopped.snapshot.rows)===JSON.stringify(after.snapshot.rows),name+" "+title+" durable safety records unchanged");
    ck(!await p.getByRole("button",{name:"Save session",exact:true}).isVisible(),name+" "+title+" no active workout save");
    ck(JSON.stringify(await server.cacheFingerprint(p))===JSON.stringify(cache),name+" "+title+" cache unchanged");
   }finally{await c.setOffline(false);server.disconnect(false);await c.close();}
  }
 }finally{await browser.close();}
}}finally{await server.close();}
console.log(JSON.stringify({audit:"installed-beginner-safety-language",checks,engines:3,trainingRoutes:9,tabs:6,symptomJourneys:6,scope:"bounded actual guest UI checks; no medical efficacy or full accessibility certification",releaseAdmission:false}));
