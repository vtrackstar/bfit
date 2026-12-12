// Browser integration of exact current public guest bytes and real owner pilot host.
// All provider authentication responses are fictional; real browser HTTPS to loopback.
// No actual login, customer records or provider mutations.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "node:https";
import {createServer as createProxy} from "node:http";
import {connect} from "node:net";
import {once} from "node:events";
import {resolve,extname,sep} from "node:path";
import {chromium,firefox,webkit} from "playwright";
import {createOwnerPilotHost} from "./customer-owner-pilot-host.mjs";
const origin="https://bfit-app.trainwithbfit.workers.dev",base="/bfit/app/",api="/bfit/api/customer-auth/";
const root=resolve("combined-guest-release2-source");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".woff2":"font/woff2"};
const flow="b".repeat(64),session="c".repeat(64);
const cookie=(name,value,age)=>"__Host-bfit-"+name+"="+value+"; Max-Age="+age+"; Path=/; Secure; HttpOnly; SameSite=Lax";
const failures=[];
const serviceWorkerMode=process.env.BFIT_TEST_ACTIVE_SERVICE_WORKER==="1";
const engines=serviceWorkerMode?{chromium}:{chromium,firefox,webkit};
for(const [engine,type] of Object.entries(engines)){
 let browser,ctx,server,tunnel;
 const sockets=new Set();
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
  server=createServer({key:await readFile(process.env.BFIT_FIXTURE_TLS_KEY),cert:await readFile(process.env.BFIT_FIXTURE_TLS_CERT)},async (incoming,out)=>{
   try{
    const u=new URL(incoming.url,origin);
    if(u.origin!==origin||incoming.headers.host!==new URL(origin).host||!u.pathname.startsWith("/bfit/")){out.writeHead(404);out.end();return;}
    const chunks=[];let size=0;
    for await(const chunk of incoming){size+=chunk.length;if(size>8192){out.writeHead(413);out.end();return;}chunks.push(chunk);}
    const body=Buffer.concat(chunks);
    const h=new Headers();
    for(const [k,v] of Object.entries(incoming.headers))if(v!==undefined)h.set(k,Array.isArray(v)?v.join(", "):v);
    const realOrigin=h.get("origin");
    const req=new Request(u.href,{method:incoming.method,headers:h,...(body.length?{body}:{})});
    const upstreamBefore=calls.length;
    if(u.pathname.startsWith("/bfit/api/")&&u.pathname!==api+"owner-ui.mjs")requests.push(u.pathname);
    const r=await host.fetch(req,{ASSETS:assets,BFIT_OWNER_PILOT_PROXY:enabled?"enabled":"disabled",BFIT_OWNER_PILOT_ENROLLMENT:"disabled",BFIT_PROXY_SECRET:"a".repeat(64),BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fictionaltest"});
    if(u.pathname.startsWith(api)&&u.pathname!==api+"owner-ui.mjs")console.log(JSON.stringify({engine,route:u.pathname.slice(api.length),method:incoming.method,originMatches:realOrigin===origin,sameOrigin:h.get("sec-fetch-site")==="same-origin",upstreamCalled:calls.length>upstreamBefore,status:r.status}));
    const headers=Object.fromEntries(r.headers);
    delete headers["set-cookie"];
    if(r.headers.getSetCookie().length)headers["set-cookie"]=r.headers.getSetCookie();
    // The CONNECT tunnel rejects every destination except the fictional host.
    out.writeHead(r.status,headers);out.end(r.body?Buffer.from(await r.arrayBuffer()):undefined);
   }catch(e){errors.push("fixture transport: "+e.name);if(!out.headersSent)out.writeHead(500);out.end();}
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  // Preserve the actual app origin, including its storage namespace and secure cookies.
  // The browser cannot reach the public host: the only permitted CONNECT target
  // is tunneled to this local TLS listener, with no upstream DNS or network access.
  tunnel=createProxy((req,res)=>{res.writeHead(403);res.end();});
  tunnel.on("connection",s=>{sockets.add(s);s.once("close",()=>sockets.delete(s));});
  tunnel.on("connect",(req,client,head)=>{
   if(req.url!==new URL(origin).host+":443"){client.end("HTTP/1.1 403 Forbidden\r\n\r\n");return;}
   const peer=connect(server.address().port,"127.0.0.1");
   sockets.add(peer);peer.once("close",()=>sockets.delete(peer));
   peer.once("error",()=>client.destroy());client.once("error",()=>peer.destroy());
   peer.once("connect",()=>{client.write("HTTP/1.1 200 Connection Established\r\n\r\n");if(head.length)peer.write(head);client.pipe(peer);peer.pipe(client);});
  });
  tunnel.listen(0,"127.0.0.1");await once(tunnel,"listening");
  browser=await type.launch({proxy:{server:"http://127.0.0.1:"+tunnel.address().port},...(serviceWorkerMode?{args:["--ignore-certificate-errors"]}:{})});
  ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:serviceWorkerMode?"allow":"block",acceptDownloads:true,ignoreHTTPSErrors:true});
  ctx.on("request",r=>{if(new URL(r.url()).origin!==origin)foreign.push(new URL(r.url()).origin);});
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
  const goto=path=>p.goto(origin+base+path);
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");const r=await m.inspectFixture(indexedDB);if(r.status!=="ready")throw Error("authority not ready");return r.snapshot;});
  if(serviceWorkerMode){
   // The current beta intentionally installs the worker only after the user
   // requests and verifies the download, not on a fresh app navigation.
   assert.equal((await goto("install/download.html")).status(),200);
   await p.getByRole("button",{name:"Download training",exact:true}).click();
   await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor({timeout:90000});
   await p.getByRole("link",{name:"Open BFit training"}).click();
   await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
   console.log("Active service worker controls verified guest app");
  }
  const first=await goto("app/index.html#today");
  // Opening from the verified download already loads the index; a fragment-only
  // navigation has no HTTP response in Playwright. Require the exact URL and
  // active controller in that case, not a fabricated HTTP status.
  if(first)assert.equal(first.status(),200,"Exact guest index must load through fixture tunnel");
  else {assert(serviceWorkerMode,"Unexpected same-document navigation");assert(await p.evaluate(()=>!!navigator.serviceWorker.controller));}
  assert.equal(p.url(),origin+base+"app/index.html#today");
  assert.equal(await p.evaluate(()=>location.origin),origin);
  const assertNoCachedAccount=async()=>{
   const cached=await p.evaluate(async()=>{const out=[];for(const name of await caches.keys()){const cache=await caches.open(name);for(const req of await cache.keys()){const u=new URL(req.url);if(u.pathname.startsWith("/bfit/api/")||u.pathname==="/bfit/app/app/account.html")out.push(u.pathname);}}return out;});
   assert.deepEqual(cached,[],"Account routes must never persist in offline asset caches");
  };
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
  if(serviceWorkerMode)await assertNoCachedAccount();
  failStatus=true;await p.getByRole("button",{name:"Check account status"}).click();
  await p.getByRole("status").filter({hasText:"No verified session"}).waitFor();
  assert.deepEqual(await read(),before);
  failStatus=false;await p.reload();await p.getByRole("status").filter({hasText:"Signed in."}).waitFor();
  await p.getByRole("button",{name:"Sign out"}).click();
  await p.getByRole("status").filter({hasText:"Signed out."}).waitFor();
  assert.deepEqual(await read(),before);
  assert(!(await ctx.cookies()).some(c=>c.name==="__Host-bfit-customer"));
  await p.getByRole("link",{name:"Return to BFit training"}).click();
  await p.waitForURL(origin+base+"app/index.html");
  assert.deepEqual(await read(),before,"Return to the training homepage preserves local records");
  // The initial empty-state heading is not a valid post-workout expectation.
  // Check the actual home route, absence of a fresh-start prompt, and reopen
  // the exact workout and food saved before authentication.
  assert.equal(await p.getByRole("checkbox",{name:/starting fresh/i}).count(),0,"Established guest must not return to initial setup");
  assert.equal((await goto("guides/build-your-glutes/index.html")).status(),200);
  await idle();
  assert.equal(await p.locator("#week").inputValue(),"4");
  assert.equal(await p.locator("#day").inputValue(),"B");
  assert.equal(await p.locator("#note").inputValue(),"Fictional owner-pilot guest workout");
  assert.deepEqual(await read(),before,"Reopened workout preserves the complete local snapshot");
  await goto("nutrition/full-session-preview.html");await diary.locator("#history").getByText("Bananas, raw",{exact:true}).waitFor();
  assert.deepEqual(await read(),before);
  if(serviceWorkerMode){
   await assertNoCachedAccount();
   enabled=false;
   assert.equal((await goto("app/account.html")).status(),503,"Disabled account must not be served from offline cache");
   assert.equal(calls.filter(x=>x===api+"start").length,1);
   await goto("app/index.html");
   await assertNoCachedAccount();
   assert.deepEqual(await read(),before);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  assert(requests.every(x=>["status","start","callback","logout"].some(k=>x===api+k)));
  assert(calls.includes(api+"start")&&calls.includes(api+"callback")&&calls.includes(api+"logout"));
  console.log(JSON.stringify({engine,guestRecordsPreserved:true,fictionalAuthOnly:true,noTrainingUploads:true,serviceWorkerCoverage:serviceWorkerMode}));
 }catch(e){console.log(JSON.stringify({engine,fixtureErrors:errors,foreignRequestCount:foreign.length,upstreamCalls:calls.length,errorName:e.name,errorMessage:e.message}));failures.push(engine); }
 finally{if(ctx)await ctx.close();if(browser)await browser.close();for(const s of sockets)s.destroy();if(tunnel)await new Promise(resolve=>tunnel.close(resolve));if(server)await new Promise(resolve=>server.close(resolve));}
}
assert.deepEqual(failures,[],"Every browser must complete the pilot sequence");
