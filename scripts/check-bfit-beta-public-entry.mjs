// Actual public beta shell: read-only browsing and isolated fresh test records.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
const url="https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html",origin=new URL(url).origin;
const browser=await chromium.launch();let checks=0;
try{
 for(const width of [320,390,768,1366]){
  const c=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block"});const p=await c.newPage(),outbound=[];
  p.on("request",r=>{if(r.method()!=="GET"&&r.method()!=="HEAD")outbound.push(r.method()+" "+r.url());if(r.url().startsWith("https:")&&new URL(r.url()).origin!==origin)outbound.push(r.url());});
  assert.equal((await p.goto(url)).status(),200);
  const choice=p.getByLabel("I have no known previous BFit training records to move or recover. This is a fresh start.",{exact:true});
  const start=p.getByRole("button",{name:"Start saving workouts on this device",exact:true});
  await start.waitFor();assert(await start.isDisabled());assert(await choice.isVisible());
  const audit=async label=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),label+" horizontal overflow "+width);
   const a=await new AxeBuilder({page:p}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
   console.log("BETA SHELL AXE",JSON.stringify({width,label,violations:a.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))}));
   assert.equal(a.violations.filter(v=>v.impact==="critical"||v.impact==="serious").length,0,label+" serious accessibility finding");
  };
  await audit("fresh setup");await choice.check();await start.click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await audit("Today");
  await p.getByRole("button",{name:"Learn",exact:true}).click();
  const link=p.getByRole("link",{name:/^Read /}).first();await link.waitFor();const href=await link.getAttribute("href");assert(href);
  assert(await p.getByText("This first release requires an internet connection.",{exact:true}).isVisible());await audit("Learn");
  await p.getByRole("button",{name:"More",exact:true}).click();
  await p.getByText("Your workout history stays in this browser. Clearing browser data or switching devices can remove access. No automatic upload.",{exact:true}).waitFor();
  assert(await p.getByRole("button",{name:"Download a copy of your saved records",exact:true}).isVisible());
  await audit("More");
  assert.deepEqual(outbound,[],"Unexpected external network or write while using shell");
  await c.close();checks++;
 }
 const r=await fetch("https://vtrackstar.github.io/bfit/",{redirect:"follow"});assert.equal(r.status,200);const body=await r.text();assert(body.includes('id="connect"')&&body.includes("https://www.instagram.com/_trainwithbfit/"));
 console.log("BETA PUBLIC ENTRY",JSON.stringify({viewports:checks,supportAnchor:true,localRecordDisclosure:true,noExternalOrWriteRequestsInShell:true,automatedAccessibility:"no serious or critical shell findings",physicalDevice:false,humanParticipant:false}));
}finally{await browser.close();}
