// Fictional desktop rehearsal only. Never expose this listener to a LAN or public host.
import {readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {fileURLToPath,pathToFileURL} from "node:url";
const sha=b=>createHash("sha256").update(b).digest("hex");
const prefix="/bfit/app-rehearsal/";
const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript; charset=utf-8":p.endsWith(".css")?"text/css; charset=utf-8":p.endsWith(".json")?"application/json":"application/octet-stream";
export async function startLocalRehearsal({root,workerPath,port=8765}){
 const raw=readFileSync(join(root,"app/package-inventory.json")),inventory=JSON.parse(raw);
 if(inventory.releaseAdmission!==false||!inventory.scope.includes("private consolidated nutrition rehearsal"))throw Error("Wrong diagnostic package");
 const original=new Map();
 for(const e of inventory.entries){
  if(!e.path.split("/").every(s=>/^[A-Za-z0-9_.-]+$/.test(s)&&s!=="."&&s!=="..")||original.has(e.path))throw Error("Invalid path");
  const b=readFileSync(join(root,e.path));if(b.length!==e.bytes||sha(b)!==e.sha256)throw Error("Package integrity failure");
  if(!e.path.startsWith("offline/"))original.set(e.path,b);
 }
 const workerSource=readFileSync(workerPath,"utf8");
 let bytes=new Map(),worker,origin,disconnected=false;
 const requests=[];
 const server=createServer((req,res)=>{
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("X-Robots-Tag","noindex, nofollow");res.setHeader("Referrer-Policy","no-referrer");
  const deny=code=>{res.writeHead(code);res.end();};
  if(req.headers.host!==new URL(origin).host)return deny(403);
  const u=new URL(req.url,origin);
  if(disconnected){requests.push({method:req.method,path:u.pathname,query:u.search});return deny(503);}
  if(req.method!=="GET"||u.search||u.origin!==origin)return deny(404);
  if(u.pathname==="/"){res.setHeader("Content-Type",mime("start.html"));return res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFit local fictional test</title><main><h1>BFit local fictional test</h1><p>Use made-up records only. This is not a production app or private account service.</p><p><a href="'+prefix+'app/index.html">Open training and nutrition</a></p><button id="offline">Prepare offline test</button><p id="status" role="status"></p><script type="module" src="/prepare-offline.mjs"></script></main></html>');}
  if(u.pathname==="/prepare-offline.mjs"){res.setHeader("Content-Type",mime("x.mjs"));return res.end('document.getElementById("offline").onclick=async()=>{const s=document.getElementById("status");try{const r=await navigator.serviceWorker.register("'+prefix+'training-worker-diagnostic.js",{scope:"'+prefix+'"});const w=r.installing||r.waiting||r.active;if(!w)throw Error("No worker");if(w.state!=="activated")await new Promise((resolve,reject)=>{w.addEventListener("statechange",()=>{if(w.state==="activated")resolve();if(w.state==="redundant")reject(Error("Installation failed"));});});s.textContent="Offline package prepared. Open training and nutrition.";}catch{s.textContent="Offline preparation failed. Keep your existing records.";}};');}
  if(!u.pathname.startsWith(prefix))return deny(404);
  const p=u.pathname.slice(prefix.length);
  if(p==="training-worker-diagnostic.js"){res.setHeader("Content-Type",mime(p));return res.end(worker);}
  const b=bytes.get(p);if(!b)return deny(404);res.setHeader("Content-Type",mime(p));res.end(b);
 });
 await new Promise((ok,no)=>{server.once("error",no);server.listen(port,"127.0.0.1",ok);});
 origin="http://127.0.0.1:"+server.address().port;
 for(const [p,v] of original){let b=v;if(/\.m?js$/.test(p))b=Buffer.from(v.toString().replaceAll('"https://vtrackstar.github.io"','"'+origin+'"').replaceAll("'https://vtrackstar.github.io'","'"+origin+"'"));bytes.set(p,b);}
 const entries=[...bytes].map(([path,b])=>({path,bytes:b.length,sha256:sha(b)})),cohort={id:sha(JSON.stringify(entries)),entries};
 worker="const COHORT="+JSON.stringify(cohort)+";\n"+workerSource;
 return {origin,base:origin+prefix,cohort,sourceDigest:sha(raw),disconnect(){disconnected=true;},reconnect(){disconnected=false;},requests,async close(){server.closeAllConnections();await new Promise(r=>server.close(r));}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const dir=fileURLToPath(new URL(".",import.meta.url));
 const runner=await startLocalRehearsal({root:resolve(process.argv[2]||join(dir,"application")),workerPath:resolve(process.argv[3]||join(dir,"training-offline-worker-diagnostic.js"))});
 console.log("Fictional local desktop test: "+runner.origin+" — Ctrl+C to stop. Do not tunnel or expose this server.");
}
