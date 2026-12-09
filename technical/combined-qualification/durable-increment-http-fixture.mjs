// CI-only first subsequent workout revision over a real loopback HTTP route.
// No production route, raw client-supplied proof, hosted account or restore.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
const cookie="bfit_increment_fixture",secret=()=>randomBytes(32).toString("hex");
export function createDurableIncrementHttpFixture(){
 assert(process.env.CI==="true"&&process.env.BFIT_COMBINED_DURABLE_HTTP==="1"&&process.env.BFIT_NATIVE_DURABLE_REHEARSAL==="1");
 let origin,path,transport;const tickets=new Map();let commits=0,replays=0,posts=0,reads=0,denied=0;
 function bind(o,p){origin=o;path=p+"private/qualification/increment";transport=path+"-transport";}
 function stage(packet,competing=false){
  assert.equal(packet.kind,"fictional-native-increment-v1");assert.equal(packet.binding.baseRevision,1);assert.equal(packet.binding.recordCount,9);assert.equal(packet.explicit,true);
  const id=secret(),session=secret(),csrf=secret();
  tickets.set(id,{session,csrf,expires:Date.now()+120000,packet:structuredClone(packet),competing});
  return {id,session,csrf};
 }
 function call(t,mode){return JSON.parse(execFileSync("python",["-m","technical.backend.run_actual_native_increment_roundtrip"],{input:JSON.stringify(t.packet),encoding:"utf8",timeout:30000,maxBuffer:10*1024*1024,env:{...process.env,BFIT_INCREMENT_HTTP_FIXTURE_OPERATION:mode},stdio:["pipe","pipe","pipe"]}));}
 function reply(r,status,data){r.writeHead(status,{"Content-Type":"application/json","Cache-Control":"private, no-store, max-age=0","Vary":"Cookie","X-Content-Type-Options":"nosniff"});r.end(JSON.stringify(data));}
 function handle(q,r,u){
  if(u.pathname===transport&&q.method==="GET"&&!u.search){r.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; connect-src 'self'"});r.end("<!doctype html><title>Private fictional transport</title>");return true;}
  if(u.pathname!==path)return false;
  const deny=()=>{denied++;reply(r,403,{status:"review-required"});return true;};
  if(u.search||!["GET","POST"].includes(q.method))return deny();
  const t=tickets.get(q.headers["x-bfit-review-ticket"]),session=(q.headers.cookie||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookie+"="))?.slice(cookie.length+1);
  if(!t||session!==t.session||Date.now()>t.expires)return deny();
  if(q.method==="POST"&&(q.headers.origin!==origin||q.headers["x-bfit-csrf"]!==t.csrf||q.headers["content-length"]!=="0"||q.headers["transfer-encoding"]))return deny();
  try{
   if(q.method==="GET"){reads++;reply(r,200,call(t,"readback"));return true;}
   posts++;const result=call(t,t.competing?"competing":"commit");
   if(t.competing){assert.equal(result.status,"review-required");reply(r,409,result);return true;}
   if(result.status==="fictional-increment-committed"){commits++;r.writeHead(200,{"Content-Type":"application/json","Cache-Control":"private, no-store","Content-Length":"128"});r.write('{"status":',()=>setTimeout(()=>r.destroy(),30));return true;}
   assert.equal(result.status,"fictional-increment-replay-noop");replays++;reply(r,200,result);return true;
  }catch{reply(r,500,{status:"fixture-failure"});return true;}
 }
 return {bind,stage,handle,path:()=>path,transport:()=>transport,expire(id){tickets.get(id).expires=0;},stats:()=>({commits,replays,posts,reads,denied}),clear(){tickets.clear();}};
}
export async function qualifyDurableIncrementHttp({local,context,packet,verify,rival}){
 const f=local.incrementFixture;assert(f);const origin=new URL(local.base).origin,path=f.path(),url=origin+f.transport(),first=f.stage(packet);
 const set=async (t,ctx=context)=>{await ctx.clearCookies();if(t)await ctx.addCookies([{name:cookie,value:t.session,url:origin,httpOnly:true,sameSite:"Strict"}]);};
 const p=await context.newPage();
 // Private restored-native context uses a route interceptor. Only these two
 // exact loopback URLs are allowed through, not a general network bypass.
 try{
  await p.route(u=>u.href===url||u.href===origin+path,r=>r.continue());
  await p.goto(url);await set(first);
  const request=(t,method="GET",csrf=t.csrf,page=p)=>page.evaluate(async({path,ticket,csrf,method})=>{
   try{const r=await fetch(path,{method,credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"X-BFit-Review-Ticket":ticket,...(method==="POST"?{"X-BFit-CSRF":csrf}:{})},...(method==="POST"?{body:""}:{})});let data=null;try{data=await r.json()}catch{}return {code:r.status,data,policy:r.headers.get("cache-control")};}catch{return {code:0,data:null};}
  },{path,ticket:t.id,csrf,method});
  assert(await p.evaluate(name=>!document.cookie.includes(name),cookie));
  const before=await request(first);assert.equal(before.code,200);assert.equal(before.data.status,"not-committed");assert.equal(before.data.revision,1);assert.equal(before.data.blobs,9);
  assert.equal((await request(first,"POST","invalid")).code,403);await set(null);assert.equal((await request(first,"POST")).code,403);await set(first);
  const stats=f.stats();
  await context.setOffline(true);local.disconnect(true);
  try{assert.equal((await request(first,"POST")).code,0);assert.deepEqual(f.stats(),stats);}finally{await context.setOffline(false);local.disconnect(false);}
  await verify();
  const lost=await request(first,"POST");assert((lost.code===0||lost.code===200)&&lost.data===null);assert.equal(f.stats().commits,1);
  const read=await request(first);assert.equal(read.code,200);assert(read.policy.includes("no-store"));assert.equal(read.data.latest.latestRevision,2);assert.equal(read.data.blobs,before.data.blobs+1);assert.deepEqual(read.data.latest.record.payload,packet.rows);assert.deepEqual(read.data.parent.record.payload,before.data.latest.record.payload);assert.equal(f.stats().posts,stats.posts+1);
  const replay=await request(first,"POST");assert.equal(replay.code,200);assert.equal(replay.data.status,"fictional-increment-replay-noop");
  // Rival contains a separately reviewed, actually edited local history at
  // the same base. Never fabricate conflict by changing a digest or revision.
  assert(rival&&rival.context!==context);assert.equal(rival.packet.binding.baseRevision,1);
  assert.notEqual(rival.packet.binding.candidateDigest,packet.binding.candidateDigest);
  assert.notDeepEqual(rival.packet.rows,packet.rows);
  const competing=f.stage(rival.packet,true),q=await rival.context.newPage();
  try{
   await q.route(u=>u.href===url||u.href===origin+path,r=>r.continue());await q.goto(url);
   await set(competing,rival.context);assert.equal((await request(first,"GET",first.csrf,q)).code,403);
   const held=await request(competing,"POST",competing.csrf,q);assert.equal(held.code,409);assert.equal(held.data.revision,2);assert.equal(held.data.blobs,read.data.blobs);
   f.expire(competing.id);assert.equal((await request(competing,"GET",competing.csrf,q)).code,403);
   await rival.verify(read.data.latest.record);
  }finally{await set(null,rival.context);await q.close();}
  await set(first);const after=await request(first);assert.deepEqual(after.data,read.data);assert.equal(f.stats().commits,1);assert.equal(f.stats().replays,1);
  f.expire(first.id);assert.equal((await request(first)).code,403);await verify();
  console.log(JSON.stringify({audit:"restored-native-first-increment-http",revision:2,records:9,additionalBlobs:1,postCommitLostAcknowledgement:true,readOnlyReconciled:true,explicitReplayNoop:true,staleCompetingIntentDenied:true,distinctNativeRival:true,separateBrowserContext:true,sourceUnchanged:true,scope:"private restored browser context, loopback transport, disposable PostgreSQL"}));
  return structuredClone(after.data);
 }finally{await set(null);await p.close();}
}
