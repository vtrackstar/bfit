// Real loopback HTTP transport, no Playwright routing or forged Fetch Metadata.
// Localhost is a potentially trustworthy origin. This is not an iPhone test.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const observations=[];
const server=createServer((req,res)=>{
 if(req.url==="/"){
  res.writeHead(200,{"content-type":"text/html","cache-control":"no-store"});
  return res.end("<!doctype html><title>Fetch metadata fixture</title>");
 }
 if(req.url==="/probe"&&req.method==="POST"){
  const origin="http://127.0.0.1:"+server.address().port;
  observations.push({originMatches:req.headers.origin===origin,fetchSite:req.headers["sec-fetch-site"]??null,fetchMode:req.headers["sec-fetch-mode"]??null});
  req.resume();res.writeHead(204);return res.end();
 }
 res.writeHead(404);res.end();
});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
const origin="http://127.0.0.1:"+server.address().port;
try{
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();
  try{
   const p=await browser.newPage();
   await p.goto(origin);
   for(const body of [null,JSON.stringify({fixture:true})]){
    const n=observations.length;
    assert.equal(await p.evaluate(async b=>(await fetch("/probe",{method:"POST",...(b===null?{}:{body:b,headers:{"content-type":"application/json"}})})).status,body),204);
    assert.equal(observations.length,n+1);
    const actual=observations.at(-1);
    console.log(JSON.stringify({engine,bodyPresent:body!==null,...actual,strictProxyCompatible:actual.originMatches&&actual.fetchSite==="same-origin"}));
    assert.equal(actual.originMatches,true);
   }
  }finally{await browser.close();}
 }
}finally{await new Promise(resolve=>server.close(resolve));}
