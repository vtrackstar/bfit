// Loopback-only fictional HTTP probes. No production provider, training upload,
// account store, sync implementation or diagnostic routes in the sealed package.
import assert from "node:assert/strict";
const cookie="bfit_probe_subject";
const subjectA="fixture-cache-a",subjectB="fixture-cache-b";
const marker="bfit-private-probe-only";
export function createPrivateBoundaryProbe(prefix){
 const paths=["/v1/private/training-sync/context",prefix+"private/training-sync/context"];
 const calls=[];let lose=false;
 function handle(q,r,u){
  if(!paths.includes(u.pathname))return false;
  const m=(q.headers.cookie||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookie+"="));
  const subject=m?.slice(cookie.length+1);
  calls.push({method:q.method,path:u.pathname,subject:subject===subjectA||subject===subjectB?subject:null});
  r.setHeader("Cache-Control","private, no-store, max-age=0");
  r.setHeader("Vary","Cookie");
  r.setHeader("Content-Type","application/json");
  if(subject!==subjectA&&subject!==subjectB){r.writeHead(401);r.end(JSON.stringify({status:"expired"}));return true;}
  if(q.method==="GET"){r.end(JSON.stringify({subject,marker,environment:"synthetic",production_enabled:false}));return true;}
  if(q.method==="POST"&&lose){lose=false;q.on("end",()=>{r.writeHead(200,{"Content-Length":"128"});r.write('{"status":',()=>setTimeout(()=>r.destroy(),30));});q.resume();return true;}
  r.writeHead(405);r.end(JSON.stringify({status:"not-implemented"}));return true;
 }
 return {paths,calls,handle,loseNext(){lose=true;}};
}
async function cacheFingerprint(page){
 return page.evaluate(async()=>{
  const out=[];
  for(const n of (await caches.keys()).sort()){
   const c=await caches.open(n);
   for(const req of await c.keys()){
    const r=await c.match(req);if(!r)throw Error("Missing cached response");
    const b=await r.arrayBuffer(),h=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
    out.push([n,req.url,h,r.headers.get("cache-control"),r.headers.get("vary")]);
   }
  }
  return out.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 });
}
export async function qualifyPrivateBoundary({ctx,p,origin,privateProbe,read,expected,ck,label,setOffline}){
 const check=(v,m)=>ck(v,label+" private boundary: "+m);
 const initial=await cacheFingerprint(p),count=()=>privateProbe.calls.length;
 const start=count(),requests=privateProbe.paths;
 const setSubject=async value=>{await ctx.clearCookies();if(value)await ctx.addCookies([{name:cookie,value,url:origin,httpOnly:true,sameSite:"Strict"}]);};
 const request=(path,method="GET")=>p.evaluate(async({path,method})=>{
  try{
   const r=await fetch(path,{method,credentials:"same-origin",cache:"no-store",redirect:"error",...(method==="POST"?{body:"fictional-probe-no-training-data"}:{})});
   let data=null;try{data=await r.json()}catch{}
   return {code:r.status,data,policy:r.headers.get("cache-control")};
  }catch{return {code:0,data:null};}
 },{path,method});
 const exact=async()=>JSON.stringify(await cacheFingerprint(p))===JSON.stringify(initial);
 check(initial.length>0&&initial.every(x=>!requests.some(path=>new URL(x[1]).pathname===path)), "installed training and reading caches start without private paths");
 await setSubject(subjectA);
 const a=await Promise.all(requests.map(path=>request(path)));
 check(a.every(x=>x.code===200&&x.data?.subject===subjectA&&x.data?.marker===marker&&x.policy?.includes("no-store")), "both private URL boundaries reach server for A");
 check(count()===start+2,"A requests actually reach HTTP server");
 check(await exact(),"A private response never changes either cache");
 check(await p.evaluate(name=>!document.cookie.includes(name),cookie),"fictional session cookie inaccessible to document");
 setOffline(true);await ctx.setOffline(true);
 const beforeOffline=count();
 const off=await Promise.all(requests.map(path=>request(path)));
 check(off.every(x=>(x.code===0||x.code===503)&&!x.data?.subject),"disconnection cannot recover A response from cache");
 check(count()===beforeOffline,"offline private requests do not reach service");
 check(await exact(),"disconnection leaves cache bytes exact");
 await ctx.setOffline(false);setOffline(false);
 await setSubject(subjectB);
 const b=await Promise.all(requests.map(path=>request(path)));
 check(b.every(x=>x.code===200&&x.data?.subject===subjectB),"explicit reconnect as B returns only B");
 check(count()===beforeOffline+2,"B receives fresh network responses");
 await setSubject(null);
 const expired=await Promise.all(requests.map(path=>request(path)));
 check(expired.every(x=>x.code===401&&x.data?.status==="expired"),"expired session cannot read old A or B response");
 await setSubject(subjectB);
 const beforeLoss=count();privateProbe.loseNext();
 const lost=await request(requests[0],"POST");
 console.log(JSON.stringify({audit:"private-interruption",browser:label,status:lost.code,decoded:lost.data!==null,requests:count()-beforeLoss}));
 check((lost.code===0||lost.code===200)&&lost.data===null,"interrupted private POST has no valid acknowledgement");
 check(count()===beforeLoss+1&&privateProbe.calls.at(-1).method==="POST","one explicit POST reaches service, no automatic replay");
 await setSubject(null);
 check(await exact(),"all private and interrupted requests leave every cached response exact");
 check(JSON.stringify(await read())===JSON.stringify(expected),"all local rows, admission, receipts and revision remain unchanged");
 check(await p.evaluate(marker=>![...Object.values(localStorage),...Object.values(sessionStorage)].some(x=>String(x).includes(marker)),marker),"probe response not persisted by application in web storage");
}
