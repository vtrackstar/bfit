import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
const root=resolve(process.argv[2],"assets"),account="/bfit/app/app/account.html";
const types={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".json":"application/json"};
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,"http://localhost"),file=resolve(root,"."+url.pathname);if(!file.startsWith(root+sep))throw Error();const bytes=await readFile(file);res.writeHead(200,{"content-type":types[extname(file)]??"application/octet-stream","cache-control":"no-store"});res.end(bytes);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();let active=false,enabled=false,lifecycle="active",rev=1,calls=[];
 const origin="http://127.0.0.1:"+server.address().port;
 await page.route("**/*",async route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
  if(!u.pathname.startsWith("/bfit/api/"))return route.continue();
  const routeName=u.pathname.split("/").at(-1),body=route.request().postDataJSON();calls.push([routeName,body]);
  const json=v=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(v)});
  const state=()=>({status:"account-state",account:"12345678-1234-4234-8234-123456789abc",lifecycle,enabled,identityRevision:rev,consentRevision:rev-1,epoch:rev,releaseAdmission:false});
  if(routeName==="status")return active?json(state()):route.fulfill({status:503,body:""});
  if(routeName==="start"){assert.equal(body.kind,"established-sign-in");assert.equal(body.explicit,true);return route.fulfill({status:202,body:""});}
  if(routeName==="confirm-control"){assert.equal(body.explicit,true);return json({status:"confirmation-ready",confirmation:"a".repeat(64),releaseAdmission:false});}
  if(routeName==="customer-service"){assert.equal(body.confirmation,"a".repeat(64));enabled=body.operation==="enable-sync";lifecycle=body.operation==="pause"?"paused":"active";rev++;return json({...state(),status:"control-applied"});}
  if(routeName==="logout"){active=false;return route.fulfill({status:204,body:""});}
  throw Error("Unexpected request "+routeName);
 });
 await page.goto(origin+account);
 const auth=page.locator("[data-restricted-auth]"),panel=page.locator("[data-connected-training]");
 await auth.locator("[data-auth-form]").waitFor({state:"visible"});
 assert(await panel.isHidden());assert(await page.locator("#auth").isHidden());
 await auth.locator("#restricted-email").fill("trial@example.invalid");
 await auth.getByRole("button",{name:"Send sign-in link"}).click();
 await auth.getByText("Check your email. Open the sign-in link in this browser.").waitFor();
 active=true;await auth.getByRole("button",{name:"Check account status"}).click();await panel.waitFor({state:"visible"});
 const enable=auth.getByRole("button",{name:"Enable synchronization"});
 assert(await enable.isDisabled());await auth.locator("[data-auth-consent]").check();await enable.click();
 await auth.getByText("Synchronization setting enabled.",{exact:true}).waitFor();
 assert(await enable.isDisabled());await auth.locator("[data-auth-consent]").check();
 await auth.getByRole("button",{name:"Pause account"}).click();await auth.getByText("Account paused.",{exact:true}).waitFor();
 assert(await panel.isVisible());await auth.getByRole("button",{name:"Sign out"}).click();await auth.getByText("Signed out. Local records are unchanged.",{exact:true}).waitFor();
 assert(await panel.isHidden());assert(await auth.locator("[data-auth-form]").isVisible());
 assert.equal(calls.filter(([n])=>n==="customer-service").length,2);
 assert(calls.every(([n])=>["status","start","confirm-control","customer-service","logout"].includes(n)));
 console.log("BFIT_RESTRICTED_HOST_AUTH_BROWSER_PASS; exact private page, existing-account sign-in, explicit settings, sign-out hiding, no enrollment or provider access");
}finally{await browser.close();await new Promise(r=>server.close(r));}
