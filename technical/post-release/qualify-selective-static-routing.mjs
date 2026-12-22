/**
 * Non-deploying comparison of the exact v20 staged guest host.
 * Usage: node technical/post-release/qualify-selective-static-routing.mjs local-beta-host
 * Requires Wrangler 4.171.1 already cached locally; no provider credentials needed.
 * This script is intentionally not a production release path.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
import {spawn} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
const source=resolve(process.argv[2]??"local-beta-host");
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const BASE="/bfit/app/";
const root=join(source,"assets","bfit","app");
const inventoryBytes=readFileSync(join(root,"app/package-inventory.json"));
assert.equal(sha(inventoryBytes),"0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6","exact v20 package required");
const manifest=JSON.parse(inventoryBytes);
const entries=manifest.entries;
assert.equal(entries.length,236);
assert.equal(new Set(entries.map(e=>e.path)).size,236);
const offlineLine=readFileSync(join(root,"install-worker.js"),"utf8").split("\n")[0];
assert(offlineLine.startsWith("const COHORT=")&&offlineLine.endsWith(";"));
const cohort=JSON.parse(offlineLine.slice("const COHORT=".length,-1));
assert.equal(cohort.id,"7112ccb68a7245b6491886d58ba3c9ccfbcc5e3621d7a831a5441094181b655b");
assert.equal(cohort.entries.length,181);
assert.equal(cohort.entries.reduce((s,e)=>s+e.bytes,0),4494114);
for(const e of [...entries,...cohort.entries]){
  assert(!e.path.startsWith("/")&&!e.path.split("/").includes("..")&&!/[\\%?#]/.test(e.path)&&!e.path.toLowerCase().startsWith("api/"));
  const b=readFileSync(join(root,e.path));assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,e.path);
}
const files=readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile());
assert.equal(files.length,237,"only sealed inventory plus inventory itself");
const config=JSON.parse(readFileSync(join(source,"wrangler.jsonc"),"utf8"));
const broad=["/bfit/api/*","/bfit/app/*"];
const selective=["/bfit/api","/bfit/api/*","/bfit/app/nutrition","/bfit/app/nutrition/*"];
assert.deepEqual(config.assets,{directory:"./assets",binding:"ASSETS",html_handling:"none",not_found_handling:"none",run_worker_first:broad});
assert.equal(config.compatibility_date,"2026-12-08");
assert(existsSync(join(source,"assets/_headers")));
const recovery=resolve(process.env.BFIT_ROUTING_RECOVERY_ROOT??"qualified-chromium/integrated-recovery");
const recoveryInventory=readFileSync(join(recovery,"app/package-inventory.json"));
assert.equal(sha(recoveryInventory),"d9c840124d49f40dfe7a6d1ef3b59d15965e7a3661275bce28ae0b610d4d7fb5");
const recoveryEntries=JSON.parse(recoveryInventory).entries;assert.equal(recoveryEntries.length,234);
const recoveryLine=readFileSync(join(recovery,"install-worker.js"),"utf8").split("\n")[0];
assert(recoveryLine.startsWith("const COHORT=")&&recoveryLine.endsWith(";"));
const recoveryCohort=JSON.parse(recoveryLine.slice("const COHORT=".length,-1));
assert.equal(recoveryCohort.id,"63179be56b00265d198f28e8819a664442f075e007ad392cf09b093913ae6efb");
assert.equal(recoveryCohort.entries.length,179);assert.equal(recoveryCohort.entries.reduce((s,e)=>s+e.bytes,0),4460841);
for(const e of [...recoveryEntries,...recoveryCohort.entries]){assert(!e.path.startsWith("/")&&!e.path.split("/").includes("..")&&!/[\\%?#]/.test(e.path));const b=readFileSync(join(recovery,e.path));assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,e.path);}
const work=mkdtempSync(join(tmpdir(),"bfit-routing-only-"));
const importantHeaders=["content-security-policy","cache-control","referrer-policy","x-content-type-options","x-robots-tag","service-worker-allowed","content-type","location"];
const probes=[
  ["/bfit/api",503],["/bfit/api/",503],["/bfit/api/guest-release-check",503],
  ["/bfit/%61pi/check",[404,503]],["/bfit/%2561pi/check",[404,503]],["/bfit/API/check",[404,503]],
  ["/bfit/api%5Ccheck",[404,503]],["/bfit/%ZZ",[400,404,503]],
  [BASE+"does-not-exist.txt",404],[BASE+"nutrition/missing.html",404],
  [BASE+"app/package-inventory.json",200],[BASE+"install-worker.js?cache-bust=1",200],
  [BASE+"nutrition/full-session-preview.html?cache-bust=1",200],
  ["/bfit/api/check",503,"POST"],[BASE+"app/index.html",200,"HEAD"]
];
async function run(label,patterns,port){
  const dir=join(work,label);
  cpSync(join(source,"assets"),join(dir,"assets"),{recursive:true});
  cpSync(join(source,"worker.mjs"),join(dir,"worker-original.mjs"));
  writeFileSync(join(dir,"worker.mjs"),`import original from "./worker-original.mjs";export default {async fetch(r,e,c){const response=await original.fetch(r,e,c);const h=new Headers(response.headers);h.set("x-bfit-local-worker-invoked","1");return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});}};`);
  // Only local names and loopback; never use a production name/account ID or secrets.
  writeFileSync(join(dir,"wrangler.jsonc"),JSON.stringify({name:"bfit-static-routing-"+label,main:"worker.mjs",compatibility_date:config.compatibility_date,workers_dev:false,preview_urls:false,assets:{...config.assets,run_worker_first:patterns}},null,2));
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/(CLOUDFLARE|CF_API|WRANGLER|BFIT_)/i.test(k)));
  env.WRANGLER_SEND_METRICS="false";
  const proc=spawn("npm",["exec","--offline","--yes","--package=wrangler@4.171.1","--","wrangler","dev","--local","--config","wrangler.jsonc","--ip","127.0.0.1","--port",String(port),"--log-level","error"],{cwd:dir,env,stdio:["ignore","pipe","pipe"],detached:process.platform!=="win32"});
  let logs="",spawnError;proc.on("error",e=>spawnError=e);for(const stream of [proc.stdout,proc.stderr])stream.on("data",b=>logs=(logs+b.toString()).slice(-12000));
  const origin="http://127.0.0.1:"+port;
  try{
    let ready=false;
    for(let i=0;i<80;i++){
      if(spawnError)throw spawnError;if(proc.exitCode!==null)throw Error("Wrangler exited: "+logs);
      try{const r=await fetch(origin+BASE+"app/package-inventory.json",{signal:AbortSignal.timeout(1000)});if(r.ok&&sha(Buffer.from(await r.arrayBuffer()))===sha(inventoryBytes)){ready=true;break}}catch{}
      await delay(500);
    }
    assert(ready,"Local runtime readiness failed: "+logs);
    async function request(path,method="GET"){
      const r=await fetch(origin+path,{method,redirect:"manual",signal:AbortSignal.timeout(10000)});
      return {status:r.status,invoked:r.headers.get("x-bfit-local-worker-invoked")==="1",headers:Object.fromEntries(importantHeaders.map(k=>[k,r.headers.get(k)])),hash:sha(Buffer.from(await r.arrayBuffer()))};
    }
    const assets=new Map();
    for(const e of entries){const result=await request(BASE+e.path);assert.equal(result.status,200,e.path);assert.equal(result.hash,e.sha256,e.path);const csp=result.headers["content-security-policy"]??"";assert(csp.includes(e.path.startsWith("nutrition/")&&e.path.endsWith(".html")?"frame-ancestors 'self'":"frame-ancestors 'none'"),e.path);assert.equal(result.headers["cache-control"],"no-store",e.path);if(e.path==="install-worker.js")assert.equal(result.headers["service-worker-allowed"],BASE);assets.set(e.path,result)}
    const checks=[];
    for(const [path,expected,method] of probes){const result=await request(path,method);assert((Array.isArray(expected)?expected:[expected]).includes(result.status),path+" status "+result.status);if(path.startsWith("/bfit/api"))assert(result.invoked,path+" must invoke denial Worker");checks.push(result)}
    let browser=null;
    if(process.env.BFIT_ROUTING_BROWSER==="1"){
      const test=await import("./qualify-selective-static-routing-browser.mjs");
      if(process.env.BFIT_ROUTING_RECOVERY==="1"){
        const recDir=join(work,label+"-recovery");cpSync(dir,recDir,{recursive:true,filter:p=>!p.includes("/.wrangler")});
        rmSync(join(recDir,"assets/bfit/app"),{recursive:true,force:true});cpSync(recovery,join(recDir,"assets/bfit/app"),{recursive:true});
        const recPort=port+10;
        const child=spawn("npm",["exec","--offline","--yes","--package=wrangler@4.171.1","--","wrangler","dev","--local","--config","wrangler.jsonc","--ip","127.0.0.1","--port",String(recPort),"--log-level","error"],{cwd:recDir,env,stdio:["ignore","pipe","pipe"],detached:process.platform!=="win32"});
        let recLogs="",recError;child.on("error",e=>recError=e);for(const stream of [child.stdout,child.stderr])stream.on("data",b=>recLogs=(recLogs+b.toString()).slice(-12000));
        try{
          let ok=false;for(let i=0;i<80;i++){if(recError)throw recError;if(child.exitCode!==null)throw Error("Recovery runtime exited: "+recLogs);try{const r=await fetch("http://127.0.0.1:"+recPort+BASE+"app/package-inventory.json",{signal:AbortSignal.timeout(1000)});if(r.ok&&sha(Buffer.from(await r.arrayBuffer()))===sha(recoveryInventory)){ok=true;break}}catch{}await delay(500)}
          assert(ok,"Recovery runtime not ready: "+recLogs);
          browser=await test.runBrowser(port,label,cohort,{port:recPort,cohort:recoveryCohort,seal:sha(recoveryInventory)});
        }finally{if(child.pid){try{if(process.platform==="win32")child.kill();else process.kill(-child.pid,"SIGTERM")}catch{}}await delay(500);if(child.pid&&child.exitCode===null){try{if(process.platform==="win32")child.kill("SIGKILL");else process.kill(-child.pid,"SIGKILL")}catch{}}}
      }else browser=await test.runBrowser(port,label,cohort);
    }
    return {browser,assets,checks,invocations:[...assets.values()].filter(r=>r.invoked).length,offlineInvocations:cohort.entries.filter(e=>assets.get(e.path)?.invoked).length};
  }finally{
    if(proc.pid){try{if(process.platform==="win32")proc.kill();else process.kill(-proc.pid,"SIGTERM")}catch{}}
    await delay(500);
    if(proc.pid&&proc.exitCode===null){try{if(process.platform==="win32")proc.kill("SIGKILL");else process.kill(-proc.pid,"SIGKILL")}catch{}}
  }
}
try{
  const a=await run("baseline",broad,18787);
  const b=await run("selective",selective,18788);
  for(const e of entries){const {invoked:ai,...ar}=a.assets.get(e.path);const {invoked:bi,...br}=b.assets.get(e.path);assert.deepEqual(ar,br,e.path);assert.equal(ai,true,e.path);assert.equal(bi,e.path.startsWith("nutrition/"),e.path)}
  for(let i=0;i<probes.length;i++){const {invoked:ai,...ar}=a.checks[i];const {invoked:bi,...br}=b.checks[i];assert.deepEqual(ar,br,probes[i][0])}
  assert.equal(a.invocations,236);assert.equal(b.invocations,22);assert.equal(a.offlineInvocations,181);assert.equal(b.offlineInvocations,22);
  if(process.env.BFIT_ROUTING_BROWSER==="1"){assert(a.browser&&b.browser);assert(b.browser.installWorker<a.browser.installWorker);console.log("BFIT_ROUTING_BROWSER_COMPARISON_PASS "+JSON.stringify({baseline:a.browser,selective:b.browser,deploy:false}));}
  console.log("BFIT_LOCAL_SELECTIVE_ROUTING_PASS "+JSON.stringify({candidateSeal:sha(inventoryBytes),assets:236,offline:181,broad:a.invocations,selective:b.invocations,broadOffline:a.offlineInvocations,selectiveOffline:b.offlineInvocations,probes:probes.length,deploy:false,productionChanged:false,releaseAdmission:false}));
}finally{rmSync(work,{recursive:true,force:true})}
