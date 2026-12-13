// Exact downloaded private archive only. No live host, real account or provider access.
// Reuse the previously passed public guest browser journey; adapt only the
// HTTPS origin and Chromium launch, then check isolated cache/account boundaries.
import assert from "node:assert/strict";
import {createHash,X509Certificate} from "node:crypto";
import {spawnSync} from "node:child_process";
import {createServer} from "node:https";
import {readFileSync,writeFileSync,mkdtempSync,rmSync,unlinkSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {resolve,extname,sep,join} from "node:path";
import {pathToFileURL} from "node:url";
assert.equal(process.env.CI,"true");
const host="bfit-connected-qa.trainwithbfit.workers.dev",origin="https://"+host;
const root=resolve(process.argv[2],"assets"),dir=mkdtempSync(join(tmpdir(),"bfit-isolated-browser-"));
const cert=join(dir,"cert.pem"),key=join(dir,"key.pem");
const openssl=spawnSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN="+host,"-addext","subjectAltName=DNS:"+host,"-keyout",key,"-out",cert],{stdio:"ignore"});
assert.equal(openssl.status,0);
const pin=createHash("sha256").update(new X509Certificate(readFileSync(cert)).publicKey.export({type:"spki",format:"der"})).digest("base64");
const types={".html":"text/html; charset=utf-8",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const api=[];
const server=createServer({key:readFileSync(key),cert:readFileSync(cert)},async(req,res)=>{
 try{
  assert.equal(req.headers.host,host);
  const url=new URL(req.url,origin);assert.equal(url.origin,origin);
  if(url.pathname.startsWith("/bfit/api/")){
   api.push({path:url.pathname,method:req.method});res.writeHead(503,{"cache-control":"private, no-store","content-type":"application/json"});return res.end(JSON.stringify({status:"review-required",releaseAdmission:false}));
  }
  assert(["GET","HEAD"].includes(req.method));assert(!url.search&&!url.hash);
  const p=resolve(root,"."+decodeURIComponent(url.pathname));assert(p.startsWith(root+sep));
  const bytes=await readFile(p);res.writeHead(200,{"content-type":types[extname(p)]??"application/octet-stream","cache-control":"no-store","x-content-type-options":"nosniff"});res.end(req.method==="HEAD"?undefined:bytes);
 }catch{res.writeHead(404,{"cache-control":"no-store"});res.end();}
});
const source=resolve("technical/combined-qualification/check-live-local-beta-browser.mjs");
const temporary=resolve("technical/combined-qualification/.isolated-origin-browser-fixture.mjs");
function exact(s,a,b){assert.equal(s.split(a).length,2,"existing browser journey changed: "+a);return s.replace(a,b);}
try{
 await new Promise((r,j)=>{server.once("error",j);server.listen(0,"127.0.0.1",r);});
 const args=["--no-proxy-server","--host-resolver-rules=MAP "+host+" 127.0.0.1:"+server.address().port+", MAP * ~NOTFOUND","--ignore-certificate-errors-spki-list="+pin];
 let test=readFileSync(source,"utf8");
 test=exact(test,'const origin="https://bfit-app.trainwithbfit.workers.dev",base=origin+"/bfit/app/";','const origin='+JSON.stringify(origin)+',base=origin+"/bfit/app/";');
 test=exact(test,"Object.entries({chromium,firefox,webkit})","Object.entries({chromium})");
 test=exact(test,"type.launch()","type.launch({args:"+JSON.stringify(args)+"})");
 const original='assert.deepEqual(await read(),after);assert.deepEqual(api,[]);assert.deepEqual(errors,[]);';
 test=exact(test,original,original+`
  const cacheInfo=await p.evaluate(async()=>{const keys=await caches.keys(),name="bfit-mobile-training-v1-6429d952c8dc7ba694d645c5f750ee3d84ff6fe68ffa0eabb07027227b4ab78c";if(!keys.includes(name))throw Error("Isolated cohort not active");return (await (await caches.open(name)).keys()).map(k=>new URL(k.url).pathname);});
  assert.equal(cacheInfo.length,118);assert(!cacheInfo.includes("/bfit/app/app/account.html")&&!cacheInfo.some(x=>x.startsWith("/technical/")));
  await ctx.setOffline(true);
  const held=await p.goto(base+"app/account.html");assert.equal(held.status(),503);
  await p.getByRole("heading",{name:"This resource is not available offline"}).waitFor();
  await ctx.setOffline(false);
  await p.goto(base+"app/account.html");
  await p.locator("[data-restricted-auth] [data-auth-form]").waitFor({state:"visible"});
  assert(await p.locator("[data-connected-training]").isHidden());assert(await p.locator("#auth").isHidden());
  await p.goto(base+"nutrition/full-session-preview.html");
  assert.deepEqual(await read(),after);assert.deepEqual(errors,[]);
  console.log("BFIT_ISOLATED_ACCOUNT_CACHE_BOUNDARY_PASS; offline account unavailable, online sign-in visible with provider disabled, original local snapshot unchanged");
 `);
 test=exact(test,"BFIT_LIVE_BROWSER_PASS","BFIT_ISOLATED_GUEST_BROWSER_PASS");
 writeFileSync(temporary,test,{flag:"wx"});
 await import(pathToFileURL(temporary).href);
 assert(api.every(r=>r.path==="/bfit/api/customer-auth/status"&&r.method==="POST"),"Unexpected provider-route request");
 console.log("BFIT_ISOLATED_BROWSER_NO_PROVIDER_PASS; all account status requests held locally; no real provider or hosted traffic");
}finally{try{unlinkSync(temporary);}catch(e){if(e.code!=="ENOENT")throw e;}await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
