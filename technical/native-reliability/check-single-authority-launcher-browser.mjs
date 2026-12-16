import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root="single-authority-launcher-preview",origin="https://vtrackstar.github.io",base=origin+"/bfit/app/";
const html=readFileSync(root+"/index.html","utf8"),css=readFileSync(root+"/style.css","utf8"),manifest=JSON.parse(readFileSync(root+"/candidate.json","utf8"));
assert.equal(manifest.releaseAdmission,false);assert.equal(manifest.requiresOwnerScopeApproval,true);
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:700}});
  const requests=[];
  await ctx.route("**/*",r=>{const u=r.request().url();requests.push(u);if(u===base+"index.html")return r.fulfill({contentType:"text/html",body:html});if(u===base+"style.css")return r.fulfill({contentType:"text/css",body:css});return r.abort();});
  const p=await ctx.newPage();
  await p.addInitScript(()=>{localStorage.setItem("bfit-first-pushup-v1","synthetic-original");window.before=JSON.stringify(Object.entries(localStorage));window.opens=0;const original=indexedDB.open.bind(indexedDB);indexedDB.open=(...a)=>{window.opens++;return original(...a);};});
  await p.goto(base+"index.html");
  ck(await p.getByRole("heading",{name:"Your training",exact:true}).count()===1,name+" entry");
  ck(await p.locator("script,form,iframe").count()===0,name+" no secondary writer");
  for(const [label,slug] of [["Your First Push-Up","first-push-up"],["Your First Pull-Up","first-pull-up"],["Your First Pistol Squat","first-pistol-squat"],["Your First 5K","first-5k"]]){
   const link=p.getByRole("link",{name:new RegExp("^"+label)});
   ck(await link.getAttribute("href")==="/bfit/milestones/"+slug+"/index.html",name+" exact canonical route "+slug);
   await link.focus();ck(await link.evaluate(e=>document.activeElement===e),name+" keyboard focus");
  }
  ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" narrow layout");
  ck(await p.evaluate(()=>window.opens===0&&JSON.stringify(Object.entries(localStorage))===window.before),name+" existing record unchanged");
  ck(requests.every(u=>u.startsWith(base)),name+" no external requests before navigation");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"navigation-only candidate; no migration or production approval",releaseAdmission:false}));assert.equal(checks,39);
