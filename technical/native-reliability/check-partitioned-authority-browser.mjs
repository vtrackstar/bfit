import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const source=readFileSync(new URL("./partitioned-authority-diagnostic.mjs",import.meta.url));
const server=createServer((q,r)=>{if(q.url==="/engine.mjs"){r.setHeader("Content-Type","text/javascript");r.end(source);}else{r.setHeader("Content-Type","text/html");r.end("<!doctype html><title>Private storage experiment</title>");}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port;
let checks=0;const ck=(v,m)=>{assert(v,m);checks++},results=[];
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();try{for(const target of [100,1000,5000]){
  const ctx=await browser.newContext(),p=await ctx.newPage();await p.goto(url);
  const result=await p.evaluate(async n=>{
   const m=await import("/engine.mjs"),key="bfit-glutes-v1",hold="bfit-safety-v1:hold:synthetic";
   const receipts=Array.from({length:n},(_,i)=>{const id="00000000-0000-4000-8000-"+i.toString(16).padStart(12,"0");return ["bfit-fixture-receipt:"+id,JSON.stringify({id,action:JSON.stringify({kind:"synthetic-growth",i}),revision:1})];});
   const s={schema:1,revision:1,quarantined:false,rows:[[key,JSON.stringify({fictionalWeight:20})],...receipts]};
   await m.seed(indexedDB,s,true);const start=await m.inspect(indexedDB),times=[];let bytes=0,puts=0,revision=1;
   for(let i=0;i<20;i++){const t=performance.now(),v=21+i%2;const r=await m.mutate(indexedDB,{expectedRevision:revision,decide:store=>{store.setItem(key,JSON.stringify({fictionalWeight:v}));return {ok:true};}});if(!r.ok)throw Error("Save failed");revision=r.revision;const confirmed=await m.inspect(indexedDB);if(JSON.parse(confirmed.rows[0][1]).fictionalWeight!==v)throw Error("Wrong value");times.push(performance.now()-t);bytes+=r.logicalBytes;puts+=r.puts;}
   const after=await m.inspect(indexedDB),stale=await m.mutate(indexedDB,{expectedRevision:1,decide:()=>{throw Error("Must not run");}});
   let aborted=false;try{await m.mutate(indexedDB,{expectedRevision:revision,injectAbort:true,decide:store=>{store.setItem(key,"changed");store.setItem(hold,"concern");return {ok:true};}});}catch{aborted=true;}
   const exactAbort=JSON.stringify(after)===JSON.stringify(await m.inspect(indexedDB));
   const both=await m.mutate(indexedDB,{expectedRevision:revision,decide:store=>{store.setItem(key,"interrupted");store.setItem(hold,"concern");return {ok:true};}});
   const final=await m.inspect(indexedDB);
   const move=await m.mutate(indexedDB,{expectedRevision:both.revision,decide:store=>{const val=store.getItem(key);store.removeItem(key);store.setItem(key,val);return {ok:true};}});
   const reordered=await m.inspect(indexedDB);
   times.sort((a,b)=>a-b);
   return {startExact:JSON.stringify(start)===JSON.stringify(s),receiptsExact:JSON.stringify(after.rows.slice(1))===JSON.stringify(receipts),revision,stale,aborted,exactAbort,both:both.ok&&final.rows[0][1]==="interrupted"&&final.rows.at(-1)[0]===hold,order:move.ok&&reordered.rows.at(-1)[0]===key&&reordered.rows.at(-2)[0]===hold,bytes,puts,p95Ms:times[18],medianMs:times[9],snapshotBytes:new TextEncoder().encode(JSON.stringify(after)).length,final:reordered};
  },target);
  ck(result.startExact&&result.receiptsExact&&result.revision===21,engine+" exact seed and 20 saves");
  ck(!result.stale.ok&&result.stale.puts===0,engine+" stale refused");
  ck(result.aborted&&result.exactAbort,engine+" forced abort exact preservation");
  ck(result.both,engine+" record and safety atomic");
  ck(result.order,engine+" canonical ordering survives reinsertion");
  ck(result.puts===40&&result.bytes<10000,engine+" bounded logical write payload");
  await p.reload();const persisted=await p.evaluate(async()=>{const m=await import("/engine.mjs");return m.inspect(indexedDB);});ck(JSON.stringify(persisted)===JSON.stringify(result.final),engine+" exact reload");
  const {final,...report}=result;results.push({engine,target,...report});console.log("PARTITIONED-GROWTH "+JSON.stringify({engine,target,...report}));await ctx.close();
 }}finally{await browser.close();}
}}finally{await new Promise(r=>server.close(r));}
assert.equal(checks,63);console.log(JSON.stringify({checks,syntheticMutations:180,scope:"isolated row storage; not native controller integration or physical writes",releaseAdmission:false}));
