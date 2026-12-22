// Server-only private asset handler candidate. No public static fallback.
import {createHash} from "node:crypto";
import {readFile, lstat, realpath} from "node:fs/promises";
import {resolve,sep} from "node:path";
import {reviewRestrictedNutrition} from "./restricted-device-admission.mjs";
const digest=b=>createHash("sha256").update(b).digest("hex");
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow, noarchive","Referrer-Policy":"no-referrer"};
const type=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript; charset=utf-8":p.endsWith(".css")?"text/css; charset=utf-8":p.endsWith(".json")?"application/json":"application/octet-stream";
const safe=p=>typeof p==="string"&&p.split("/").every(s=>/^[A-Za-z0-9_.-]+$/.test(s)&&s!=="."&&s!=="..");
export async function createRestrictedAssetHandler({root,candidate,evidence,verifySession,clock=Date.now}){
 if(typeof verifySession!=="function")throw Error("Server verifier required");
 const base=await realpath(root),raw=await readFile(resolve(base,"app/package-inventory.json")),inventory=JSON.parse(raw);
 if(inventory.releaseAdmission!==false||digest(raw)!==candidate?.artifact)throw Error("Unrecognized package");
 const entries=new Map();
 for(const e of inventory.entries){
  if(!safe(e.path)||entries.has(e.path)||!Number.isSafeInteger(e.bytes)||e.bytes<0||!/^[a-f0-9]{64}$/.test(e.sha256))throw Error("Invalid inventory");
  entries.set(e.path,e);
 }
 return async function handle(request){
  const deny=(status=404)=>new Response(null,{status,headers});
  try{
   if(request.method!=="GET"&&request.method!=="HEAD")return deny(405);
   // The host must supply a verifier that validates session credentials and
   // revocation against the existing identity provider, never request claims.
   const identity=await verifySession(request);
   const review=reviewRestrictedNutrition({candidate,identity,evidence,now:clock()});
   if(review.status!=="ready-for-server-admission-review")return deny(403);
   const url=new URL(request.url),path=url.pathname.slice(1);
   if(url.search||!safe(path)||!entries.has(path))return deny();
   const file=resolve(base,path),actual=await realpath(file);
   if(actual!==file||!actual.startsWith(base+sep)||(await lstat(file)).isSymbolicLink())return deny();
   const e=entries.get(path),b=await readFile(file);
   if(b.length!==e.bytes||digest(b)!==e.sha256)return deny(503);
   return new Response(request.method==="HEAD"?null:b,{headers:{...headers,"Content-Type":type(path),"Content-Length":String(b.length)}});
  }catch{return deny(503);}
 };
}
