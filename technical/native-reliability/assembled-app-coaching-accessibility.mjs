import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {readFileSync} from "node:fs";
const axe=readFileSync("node_modules/axe-core/axe.min.js","utf8"),base="http://127.0.0.1:8765";
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
const results=[];
for(const [engine,launcher] of Object.entries({chromium,firefox,webkit})){
 const browser=await launcher.launch();
 try{for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:844}}),p=await context.newPage(),errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(base+"/app-assembled/app/index.html");await p.getByRole("button",{name:"Initialize fictional app records"}).click();await p.getByRole("button",{name:"More",exact:true}).click();await p.getByRole("link",{name:"Open individual coaching preview",exact:true}).click();await p.getByRole("button",{name:"Preview selected check-in fields"}).waitFor();
  const read=()=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
  const initial=await read();
  async function scan(stage){
   await p.addScriptTag({content:axe});
   const audit=await p.evaluate(async()=>{const a=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}});return {violations:a.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),manual:a.incomplete.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))};});
   const geometry=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,small:[...document.querySelectorAll("button,input[type=checkbox],input[type=number]")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&(r.width<24||r.height<24)}).length}));
   t(audit.violations.length===0,engine+" "+width+" "+stage+" axe "+JSON.stringify(audit.violations));
   t(geometry.scroll<=width+1&&geometry.small===0,engine+" "+stage+" baseline geometry "+JSON.stringify(geometry));
   const style=await p.addStyleTag({content:"*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}"});
   t(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+" "+stage+" text spacing");await style.evaluate(e=>e.remove());
   const font=await p.addStyleTag({content:"html{font-size:200%!important} body,button,input,label,legend,p,small{font-size:1rem!important}"});
   t(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+" "+stage+" enlarged text");await font.evaluate(e=>e.remove());
   results.push({engine,width,stage,manual:audit.manual});
  }
  await scan("client");
  await p.getByLabel("Recorded sessions",{exact:true}).check();await p.getByRole("button",{name:"Preview selected check-in fields"}).click();await scan("check-in preview");
  t(await p.evaluate(()=>document.activeElement?.id==="checkin-preview"),"preview focus");
  await p.getByRole("button",{name:"Cancel sharing preview"}).click();t(await p.evaluate(()=>document.activeElement?.textContent==="Weekly check-in"),"cancel returns focus");
  t(JSON.stringify(initial)===JSON.stringify(await read()),"preview cancel no writes");
  await p.getByRole("button",{name:"Switch to fictional coach"}).click();await p.getByRole("heading",{name:"Coach workload"}).waitFor();await scan("coach");
  t(errors.length===0,"no page errors "+errors.join(";"));
  await context.close();
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,screens:results.length,manual:results.filter(r=>r.manual.length),scope:"automated synthetic coaching accessibility and reflow, not independent manual/device review",releaseAdmission:false}));
