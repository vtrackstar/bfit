// Actual IndexedDB and existing shared safety ledger in all three diagnostic engines.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const root="http://127.0.0.1:8765",same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["normal","abort","postcommit","foreign"]){
  const ctx=await browser.newContext({timezoneId:"UTC"}),a=await ctx.newPage(),b=await ctx.newPage();
  for(const p of [a,b]){
   await p.goto(root+"/app-assembled/app/index.html");
   await p.evaluate(async()=>{
    const script=document.createElement("script");script.src="/paid-source/shared/safety-ledger.js";await new Promise((r,j)=>{script.onload=r;script.onerror=j;document.head.append(script);});
    const {openPersonalizedFixture,previewDigest}=await import("/technical/native-reliability/common-personalized-adapter.fixture.mjs");
    const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
    const ref={schema:1,kind:"personalized",planId:"fixture-plan",instanceId:"fixture-instance",revision:"fixture-rev",parentRevision:null,adapter:"fixture-personalized-adapter"};
    const row={id:"fixture-row-a",exercise:"fixture-exercise",unit:"reps",target:8};
    const snapshot={reference:ref,approval:"fixture-approval",sessions:[{id:"fixture-session",rows:[row,{...row,id:"fixture-row-b"}]}]};
    const owner="fixture-client";window.broker={owner,reference:ref,snapshot,exerciseIds:[row.exercise],approvedFixture:true,adapterAdmitted:true,eligibility:"active",termsMatched:true,paymentVerified:true,privateDeliveryVerified:true};
    window.f=openPersonalizedFixture({idb:indexedDB,L:BFitSafetyLedger,owner,resolve:()=>window.broker,confirmed:true});
    window.run=async(method,args)=>{try{return await f[method](...args)}catch(e){return {ok:false,error:String(e)}}};
    window.rawRef=JSON.stringify(ref);window.hash=previewDigest;window.mutate=mutateFixture;
   });
  }
  const run=(p,m,...args)=>p.evaluate(({m,args})=>window.run(m,args),{m,args});
  t((await run(a,"initialize"))===true,engine+" "+scenario+" initialize");
  const raw=await a.evaluate(()=>rawRef),q=await run(a,"preview",raw);
  t(q.ok&&q.preview.status==="preview",engine+" preview");
  const original=await run(a,"exportEvidence",true);t(original.snapshot.rows.length===0,"preview no storage writes");
  const digest=await a.evaluate(p=>hash(p),q.preview);
  const draft=await run(a,"prepare","activate",{raw,confirmed:true,previewHash:digest},q.revision);
  t(!!draft.id,"prepared durable activation");
  t(!(await run(b,"commit",draft,{...q.preview,version:99})).ok,"changed preview refused");
  const activated=await run(b,"commit",draft,q.preview);t(activated.ok&&activated.state.snapshots.length===1,"one verified activation");
  t((await run(a,"review")).status==="committed-receipt","matching receipt across tabs");
  t((await run(a,"acknowledge",true))===true,"explicit acknowledgement");
  const initial=await run(b,"inspect");
  const start=await run(a,"prepare","begin",{expected:initial.state.version,session:"fixture-session",attempt:"fixture-attempt",confirmed:true},initial.revision);
  const competing=await Promise.all([run(a,"commit",start),run(b,"commit",start)]);
  t(competing.filter(x=>x.ok).length===1,"competing starts exactly one");
  t((await run(b,"review")).status==="committed-receipt","start receipt");
  await run(b,"acknowledge",true);
  const open=await run(a,"inspect"),args={expected:open.state.version,row:"fixture-row-a",unit:"reps",actual:7,skipped:false};
  const log=await run(a,"prepare","record",args,open.revision);
  if(scenario==="abort"){
   await a.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=put.apply(this,a);this.transaction.abort();return r;};});
   t(!(await run(a,"commit",log)).ok,"injected transaction abort");
   t((await run(b,"review")).status==="no-matching-receipt","abort no verified receipt");
   const still=await run(b,"inspect");t(same(still.state,open.state),"abort retains exact previous state");
   t(!(await run(b,"acknowledge",true)).ok,"cannot discard unverified draft");
   t(!(await run(b,"prepare","record",args,still.revision)).ok,"no replacement draft");
  }else if(scenario==="foreign"){
   await b.evaluate(()=>mutate(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("first-5k","broad")}));
   t(!(await run(a,"commit",log)).ok,"foreign hold invalidates pending revision");
   const held=await run(b,"inspect");t(held.safety.blocked&&held.state.active.actual.length===0,"foreign hold no synthetic set");
   t((await run(b,"review")).status==="no-matching-receipt","stale action remains unconfirmed");
   t(!(await run(b,"acknowledge",true)).ok,"no unsafe replay clearance");
   const report=await run(b,"report","unsure");t(report.ok&&report.safety.active.some(x=>x.source==="first-5k")&&report.state.history[0].complete===false,"origin safety closes incomplete, foreign hold preserved");
  }else{
   const saved=await run(a,"commit",log);t(saved.ok&&saved.state.active.actual[0].actual===7,"actual recorded");
   if(scenario==="postcommit"){
    await a.close();t((await run(b,"review")).status==="committed-receipt","lost response recovered");
   }else t((await run(b,"review")).status==="committed-receipt","actual receipt");
   await run(b,"acknowledge",true);
   const reread=await run(b,"inspect");t(same(saved.state,reread.state),"exact journal replay");
   const pending=await run(b,"prepare","record",{expected:reread.state.version,row:"fixture-row-b",unit:"reps",actual:8,skipped:false},reread.revision);
   const concern=await run(b,"report","pain");t(concern.ok&&concern.safety.blocked&&concern.state.active===null&&concern.state.history[0].actual.length===1&&!concern.state.history[0].complete,"safety atomically archives confirmed work");
   t(!(await run(b,"commit",pending)).ok,"stale pending action cannot resume");
   t((await run(b,"review")).status==="no-matching-receipt","pending action remains unconfirmed");
  }
  const last=await run(b,"inspect");t(last.ok&&last.state.history.every(x=>!x.complete),"no false completion");
  t(await b.evaluate(()=>Object.keys(localStorage).length===0),"no legacy storage writes");
  await ctx.close();console.log("PERSONALIZED-TX "+engine+"/"+scenario+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"fictional shared transaction",releaseAdmission:false}));
