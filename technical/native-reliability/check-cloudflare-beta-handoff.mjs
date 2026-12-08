// Independent layout/HTTP evidence checker. Self-test uses loopback only.
// Live mode is read-only, explicitly requested, and checks the approved origin.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
const root="cloudflare-beta-handoff",report=JSON.parse(readFileSync(root+"/host-readback-contract.json","utf8")),sha=b=>createHash("sha256").update(b).digest("hex");
const final=process.env.BFIT_FINAL_CANDIDATE==="1";
assert.equal(report.candidateSeal,final?"3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee":"4471e7394815384a84f1f5029c04271f7df7b8ef3b05909b5bb7b195a2513a11");
if(process.argv.includes("--live"))assert(final,"Only final candidate is eligible for live readback");
assert.equal(report.deploy,false);assert.equal(report.releaseAdmission,false);
const map=new Map(report.entries.map(e=>["/"+e.path,e]));
assert.equal(map.size,90);
const mime=p=>p.endsWith(".html")?"text/html":p.endsWith(".webmanifest")?"application/manifest+json":p.endsWith(".png")?"image/png":p.endsWith(".css")?"text/css":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
async function inspect(origin){
 let checks=0;
 for(const [path,e] of map){
  const r=await fetch(origin+path,{redirect:"manual",signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200,path);assert(!r.headers.has("set-cookie"),path);
  const b=Buffer.from(await r.arrayBuffer());assert.equal(b.length,e.bytes,path);assert.equal(sha(b),e.sha256,path);
  for(const [k,v] of Object.entries(report.headers))assert.equal(r.headers.get(k),v,path+" "+k);
  const t=r.headers.get("content-type")||"";if(/\.m?js$/.test(path))assert.match(t,/^(?:text|application)\/javascript\b/);else if(path.endsWith(".webmanifest"))assert.match(t,/^application\/(?:manifest\+json|json)\b/);else if(mime(path)!=="application/octet-stream")assert(t.startsWith(mime(path)),path+" "+t);
  if(path===report.basePath+"install-worker.js")assert.equal(r.headers.get("service-worker-allowed"),report.workerScope);
  checks++;
 }
 for(const path of report.forbiddenPaths){const r=await fetch(origin+path,{redirect:"manual",signal:AbortSignal.timeout(15000)});assert.equal(r.status,404,path);checks++;}
 return checks;
}
if(process.argv.includes("--live")){
 assert.equal(process.argv.length,3,"No arbitrary host overrides");
 console.log(JSON.stringify({checks:await inspect(report.origin),origin:report.origin,candidateSeal:report.candidateSeal,scope:"read-only exact asset/header and missing-route checks; not physical-device or authority admission",releaseAdmission:false}));
}else{
 let fault=null;
 const server=createServer((req,res)=>{
  const e=map.get(req.url);if(!e){res.writeHead(404);res.end("Not found");return;}
  const h={...report.headers,"Content-Type":mime(req.url)};
  if(req.url===report.basePath+"install-worker.js")h["Service-Worker-Allowed"]=report.workerScope;
  if(fault==="header")h["Cache-Control"]="public";
  res.writeHead(200,h);
  const raw=readFileSync(root+"/assets/"+e.path);res.end(fault==="bytes"?Buffer.concat([raw,Buffer.from("x")]):raw);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
 try{const checks=await inspect(origin);fault="header";await assert.rejects(()=>inspect(origin));fault="bytes";await assert.rejects(()=>inspect(origin));console.log(JSON.stringify({checks:checks+2,scope:"loopback readback contract rehearsal only",releaseAdmission:false,deploy:false}));}
 finally{await new Promise(r=>server.close(r));}
}
