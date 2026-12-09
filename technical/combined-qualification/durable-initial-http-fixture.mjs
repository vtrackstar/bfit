// CI-only private loopback HTTP harness. The trusted Node test stages actual
// reviewed native bytes; browsers never supply a claimed native proof or raw rows.
// No hosted route, real authentication, account creation or release authority.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
const cookie="bfit_durable_fixture";
const secret=()=>randomBytes(32).toString("hex");
const enabled=()=>process.env.CI==="true"&&process.env.BFIT_COMBINED_DURABLE_HTTP==="1"&&process.env.BFIT_NATIVE_DURABLE_REHEARSAL==="1";
export function createDurableInitialHttpFixture(){
 assert(enabled());
 let origin,path;const tickets=new Map();let posts=0,reads=0,commits=0,replays=0,denied=0;
 function response(r,code,data){r.writeHead(code,{"Content-Type":"application/json","Cache-Control":"private, no-store, max-age=0","Vary":"Cookie","X-Content-Type-Options":"nosniff"});r.end(JSON.stringify(data));}
 function stage({confirmed,snapshot,rows,competing=false}){
  assert.equal(confirmed.status,"initial-link-evidence-reviewed");
  assert(!confirmed.uploadAuthorized&&!confirmed.restoreAuthorized&&!confirmed.applyAuthorized&&!confirmed.releaseAdmission);
  assert.equal(confirmed.binding.recordCount,9);assert.equal(confirmed.binding.sourceRevision,snapshot.revision);
  const id=secret(),session=secret(),csrf=secret();
  tickets.set(id,{session,csrf,expires:Date.now()+120000,competing,lost:false,packet:structuredClone({kind:"fictional-native-roundtrip-v1",binding:confirmed.binding,snapshot,rows})});
  return {id,session,csrf};
 }
 function call(t,mode){
  return JSON.parse(execFileSync("python",["-m","technical.backend.run_actual_native_initial_roundtrip"],{input:JSON.stringify(t.packet),encoding:"utf8",timeout:30000,maxBuffer:10*1024*1024,env:{...process.env,BFIT_INITIAL_HTTP_FIXTURE_OPERATION:mode},stdio:["pipe","pipe","pipe"]}));
 }
 function handle(q,r,u){
  if(u.pathname!==path)return false;
  const deny=()=>{denied++;response(r,403,{status:"review-required"});};
  if(u.search||!["GET","POST"].includes(q.method)){deny();return true;}
  const t=tickets.get(q.headers["x-bfit-review-ticket"]);
  const session=(q.headers.cookie||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookie+"="))?.slice(cookie.length+1);
  if(!t||!session||session!==t.session||Date.now()>t.expires){deny();return true;}
  if(q.method==="POST"&&(q.headers.origin!==origin||q.headers["x-bfit-csrf"]!==t.csrf||q.headers["content-length"]!=="0"||q.headers["transfer-encoding"])){deny();return true;}
  try{
   if(q.method==="GET"){reads++;response(r,200,call(t,"readback"));return true;}
   posts++;const result=call(t,t.competing?"competing":"commit");
   if(t.competing){assert.equal(result.status,"review-required");response(r,409,result);return true;}
   if(result.status==="fictional-initial-nine-committed"){
    commits++;assert(!t.lost);t.lost=true;
    // A real database commit has returned. Deliberately interrupt its HTTP ack.
    r.writeHead(200,{"Content-Type":"application/json","Cache-Control":"private, no-store, max-age=0","Content-Length":"128"});
    r.write('{"status":',()=>setTimeout(()=>r.destroy(),30));return true;
   }
   assert.equal(result.status,"fictional-initial-replay-noop");replays++;response(r,200,result);return true;
  }catch{response(r,500,{status:"fixture-failure"});return true;}
 }
 return {bind(o,p){origin=o;path=p+"private/qualification/initial";},stage,handle,path:()=>path,expire(id){const t=tickets.get(id);assert(t);t.expires=0;},stats:()=>({posts,reads,commits,replays,denied}),clear(){tickets.clear();}};
}
export async function qualifyDurableInitialHttp({local,browser,c,p,confirmed,snapshot,rows,cacheBefore,getSnapshot}){
 const f=local.privateFixture;assert(f&&enabled());
 const origin=new URL(local.base).origin,path=f.path(),first=f.stage({confirmed,snapshot,rows});
 const set=async(ctx,t)=>{await ctx.clearCookies();if(t)await ctx.addCookies([{name:cookie,value:t.session,url:origin,httpOnly:true,sameSite:"Strict"}]);};
 const request=(page,t,method="GET",csrf=t.csrf)=>page.evaluate(async({path,ticket,csrf,method})=>{
  try{
   const r=await fetch(path,{method,credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"X-BFit-Review-Ticket":ticket,...(method==="POST"?{"X-BFit-CSRF":csrf}:{})},...(method==="POST"?{body:""}:{})});
   let data=null;try{data=await r.json()}catch{}return {code:r.status,data,policy:r.headers.get("cache-control")};
  }catch{return {code:0,data:null};}
 },{path,ticket:t.id,csrf,method});
 const verify=async()=>{assert.deepEqual(await getSnapshot(p),snapshot);assert.deepEqual(await local.cacheFingerprint(p),cacheBefore);};
 await set(c,first);
 assert(await p.evaluate(name=>!document.cookie.includes(name),cookie));
 const empty=await request(p,first);assert.equal(empty.code,200);assert.equal(empty.data.export.status,"no_snapshot");assert.deepEqual(empty.data.counts,[0,0,0,0]);
 assert.equal((await request(p,first,"POST","wrong")).code,403);
 await set(c,null);assert.equal((await request(p,first,"POST")).code,403);await set(c,first);
 const before=f.stats();
 await c.setOffline(true);local.disconnect(true);
 try{const x=await request(p,first,"POST");assert.equal(x.code,0);assert.deepEqual(f.stats(),before);await verify();}
 finally{await c.setOffline(false);local.disconnect(false);}
 const lost=await request(p,first,"POST");assert((lost.code===0||lost.code===200)&&lost.data===null);
 assert.equal(f.stats().commits,1);assert.equal(f.stats().posts,before.posts+1);
 const read=await request(p,first);assert.equal(read.code,200);assert(read.policy.includes("no-store"));
 assert.deepEqual(read.data.export.record.payload,rows);assert.equal(read.data.export.record.revision,1);assert.equal(read.data.export.restoreAuthorized,false);
 assert.equal(read.data.counts[0],1);assert.equal(read.data.counts[1],1);assert.equal(read.data.counts[3],9);assert.equal(f.stats().posts,before.posts+1);
 const replay=await request(p,first,"POST");assert.equal(replay.code,200);assert.equal(replay.data.status,"fictional-initial-replay-noop");assert.deepEqual(replay.data.counts,read.data.counts);
 const other=f.stage({confirmed,snapshot,rows,competing:true}),second=await browser.newContext({viewport:{width:390,height:844}});
 try{
  await set(second,other);const q=await second.newPage();await q.goto(local.base+"app/index.html");
  assert.equal((await request(q,first)).code,403);
  const conflict=await request(q,other,"POST");assert.equal(conflict.code,409);assert.equal(conflict.data.status,"review-required");assert.deepEqual(conflict.data.counts,read.data.counts);
  f.expire(other.id);assert.equal((await request(q,other)).code,403);
 }finally{await second.close();}
 const after=await request(p,first);assert.deepEqual(after.data,read.data);assert.equal(f.stats().commits,1);assert.equal(f.stats().replays,1);
 await verify();f.expire(first.id);assert.equal((await request(p,first)).code,403);await set(c,null);
 await verify();
 console.log(JSON.stringify({audit:"installed-native-durable-http-initial",records:rows.length,revision:1,commits:1,replays:1,postCommitLostAcknowledgement:true,readOnlyReconciled:true,secondContextStaleIntentDenied:true,expiredTicketDenied:true,originalAuthorityAndCacheExact:true,scope:"CI loopback and disposable PostgreSQL; not provider or production"}));
 // Only the trusted CI orchestration consumes this exact read-only export.
 return structuredClone(after.data.export);
}
