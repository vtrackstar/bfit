// Report-only baseline. Real sealed private app; no production records.
// Automated axe findings and layout observations are not WCAG conformance.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {chromium,firefox,webkit} from "playwright";
const require=createRequire(import.meta.url),axePath=require.resolve("axe-core/axe.min.js");
const root="consolidated-app-audit",base="https://vtrackstar.github.io/bfit/app-rehearsal/",raw=readFileSync(root+"/app/package-inventory.json"),inventory=JSON.parse(raw);
const sha=b=>createHash("sha256").update(b).digest("hex");
assert.equal(inventory.releaseAdmission,false);
const paths=new Map(inventory.entries.map(e=>[e.path,e]));
const bytes=new Map();for(const [path,e] of paths){const b=readFileSync(join(root,path));assert.equal(sha(b),e.sha256,path);bytes.set(path,b);}
const names=["Build Your Glutes","Build Your Mobility","Build Your Conditioning","Keep Moving 50+","Weekend Warrior","Your First Push-Up","Your First Pull-Up","Your First Pistol Squat","Your First 5K"];
const cases=[["chromium",chromium,320],["chromium",chromium,390],["chromium",chromium,1366],["firefox",firefox,320],["webkit",webkit,320]];
const results=[],errors=[],out="pass4-accessibility-evidence";mkdirSync(out,{recursive:true});
const tags=["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"];
for(const [engine,type,width] of cases){
 const browser=await type.launch();try{
 const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:"reduce",timezoneId:"America/New_York"});
 await ctx.route("**/*",route=>{const u=new URL(route.request().url());if(!u.href.startsWith(base))return route.abort();const path=u.pathname.slice(new URL(base).pathname.length);if(!bytes.has(path))return route.abort();return route.fulfill({contentType:path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream",body:bytes.get(path)});});
 const p=await ctx.newPage();p.on("pageerror",e=>errors.push({engine,width,url:p.url(),error:e.message}));
 const tab=name=>p.getByRole("button",{name,exact:true});
 const goTrain=async()=>{await p.goto(base+"app/index.html#train");await p.getByRole("heading",{name:"What would you like to work on?"}).waitFor();};
 const scan=async(label)=>{
  await p.waitForLoadState("networkidle");
  await p.addScriptTag({path:axePath});
  const audit=await p.evaluate(async tags=>{const a=await axe.run(document,{runOnly:{type:"tag",values:tags},resultTypes:["violations","incomplete","passes"]});
   const summarize=xs=>xs.map(x=>({id:x.id,impact:x.impact,help:x.help,helpUrl:x.helpUrl,nodes:x.nodes.map(n=>({target:n.target,summary:n.failureSummary??null}))}));
   return {version:a.testEngine.version,violations:summarize(a.violations),manualReview:summarize(a.incomplete),passedRules:a.passes.length};
  },tags);
  const layout=await p.evaluate(()=>{
   const visible=e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return s.visibility!=="hidden"&&s.display!=="none"&&b.width>0&&b.height>0&&!e.closest("[hidden],[inert]");};
   const controls=[...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,[role=button],[tabindex]")].filter(e=>visible(e)&&!e.disabled&&e.tabIndex>=0);
   const label=e=>({tag:e.tagName,id:e.id||null,text:(e.getAttribute("aria-label")||e.innerText||e.labels?.[0]?.innerText||"").trim().slice(0,100)});
   const small=controls.flatMap(e=>{const b=e.getBoundingClientRect();return b.width<24||b.height<24?[{...label(e),width:Math.round(b.width),height:Math.round(b.height),inline:e.tagName==="A"&&getComputedStyle(e).display==="inline"}]:[]});
   const labelTargets=controls.filter(e=>e.matches('input[type=checkbox],input[type=radio]')).map(e=>{const labels=[...(e.labels||[])].filter(visible),bounds=labels.map(l=>{const b=l.getBoundingClientRect();return {width:Math.round(b.width),height:Math.round(b.height)};});return {...label(e),inputWidth:Math.round(e.getBoundingClientRect().width),inputHeight:Math.round(e.getBoundingClientRect().height),labels:bounds};});
   return {labelTargets,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,headings:[...document.querySelectorAll("h1,h2,h3")].filter(visible).map(x=>({level:x.tagName,text:x.innerText.trim().slice(0,140)})),visibleControls:controls.length,smallTargets:small,positiveTabIndex:controls.filter(e=>e.tabIndex>0).map(label),bodyWords:document.body.innerText.trim().split(/\s+/).length};
  });
  // Focus samples are observations, not a full keyboard trap/focus-obscuration test.
  await p.evaluate(()=>document.activeElement?.blur());const focus=[];
  for(let i=0;i<12;i++){await p.keyboard.press("Tab");focus.push(await p.evaluate(()=>{const e=document.activeElement;if(!e)return null;const b=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,id:e.id||null,text:(e.getAttribute("aria-label")||e.innerText||e.labels?.[0]?.innerText||"").trim().slice(0,100),inViewport:b.bottom>0&&b.top<innerHeight&&b.right>0&&b.left<innerWidth,outline:s.outlineStyle+" "+s.outlineWidth};}));}
  const key=engine+"-"+width+"-"+label.replace(/[^a-z0-9]+/gi,"-").toLowerCase();
  await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:join(out,key+".png"),animations:"disabled"});
  const entry={engine,width,label,url:p.url(),layout,audit,focus};results.push(entry);
  console.log("PASS4-SCAN "+JSON.stringify({engine,width,label,overflow:layout.overflow,controls:layout.visibleControls,smallTargets:layout.smallTargets.length,violations:audit.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length,targets:v.nodes.map(n=>({target:n.target,summary:n.summary}))})),manualReview:audit.manualReview.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),smallTargetDetails:layout.smallTargets,labelTargets:layout.labelTargets}));
 };
 await p.goto(base+"app/index.html");await tab("Start saving workouts on this device").waitFor();await scan("First visit");
 await tab("Learn").click();await p.getByRole("heading",{name:"Learn",exact:true}).waitFor();await p.getByRole("link",{name:"Manage offline reading",exact:true}).waitFor();await scan("Learn");
 await tab("Today").click();await tab("Start saving workouts on this device").click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
 await goTrain();await scan("Train");
 for(const name of names){await goTrain();const link=p.getByRole("link",{name:"Open "+name,exact:true});await link.click();await p.waitForLoadState("networkidle");if(name.startsWith("Build")||name==="Keep Moving 50+"||name==="Weekend Warrior")await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();await scan(name);
 const expected={"Build Your Glutes":"training-setup","Build Your Mobility":"setup","Build Your Conditioning":"plan","Keep Moving 50+":"start","Weekend Warrior":"training-setup","Your First 5K":"startHere"}[name];
 if(expected){
  const next=p.getByRole("complementary",{name:"Find your next step"}).getByRole("link");
  assert.equal(await next.getAttribute("href"),"#"+expected);
  const box=await next.boundingBox();assert(box&&box.height>=44,engine+" "+name+" starting path touch target");
  await next.focus();await p.keyboard.press("Enter");await p.waitForFunction(target=>location.hash==="#"+target,expected);
  assert.equal(await p.locator("[id="+JSON.stringify(expected)+"]").count(),1);
  console.log("PASS4-STARTING-PATH "+JSON.stringify({engine,width,name,target:expected,keyboard:true}));
 }
 }
 await p.goto(base+"app/index.html#progress");await p.getByRole("heading",{name:"Your saved training"}).waitFor();await scan("Progress");
 await tab("More").click();await p.getByRole("button",{name:"Download a copy of your saved records",exact:true}).waitFor();await scan("More");
 await p.getByRole("link",{name:"Review safety records",exact:true}).click();await p.getByRole("status").filter({hasText:"No active concern recorded for this guide"}).waitFor();await scan("Safety records");
 await p.goto(base+"app/index.html");await tab("More").click();await p.getByRole("link",{name:"Review existing training records",exact:true}).click();await p.getByRole("heading",{name:"Review existing training"}).waitFor();await scan("Existing records");
 await ctx.close();
 }finally{await browser.close();writeFileSync(join(out,"report.json"),JSON.stringify({inventorySha256:sha(raw),scope:"report-only automated baseline; no human/device conformance or release",results,errors,releaseAdmission:false},null,2));}
}
assert.equal(results.length,cases.length*16);assert.equal(errors.length,0,JSON.stringify(errors));
const counts={screens:results.length,overflowScreens:results.filter(x=>x.layout.overflow).length,violationScreens:results.filter(x=>x.audit.violations.length).length,criticalNodes:results.flatMap(x=>x.audit.violations).filter(x=>x.impact==="critical").reduce((n,x)=>n+x.nodes.length,0)};
console.log("PASS4-BASELINE "+JSON.stringify({...counts,reportOnly:true,releaseAdmission:false}));
