import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
const root=new URL("./",import.meta.url);
const base="https://bfit-auth-test.example.invalid";
const issuer="https://plymigufepnnlzgybpuh.supabase.co/auth/v1";
const pageName="browser-auth-qualification";
const files=new Map([
 ["/"+pageName+".html","text/html"],["/"+pageName+".css","text/css"],
 ["/"+pageName+".mjs","text/javascript"],["/"+pageName+"-ui.mjs","text/javascript"]
]);
const csp="default-src 'none'; script-src 'self'; style-src 'self'; connect-src "+new URL(issuer).origin+"; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const email="fictional@example.invalid",password="fixture-password-only",key="sb_publishable_fixture123456789";
const user={id:"fictional-account",is_anonymous:false,email_confirmed_at:"2026-12-09T00:00:00Z"};
const access="fixture.access.token.123456",refresh="fixture_refresh_123456";
const widths=[320,390,768,1280];let total=0;
function check(value,message){assert(value,message);total++;}
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
 for(const width of widths){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block"});
  const page=await context.newPage();let calls=[];let blocked=[];let errors=[];let mode="success";
  page.on("pageerror",e=>errors.push(e.message));
  await context.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.origin===base&&files.has(url.pathname)){
    return route.fulfill({status:200,contentType:files.get(url.pathname),body:readFileSync(new URL(url.pathname.slice(1),root)),headers:{"content-security-policy":csp,"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
   }
   if(url.href.startsWith(issuer+"/")){
    const headers={"access-control-allow-origin":base,"access-control-allow-headers":"apikey,authorization,content-type","access-control-allow-methods":"GET,POST,OPTIONS","cache-control":"no-store"};
    if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
    const suffix=url.href.slice(issuer.length);
    const auth=route.request().headers().authorization;
    calls.push({suffix,method:route.request().method(),auth});
    let status=400,data={};
    if(suffix==="/user"){status=auth?200:401;data=auth?user:{};}
    if(suffix==="/token?grant_type=password"){status=200;data={access_token:access,refresh_token:refresh,token_type:"bearer",user};}
    if(suffix==="/logout?scope=local"){status=mode==="uncertain"?503:204;}
    if(suffix==="/token?grant_type=refresh_token")status=400;
    return route.fulfill({status,headers,contentType:"application/json",body:status===204?undefined:JSON.stringify(data)});
   }
   if(url.origin!==base)blocked.push(url.origin);return route.abort();
  });
  try{
   const response=await page.goto(base+"/"+pageName+".html");
   await page.getByRole("button",{name:"Run account test"}).waitFor();
   await page.waitForFunction(()=>!document.querySelector("#run").disabled);
   check(response.headers()["cache-control"]==="no-store",name+" no-store");
   check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" "+width+" no overflow");
   check(await page.getByLabel("Test account email").count()===1,"email label");
   check(await page.getByLabel("Test account password").count()===1,"password label");
   check(await page.getByLabel("Sandbox publishable key").count()===1,"key label");
   check(await page.evaluate(()=>["key","email","password","run"].every(id=>document.getElementById(id).getBoundingClientRect().height>=48)),"touch targets");
   await page.keyboard.press("Tab");check(await page.evaluate(()=>document.activeElement.id==="key"),"first focus");
   check(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle!=="none"),"visible focus");
   await page.keyboard.press("Tab");check(await page.evaluate(()=>document.activeElement.id==="email"),"second focus");
   await page.keyboard.press("Tab");check(await page.evaluate(()=>document.activeElement.id==="password"),"third focus");
   await page.keyboard.press("Tab");check(await page.evaluate(()=>document.activeElement.id==="confirm"),"confirmation focus");
   await page.keyboard.press("Tab");check(await page.evaluate(()=>document.activeElement.id==="run"),"submit focus");
   await page.evaluate(readFileSync(require.resolve("axe-core/axe.min.js"),"utf8"));
   const audit=await page.evaluate(async()=>await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}));
   check(audit.violations.length===0,JSON.stringify(audit.violations.map(v=>({id:v.id,impact:v.impact}))));
   check(calls.length===0,"no requests before consent");
   const fill=async()=>{await page.locator("#key").fill(key);await page.locator("#email").fill(email);await page.locator("#password").fill(password);await page.locator("#confirm").check();};
   await fill();await page.locator("#run").click();
   await page.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Account test passed"));
   check(await page.locator("#results li").count()===5,"five results");
   check((await page.locator("#results").innerText()).split("Passed").length===6,"five passes");
   check(calls.length===5,"exact five provider requests");
   check(await page.evaluate(()=>["key","email","password"].every(id=>!document.getElementById(id).value)&&!document.getElementById("confirm").checked),"cleared fields");
   check(!(await page.locator("body").innerText()).includes(password),"no password displayed");
   check(await page.evaluate(()=>localStorage.length===0&&sessionStorage.length===0),"no web storage");
   check((await context.cookies()).length===0,"no cookies");
   mode="uncertain";calls=[];await fill();await page.locator("#run").click();
   await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Check sandbox sessions"));
   check(await page.locator("#run").isDisabled(),"uncertain session prevents rerun");
   check(calls.length===4,"no refresh after failed logout");
   check(blocked.length===0,"no unexpected external requests");
   check(errors.length===0,JSON.stringify(errors));
   console.log(name,width,"passed");
  }finally{await context.close();}
 }
 }finally{await browser.close();}
}
console.log(JSON.stringify({assertions:total,engines:3,widths:4,fictionalRequests:true,liveAuth:false,releaseAdmission:false}));
