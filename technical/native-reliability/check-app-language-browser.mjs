// Actual sealed copy candidate, intercepted HTTPS only. No hosted writes.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root="language-copy-candidate",origin="https://bfit-app.trainwithbfit.workers.dev",base=origin+"/bfit/app/";
const manifest=JSON.parse(readFileSync(root+"/app/package-inventory.json")),files=new Map(manifest.entries.map(e=>[e.path,readFileSync(root+"/"+e.path)]));
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
  let blocked=0;
  await c.route("**/*",r=>{const url=r.request().url();if(!url.startsWith(base)){blocked++;return r.abort();}const p=new URL(url).pathname.slice("/bfit/app/".length),b=files.get(p);return b?r.fulfill({contentType:mime(p),body:b}):r.abort();});
  const p=await c.newPage();p.setDefaultTimeout(8000);
  await p.goto(base+"app/index.html");await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
  ck(await p.title()==="BFit App | Your training, your progress",name+" title");
  ck(await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).isDisabled(),name+" fresh start needs declaration");
  ck((await p.locator("main").innerText()).includes("Only start fresh"),name+" original-record warning");
  await p.getByRole("button",{name:"Learn",exact:true}).click();
  await p.getByRole("heading",{name:"Learn about your training",exact:true}).waitFor();
  ck((await p.locator("main").innerText()).includes("Reading does not start a workout"),name+" reading boundary");
  await p.getByRole("button",{name:"More",exact:true}).click();
  await p.getByRole("heading",{name:"Your saved workouts",exact:true}).waitFor();
  ck((await p.locator("main").innerText()).includes("file is not encrypted"),name+" privacy warning");
  ck((await p.locator("main").innerText()).includes("cannot restore them in this beta"),name+" no restore claim");
  await p.getByRole("link",{name:"Check a saved file (does not replace your records)",exact:true}).click();
  await p.getByRole("heading",{name:"Review a saved copy",exact:true}).waitFor();
  ck((await p.locator("main").innerText()).includes("does not upload or move your workouts"),name+" file check boundary");
  await p.locator("#record-file").setInputFiles({name:"fictional-invalid.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await p.locator("#check").click();await p.getByRole("status").filter({hasText:"This copy could not be verified"}).waitFor();
  ck((await p.getByRole("status").innerText()).includes("Keep your original file"),name+" invalid copy retains source");
  await p.goto(base+"app/safety-center.html");
  await p.getByRole("heading",{name:"Training safety records",exact:true}).waitFor();
  ck((await p.locator("main").innerText()).includes("does not tell you whether it is safe to return"),name+" safety non-clearance");
  for(const width of [320,390,768,1366]){
   await p.setViewportSize({width,height:844});
   ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" safety responsive "+width);
  }
  await p.goto(base+"app/index.html#today");
  ck(await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).isDisabled(),name+" reading and file checking did not initialize training");
  ck(blocked===0,name+" no external network during exercise");
  console.log(JSON.stringify({browser:name,scope:"copy candidate, intercepted assets, no production writes"}));await c.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"guest navigation, beginner wording, privacy, file rejection, safety and responsive checks",releaseAdmission:false}));
