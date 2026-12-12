// Actual native Pistol journal and free safety ledger with strict synthetic transactions.
import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
const root="http://127.0.0.1:8765",day="2026-12-07";let groups=0;
const check=(v,name)=>{assert(v,name);groups++;};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
 const ctx=await browser.newContext(),a=await ctx.newPage(),b=await ctx.newPage();
 for(const p of [a,b]){
  // Neutral localhost document, not the live guide; no ordinary writer runs.
  await p.goto(root+"/free-source/technical/offline/native/transaction-fixture.html");
  await p.evaluate(async()=>{
   const load=async url=>{const script=document.createElement("script");script.src=url;await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});};
   const dir="/free-source/milestones/first-pistol-squat/";
   await load(dir+"engine.js");await load(dir+"adaptive-state.js");await load(dir+"journal.js");await load("/paid-source/shared/safety-ledger.js");
   const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");
   window.f=createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true});
   window.call=async(method,args)=>{try{return await f[method](...args)}catch(e){return {ok:false,error:String(e)}}};
  });
 }
 const call=(p,method,...args)=>p.evaluate(({method,args})=>window.call(method,args),{method,args});
 check(!(await call(a,"inspect")).ok,engine+" missing authority");
 check(await call(a,"initialize")===true,engine+" explicit initialization");
 check(!(await call(b,"initialize")).ok,engine+" no replacement");
 const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true};
 const profile={id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}};
 const cr=await call(a,"create",profile,0);check(cr.ok,engine+" native profile");
 const old=await a.evaluate(({j,day})=>BFitPistolJournal.encode(j,day).text,{j:cr.journal,day});
 const status={left:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},right:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true}};
 const session=cr.state.plan.sessions.find(s=>s.day===0);check(!!session,engine+" native scheduled session");
 const args=[day,session.id,status,{confirmReduced:true}];
 const starts=await Promise.all([call(a,"act","begin",args,cr.revision),call(b,"act","begin",args,cr.revision)]);
 check(starts.filter(x=>x.ok).length===1,engine+" competing starts");
 const started=starts.find(x=>x.ok);check(started.state.activeSession&&started.journal.actions.length===1,engine+" actual native attempt");
 const row=started.state.activeSession.sets[0];
 const input=await a.evaluate(row=>{const ex=BFitPistolEngine.EX[row.exercise];return {setId:row.id,attempted:row.target,controlled:row.target,quality:"controlled",pain:false,unsure:false,setup:{exercise:row.exercise,side:row.side,support:ex.support?"two-hands":"none",depth:"fictional controlled range",seatCm:ex.seat?40:null,wedgeCm:ex.wedge?2:null,weightKg:ex.weight?2:null,freeLeg:"near-straight",tempoSeconds:row.tempoSeconds}};},row);
 const logged=await call(a,"act","logSet",[input],started.revision);
 check(logged.ok&&logged.state.activeSession.records.length===1,engine+" native set recorded");
 check(!(await call(b,"act","logSet",[input],logged.revision)).ok,engine+" duplicate set denied");
 const before=await call(a,"exportEvidence",true);
 check(!(await call(b,"act","finish",[status,{forceIncomplete:true}],cr.revision)).ok,engine+" stale finish");
 check(JSON.stringify(before)===JSON.stringify(await call(b,"exportEvidence",true)),engine+" stale action unchanged");
 const report=await call(b,"report",{unsure:true},["left"]);
 check(report.ok&&report.safety.blocked&&report.state.legProgress.left.referralRequired&&report.state.activeSession.interrupted,engine+" canonical and native safety stop");
 const raw=await call(a,"exportEvidence",true);
 check(raw.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:"))&&raw.snapshot.rows.some(([k])=>k==="bfit-first-pistol-squat-v1"),engine+" atomic safety and journal");
 check(!(await call(a,"act","begin",args,report.revision)).ok,engine+" hold blocks begin");
 check(!(await call(a,"act","finish",[status,{savePartial:true}],report.revision)).ok,engine+" no completion under hold");
 const ended=await call(a,"act","finish",[status,{forceIncomplete:true}],report.revision);
 check(ended.ok&&ended.state.history.length===1&&ended.state.history[0].records.length===1&&!ended.state.history[0].complete&&!ended.state.history[0].qualified,engine+" retain interrupted history without credit");
 check(!(await call(a,"previewRestore",old)).ok,engine+" native rollback denied");
 const current=await a.evaluate(({j,day})=>BFitPistolJournal.encode(j,day).text,{j:ended.journal,day});
 const preview=await call(a,"previewRestore",current);
 check(preview.ok&&preview.reviewOnly&&preview.trainingAuthorized===false,engine+" native backup review only");
 const exact=await call(a,"exportEvidence",true);
 const foreign=await call(b,"report",{unsure:true},["right"],"foundation");
 check(foreign.ok&&foreign.safety.blocked,engine+" foreign canonical hold");
 const read=await call(a,"inspect");check(read.ok&&read.safety.active.some(h=>h.source==="foundation")&&read.state.history.length===1,engine+" shared hold across tabs");
 check(!(await call(a,"exportEvidence",false)).ok,engine+" explicit export");
 const committed=await call(a,"exportEvidence",true);
 const aborted=await a.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("bfit-common-native-fixture-v1",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction("authority","readwrite");t.onabort=()=>{db.close();resolve(true)};t.objectStore("authority").put({bad:true},"snapshot");t.abort();};}));
 check(aborted&&JSON.stringify(committed)===JSON.stringify(await call(b,"exportEvidence",true)),engine+" abort preserves evidence");
 check(await a.evaluate(()=>localStorage.getItem("bfit-first-pistol-squat-v1")===null&&Object.keys(localStorage).every(k=>!k.startsWith("bfit-safety-v1:"))),engine+" no live writes");
 check(exact.snapshot.revision<committed.snapshot.revision,engine+" revision advanced");
 await ctx.close();
 console.log("PISTOL-TX "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({groups,expected:72,releaseAdmission:false}));assert.equal(groups,72);
