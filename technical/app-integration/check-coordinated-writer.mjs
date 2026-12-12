import {chromium,firefox,webkit} from "playwright";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const module=readFileSync(new URL("./coordinated-writer.fixture.mjs",import.meta.url));
const authority=readFileSync(new URL("../native-reliability/common-transaction.fixture.mjs",import.meta.url));
const server=createServer((req,res)=>{if(req.url==="/authority.mjs"){res.setHeader("Content-Type","text/javascript");return res.end(authority);}if(req.url==="/writer.mjs"){res.setHeader("Content-Type","text/javascript");return res.end(module);}res.setHeader("Content-Type","text/html");res.end("<!doctype html><title>Fictional writer diagnostic</title>");});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port;
const checks=[];
const verify=(name,test)=>{assert(test,name);checks.push(name);};
try{for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();try{
 const ctx=await browser.newContext();const a=await ctx.newPage(),b=await ctx.newPage();
 for(const p of [a,b]){
  await p.goto(url);
  await p.evaluate(async()=>{const {createFixtureWriter}=await import("/writer.mjs");window.makeWriter=(patch={})=>createFixtureWriter({storage:localStorage,locks:navigator.locks,inspectSafety:()=>({ok:true,blocked:localStorage.getItem("fixture-hold")==="yes"}),validate:(current,next,kind)=>{try{const n=JSON.parse(next),c=current===null?[]:JSON.parse(current);return Array.isArray(n)&&n.every(x=>/^fixture-[a-z]+$/.test(x))&&(kind==="restore"||c.every((x,i)=>n[i]===x));}catch{return false;}},admitted:true,contextVerified:true,...patch});window.writer=makeWriter();});
 }
 const key="bfit-fixture-write:example",one='["fixture-a"]',two='["fixture-a","fixture-b"]',three='["fixture-a","fixture-c"]';
 const commit=(p,patch)=>p.evaluate(x=>writer.commit(x),{key,expected:null,next:one,kind:"native-save",confirmed:true,freshVerified:true,...patch});
 verify(name+" unknown freshness refuses initialization",(await commit(a,{freshVerified:false})).status==="held");
 verify(name+" initialize",(await commit(a,{})).status==="fixture-acknowledged");
 // The lock/localStorage experiment is not a transactional authority.
 // Concurrent acknowledgement is qualified against the existing shared IDB core.
 await a.evaluate(async()=>{const m=await import("/authority.mjs");await m.initializeFixture(indexedDB,true);});
 const atomic=(page,next)=>page.evaluate(async next=>{
  const m=await import("/authority.mjs");
  return m.mutateFixture(indexedDB,{expectedRevision:0,decide:s=>{s.setItem("bfit-first-pushup-v1",next);return {ok:true};}});
 },next);
 const both=await Promise.all([atomic(a,two),atomic(b,three)]);
 verify(name+" simultaneous transactional writers exactly one acknowledged",both.filter(x=>x.ok===true).length===1);
 const stored=await b.evaluate(async()=>{const m=await import("/authority.mjs");return m.inspectFixture(indexedDB);});
 verify(name+" winning record preserved",stored.status==="ready"&&stored.snapshot.revision===1&&[two,three].includes(stored.snapshot.rows.find(([k])=>k==="bfit-first-pushup-v1")?.[1]));
 verify(name+" stale transactional writer refused",(await atomic(b,one)).ok===false);
 // Remaining localStorage checks are single-observer fault diagnostics only.
 const current=await a.evaluate(k=>localStorage.getItem(k),key);
 await b.waitForFunction(({key,current})=>localStorage.getItem(key)===current,{key,current});
 verify(name+" older backup refuses replacement",(await commit(b,{expected:current,next:one,kind:"restore"})).status==="held");
 verify(name+" native history prefix enforced",(await commit(a,{expected:current,next:"[]"})).status==="held");
 verify(name+" original bytes retained",await b.evaluate(k=>localStorage.getItem(k),key)===current);
 await a.evaluate(()=>localStorage.setItem("fixture-hold","yes"));
 await b.waitForFunction(()=>localStorage.getItem("fixture-hold")==="yes");
 verify(name+" active safety hold blocks write",(await commit(b,{expected:current,next:current})).status==="held");
 await a.evaluate(()=>localStorage.removeItem("fixture-hold"));
 verify(name+" unknown locks fail closed",await a.evaluate(async x=>(await makeWriter({locks:null}).commit(x)).status==="held",{key,expected:current,next:current,kind:"native-save",confirmed:true}));
 verify(name+" unadmitted context fails closed",await a.evaluate(async x=>(await makeWriter({admitted:false}).commit(x)).status==="held",{key,expected:current,next:current,kind:"native-save",confirmed:true}));
 verify(name+" storage exception fails closed",await a.evaluate(async x=>(await makeWriter({storage:{getItem(){throw Error("fixture fault")}}}).commit(x)).status==="held",{key,expected:current,next:current,kind:"native-save",confirmed:true}));
 verify(name+" failed readback held",await a.evaluate(async x=>{const w=makeWriter({storage:{getItem:()=>null,setItem(){}}});return (await w.commit(x)).status==="held"&&(await w.commit(x)).status==="held";},{key:"bfit-fixture-write:fault",expected:null,next:one,kind:"native-save",confirmed:true,freshVerified:true}));
 verify(name+" explicit confirmation required",(await commit(a,{expected:current,next:current,confirmed:false})).status==="held");
 await ctx.close();
 }finally{await browser.close();}
}}finally{server.close();}
console.log(JSON.stringify({passed:checks.length,checks,releaseAdmission:false,scope:"shared IndexedDB concurrent authority plus legacy single-observer faults; legacy writers not admitted"},null,2));
