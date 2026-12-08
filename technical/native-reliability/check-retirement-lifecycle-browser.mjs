import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const prefix="/retirement-rehearsal/",cp="bfit-retirement-rehearsal-",source=readFileSync(new URL("./retirement-lifecycle-worker-diagnostic.js",import.meta.url),"utf8");
const hash=b=>createHash("sha256").update(b).digest("hex");
const versions=[1,2,3].map(i=>{const bytes=Buffer.from("<!doctype html><title>Version "+i+"</title><h1>Version "+i+"</h1>");return {id:hash(bytes),path:"content.html",script:"worker-"+i+".js",bytes:bytes.length,body:bytes};});
let serving=0;
const manifest=i=>{if(i<0)return null;const {body,...c}=versions[i];return c;};
const server=createServer((q,r)=>{
 const u=new URL(q.url,"http://127.0.0.1");r.setHeader("Cache-Control","no-store");
 if(u.pathname==="/retirement-manager.html"){r.setHeader("Content-Type","text/html");r.end("<!doctype html><title>Retirement manager</title>");return;}
 if(u.pathname===prefix+"content.html"){r.setHeader("Content-Type","text/html");r.end(versions[serving].body);return;}
 const i=versions.findIndex(v=>u.pathname===prefix+v.script);
 if(i<0){r.writeHead(404);r.end();return;}
 r.setHeader("Content-Type","text/javascript");r.end("const CURRENT="+JSON.stringify(manifest(i))+",PREVIOUS="+JSON.stringify(manifest(i-1))+",RETIRED="+JSON.stringify(manifest(i-2))+";\n"+source);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("RETIRE-CHECK "+checks+" "+m);};
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();try{
 const ctx=await browser.newContext(),m=await ctx.newPage();await m.goto(origin+"/retirement-manager.html");
 const ask=(data)=>m.evaluate(async ({scope,data})=>{const r=await navigator.serviceWorker.getRegistration(scope);const w=r?.active;if(!w)throw Error("No active worker");return new Promise((resolve,reject)=>{const c=new MessageChannel(),t=setTimeout(()=>reject(Error("Retirement timeout")),10000);c.port1.onmessage=e=>{clearTimeout(t);c.port1.close();resolve(e.data);};w.postMessage(data,[c.port2]);});},{scope:base,data});
 const install=async i=>{serving=i;await m.evaluate(async ({script,scope})=>{await navigator.serviceWorker.register(script,{scope,updateViaCache:"none"});},{script:base+versions[i].script,scope:base});};
 const active=async i=>m.waitForFunction(async ({scope,script})=>{const r=await navigator.serviceWorker.getRegistration(scope);return r?.active?.scriptURL===script&&r.active.state==="activated"&&!r.waiting&&!r.installing;},{scope:base,script:base+versions[i].script},{timeout:15000});
 const open=async i=>{const p=await ctx.newPage();await p.goto(base+"content.html");await p.getByRole("heading",{name:"Version "+(i+1)}).waitFor();return p;};
 const waiting=async i=>m.waitForFunction(async ({scope,script})=>{const r=await navigator.serviceWorker.getRegistration(scope);return r?.waiting?.scriptURL===script;},{scope:base,script:base+versions[i].script},{timeout:15000});
 const cacheNames=()=>m.evaluate(()=>caches.keys());
 await install(0);await active(0);let p=await open(0);
 ck((await ask({kind:"retire",id:versions[0].id,confirmed:true})).removed===false,engine+" active cannot retire");
 await install(1);await waiting(1);ck((await ask({kind:"retire",id:versions[0].id,confirmed:true})).removed===false,engine+" waiting protects old");
 await p.close();await active(1);p=await open(1);
 await install(2);await waiting(2);ck((await ask({kind:"retire",id:versions[0].id,confirmed:true})).removed===false,engine+" waiting successor blocks retirement");
 await p.close();await active(2);p=await open(2);
 const unknown=cp+"f".repeat(64),other="bfit-reading-retirement-sentinel";
 await m.evaluate(async names=>{for(const n of names)await caches.open(n);},[unknown,other]);
 const review=await ask({kind:"review"});
 ck(review.status==="review"&&review.candidate===versions[0].id&&!review.removed,engine+" exact retired cohort review only");
 ck(!(await ask({kind:"retire",id:versions[0].id,confirmed:false})).removed,engine+" no implicit removal");
 for(const id of [versions[1].id,versions[2].id,"f".repeat(64)])ck(!(await ask({kind:"retire",id,confirmed:true})).removed,engine+" previous/current/unknown protected");
 // Corrupt the rollback candidate and require fail-closed retirement.
 const previous=cp+versions[1].id,url=base+"content.html";
 const original=await m.evaluate(async ({name,url})=>(await(await caches.open(name)).match(url)).text(),{name:previous,url});
 await m.evaluate(async ({name,url})=>{await(await caches.open(name)).put(url,new Response("bad"));},{name:previous,url});
 ck(!(await ask({kind:"retire",id:versions[0].id,confirmed:true})).removed,engine+" invalid rollback blocks deletion");
 await m.evaluate(async ({name,url,original})=>{await(await caches.open(name)).put(url,new Response(original,{headers:{"Content-Type":"text/html"}}));},{name:previous,url,original});
 ck((await ask({kind:"retire",id:versions[0].id,confirmed:true})).removed,engine+" explicitly reviewed retired cohort removed");
 const names=await cacheNames();
 ck(!names.includes(cp+versions[0].id)&&[cp+versions[1].id,cp+versions[2].id,unknown,other].every(n=>names.includes(n)),engine+" exact cache isolation");
 await ctx.setOffline(true);await p.reload();await p.getByRole("heading",{name:"Version 3"}).waitFor();ck(true,engine+" active remains offline usable");
 await ctx.setOffline(false);await ctx.close();
 }finally{await browser.close();}
}}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
assert.equal(checks,36);console.log(JSON.stringify({checks,scope:"synthetic three-cohort lifecycle; explicit retirement only; no real training authority",releaseAdmission:false}));
