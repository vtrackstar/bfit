// Browser integration of exact current public guest bytes and real owner pilot host.
// All provider authentication responses are fictional. Every browser request is
// intercepted; no network, actual login, customer records or provider mutations.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium,firefox,webkit} from "playwright";
import {createOwnerPilotHost} from "./customer-owner-pilot-host.mjs";
const origin="https://bfit-app.trainwithbfit.workers.dev",base="/bfit/app/",api="/bfit/api/customer-auth/";
const root=resolve("combined-guest-release2-source");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".woff2":"font/woff2"};
const flow="b".repeat(64),session="c".repeat(64);
const cookie=(name,value,age)=>"__Host-bfit-"+name+"="+value+"; Max-Age="+age+"; Path=/; Secure; HttpOnly; SameSite=Lax";
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",acceptDownloads:true});
 const calls=[],errors=[],foreign=[],requests=[];
 let enabled=false, signed=false, failStatus=false;
 const host=createOwnerPilotHost(async(url,opts)=>{
  assert.equal(url,"https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-owner-account-pilot");
  assert.equal(opts.headers.get("x-bfit-proxy-secret"),"a".repeat(64));
  const route=opts.headers.get("x-bfit-request-path"),c=opts.headers.get("cookie")??"";
  calls.push(route.split("?")[0]);
  if(route===api+"status"){
   if(failStatus)return new Response(null,{status:503});
   if(!signed||!c.includes("__Host-bfit-customer="+session))return new Response(null,{status:401});
   return Response.json({status:"account-state",account:"11111111-1111-4111-8111-111111111111",lifecycle:"active",enabled:false,identityRevision:1,consentRevision:0,epoch:1,releaseAdmission:false});
  }
  if(route===api+"start"){
   assert.deepEqual(JSON.parse(opts.body),{email:"fictional@example.test",kind:"established-sign-in",explicit:true});
   return new Response(null,{status:202,headers:{"set-cookie":cookie("flow",flow,300)}});
  }
  if(route===api+"callback?code=fictional&state=fictional"){
   assert(c.includes("__Host-bfit-flow="+flow));signed=true;
   return new Response(null,{status:303,headers:{location:origin+base+"app/account.html","set-cookie":cookie("customer",session,3600)}});
  }
  if(route===api+"logout"){assert(c.includes("__Host-bfit-customer="+session));signed=false;
   return new Response(null,{status:204,headers:{"set-cookie":cookie("customer","",0)}});
  }
  throw Error("Unexpected fixture route");
 });
 const assets={fetch:async req=>{
  const u=new URL(req.url);
  if(!u.pathname.startsWith(base))return new Response(null,{status:404});
  const p=resolve(root,decodeURIComponent(u.pathname.slice(base.length)));
  if(!p.startsWith(root+sep))return new Response(null,{status:404});
  try{return new Response(await readFile(p),{headers:{"content-type":mime[extname(p)]??"application/octet-stream","cache-control":"no-store","service-worker-allowed":base}});}catch{return new Response(null,{status:404});}
 }};
 try{
  await ctx.route("**/*",async route=>{
   const q=route.request(),u=new URL(q.url());
   if(u.origin!==origin){foreign.push(u.origin);await route.abort();return;}
   if(u.pathname.startsWith("/bfit/api/")&&u.pathname!==api+"owner-ui.mjs")requests.push(u.pathname);
   const body=q.postDataBuffer();
   const incoming=await q.allHeaders();
   const req=new Request(q.url(),{method:q.method(),headers:incoming,...(body&&body.length?{body}:{} )});
   const upstreamBefore=calls.length;
   const r=await host.fetch(req,{ASSETS:assets,BFIT_OWNER_PILOT_PROXY:enabled?"enabled":"disabled",BFIT_OWNER_PILOT_ENROLLMENT:"disabled",BFIT_PROXY_SECRET:"a".repeat(64),BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fictionaltest"});
   if(u.pathname.startsWith(api)&&u.pathname!==api+"owner-ui.mjs")console.log(JSON.stringify({engine,route:u.pathname.slice(api.length),method:q.method(),originMatches:incoming.origin===origin,originNull:incoming.origin==="null",originPresent:typeof incoming.origin==="string",sameOrigin:incoming["sec-fetch-site"]==="same-origin",fetchSitePresent:typeof incoming["sec-fetch-site"]==="string",json:incoming["content-type"]==="application/json",lengthMatches:incoming["content-length"]===undefined||Number(incoming["content-length"])===(body?.length??0),bodyBytes:body?.length??0,upstreamCalled:calls.length>upstreamBefore,status:r.status}));
   const headers=Object.fromEntries(r.headers);
   const b=r.body?Buffer.from(await r.arrayBuffer()):undefined;
   await route.fulfill({status:r.status,headers,...(b?{body:b}:{})});
  });
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
  const goto=path=>p.goto(origin+base+path);
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const r=await m.inspectFixture(indexedDB);if(r.status!=="ready")throw Error("authority not ready");return r.snapshot;});
  await goto("app/index.html#today");
  await p.getByRole("checkbox",{name:/starting fresh/i}).check();
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  await goto("guides/build-your-glutes/index.html");
  const idle=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
  await idle();await p.locator("#week").selectOption("4");await idle();await p.locator("#day").selectOption("B");await idle();
  await p.locator("#reviewNote").waitFor();await p.locator("#note").fill("Fictional owner-pilot guest workout");await p.locator("#note").blur();await idle();
  await goto("nutrition/full-session-preview.html");
  const diary=p.frameLocator("#diary-frame");
  await diary.locator("#mode").selectOption("search");await diary.locator("#query").fill("banana");
  await diary.getByRole("button",{name:"Bananas, raw",exact:true}).click();
  await diary.locator("#food-unit").selectOption("g");await diary.locator("#food-amount").fill("100");await diary.locator("#save-entry").click();
  await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  const before=await read();
  assert(before.rows.some(([k,v])=>k==="bfit-glutes-v1"&&v.includes("Fictional owner-pilot guest workout")));
  assert(before.rows.some(([k,v])=>k.startsWith("bfit-nutrition-v1:")&&v.includes("Bananas, raw")));
  assert.deepEqual(requests,[]);
  let resp=await goto("app/account.html");assert.equal(resp.status(),503);assert.equal(calls.length,0);
  enabled=true;resp=await goto("app/account.html");assert.equal(resp.status(),200);
  await p.getByRole("status").filter({hasText:"No verified session"}).waitFor();
  assert(await p.locator("#enroll").isHidden());assert.deepEqual(await read(),before);
  await p.getByLabel("Owner email").fill("fictional@example.test");
  await p.getByRole("button",{name:"Sign in",exact:true}).click();
  await p.getByRole("status").filter({hasText:/Check your email|Sign-in could not be started|Account service unavailable/}).waitFor();
  assert.match(await p.getByRole("status").innerText(),/Check your email/,"Fixture sign-in must be accepted");
  assert.equal(await p.getByLabel("Owner email").inputValue(),"");
  await p.goto(origin+api+"callback?code=fictional&state=fictional");
  await p.getByRole("status").filter({hasText:"Signed in."}).waitFor();
  assert(await p.getByText("Cloud synchronization is disabled.").isVisible());
  assert.deepEqual(await read(),before);
  failStatus=true;await p.getByRole("button",{name:"Check account status"}).click();
  await p.getByRole("status").filter({hasText:"No verified session"}).waitFor();
  assert.deepEqual(await read(),before);
  failStatus=false;await p.reload();await p.getByRole("status").filter({hasText:"Signed in."}).waitFor();
  await p.getByRole("button",{name:"Sign out"}).click();
  await p.getByRole("status").filter({hasText:"Signed out."}).waitFor();
  assert.deepEqual(await read(),before);
  assert(!(await ctx.cookies()).some(c=>c.name==="__Host-bfit-customer"));
  await p.getByRole("link",{name:"Return to BFit training"}).click();
  await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  await goto("nutrition/full-session-preview.html");await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  assert.deepEqual(await read(),before);
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  assert(requests.every(x=>["status","start","callback","logout"].some(k=>x===api+k)));
  assert(calls.includes(api+"start")&&calls.includes(api+"callback")&&calls.includes(api+"logout"));
  console.log(JSON.stringify({engine,guestRecordsPreserved:true,fictionalAuthOnly:true,noTrainingUploads:true,serviceWorkerCoverage:false}));
 }finally{await ctx.close();await browser.close();}
}
