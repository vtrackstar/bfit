import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",url=base+"/app-assembled/app/index.html";
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:640},reducedMotion:"reduce"});
  const p=await ctx.newPage(),errors=[],outside=[];p.on("pageerror",e=>errors.push(String(e)));
  await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base+"/app-assembled/")){outside.push(u);return r.abort();}return r.continue();});
  const btn=n=>p.getByRole("button",{name:n,exact:true}),heading=n=>p.getByRole("heading",{name:n,exact:true});
  const t0=Date.now();await p.goto(url);await heading("Start on this device").waitFor();const coldMs=Date.now()-t0;
  check(await p.locator('nav[aria-label="App navigation"] [aria-current=page]').count()===1,engine+" single current destination");
  await p.keyboard.press("Tab");check(await p.evaluate(()=>document.activeElement?.textContent==="Skip to main content"),engine+" skip link first");
  await p.keyboard.press("Enter");check(await p.evaluate(()=>document.activeElement?.id==="screen"),engine+" skip reaches main");
  await btn("Learn").click();await p.getByRole("link",{name:"Read Mobility",exact:true}).waitFor();
  check(p.url().endsWith("#learn"),engine+" learn location");
  check(await p.evaluate(()=>document.activeElement?.id==="screen"),engine+" navigation focuses finished view");
  await btn("More").click();await heading("More").waitFor();
  check(await p.getByText("More record options",{exact:true}).isVisible(),engine+" secondary disclosure");
  check(!await btn("Check browser storage").isVisible(),engine+" advanced control not in initial flow");
  await p.getByText("More record options",{exact:true}).click();
  check(await btn("Check browser storage").isVisible(),engine+" advanced control reachable");
  await p.goBack();await heading("Learn").waitFor();await p.getByRole("link",{name:"Read Mobility",exact:true}).waitFor();
  check(p.url().endsWith("#learn"),engine+" back restores selected view");
  await p.goForward();await heading("More").waitFor();check(p.url().endsWith("#more"),engine+" forward restores selected view");
  await p.reload();await heading("More").waitFor();check(await btn("More").getAttribute("aria-current")==="page",engine+" reload selected route");
  for(const viewport of [{width:320,height:640},{width:390,height:844},{width:640,height:320},{width:1280,height:800}]){
   await p.setViewportSize(viewport);
   check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+" reflow "+JSON.stringify(viewport));
   check(await p.evaluate(()=>[...document.querySelectorAll("nav button,.action")].filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().height>=44)),engine+" target height");
  }
  await p.setViewportSize({width:320,height:640});
  await btn("Today").click();await btn("Initialize fictional app records").waitFor();
  const setup=Date.now();await btn("Initialize fictional app records").click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();const setupMs=Date.now()-setup;
  const samples=[];for(let i=0;i<7;i++){const t=Date.now();await btn("Progress").click();await p.getByRole("heading",{name:"Confirmed training records",exact:true}).waitFor();samples.push(Date.now()-t);await btn("Today").click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();}
  samples.sort((a,b)=>a-b);
  const resources=await p.evaluate(()=>performance.getEntriesByType("resource").map(x=>({name:new URL(x.name).pathname,transfer:x.transferSize,encoded:x.encodedBodySize,duration:x.duration})));
  console.log("PRESENTATION-MEASURE "+JSON.stringify({engine,coldMs,setupMs,progressMedianMs:samples[3],progressMaxMs:samples[6],resources,scope:"headless loopback timing including test-driver overhead; not physical mobile performance"}));
  check(await p.locator("#status").getAttribute("aria-live")==="polite",engine+" status announcement");
  check(await p.locator("#screen").getAttribute("aria-busy")===null,engine+" loading state resolved");
  check(outside.length===0,engine+" no external requests "+outside.join(";"));
  check(errors.length===0,engine+" no runtime errors "+errors.join(";"));
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"presentation diagnostic only",releaseAdmission:false}));
