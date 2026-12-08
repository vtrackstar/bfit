// Direct native receipt and durable recovery edge cases, fictional records only.
import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
const root="http://127.0.0.1:8765",day="2026-12-07";let checks=0;
const check=(v,label)=>{assert(v,label);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext(),a=await ctx.newPage(),b=await ctx.newPage();
  for(const p of [a,b]){
   await p.goto(root+"/free-source/technical/offline/native/transaction-fixture.html");
   await p.evaluate(async()=>{
    const load=async url=>{const script=document.createElement("script");script.src=url;await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});};
    for(const path of ["engine.js","adaptive-state.js","journal.js"])await load("/free-source/milestones/first-pistol-squat/"+path);
    await load("/paid-source/shared/safety-ledger.js");
    const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");
    const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");
    window.f=createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true});
    window.recovery=createRecoveryFixture(indexedDB);
    window.call=async(which,method,args)=>{try{return {success:true,value:await window[which][method](...args)}}catch(e){return {success:false,error:String(e)}}};
   });
  }
  const call=(p,which,m,...args)=>p.evaluate(({which,m,args})=>window.call(which,m,args),{which,m,args});
  const f=(p,m,...args)=>call(p,"f",m,...args),r=(p,m,...args)=>call(p,"recovery",m,...args);
  check((await f(a,"initialize")).success,engine+" initialize");
  const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true};
  const profile={id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}};
  const action={method:"create",profile};
  const claims=await Promise.all([r(a,"prepare",action,0),r(b,"prepare",action,0)]);
  check(claims.filter(x=>x.success).length===1,engine+" one persistent draft claim");
  const d=claims.find(x=>x.success).value;
  check(JSON.stringify((await r(b,"read")).value)===JSON.stringify(d),engine+" both tabs see draft");
  const empty=(await f(a,"exportEvidence",true)).value;
  check((await r(a,"classify",d,empty)).value.status==="no-matching-receipt",engine+" no false receipt");
  check(!(await r(b,"acknowledge",d,empty,true)).success,engine+" absent receipt cannot clear draft");
  const created=(await f(a,"create",profile,0,d.id)).value;
  check(created.ok,engine+" native create with receipt");
  const saved=(await f(b,"exportEvidence",true)).value;
  check((await r(b,"classify",d,saved)).value.status==="committed-receipt",engine+" exact receipt");
  const key="bfit-fixture-receipt:"+d.id,row=saved.snapshot.rows.find(([k])=>k===key),receipt=JSON.parse(row[1]),other="33333333-3333-4333-8333-333333333333";
  const invalids=[
   ["quarantined",{...saved,snapshot:{...saved.snapshot,quarantined:true}}],
   ["duplicate key",{...saved,snapshot:{...saved.snapshot,rows:[...saved.snapshot.rows,row]}}],
   ["same-revision receipt",{...saved,snapshot:{...saved.snapshot,rows:[...saved.snapshot.rows,["bfit-fixture-receipt:"+other,JSON.stringify({...receipt,id:other})]]}}],
   ["extra receipt field",{...saved,snapshot:{...saved.snapshot,rows:saved.snapshot.rows.map(([k,v])=>[k,k===key?JSON.stringify({...receipt,private:"fixture"}):v])}}],
   ["unsupported schema",{...saved,snapshot:{...saved.snapshot,schema:2}}],
   ["extra envelope field",{...saved,extra:true}],
   ["incorrect authority flag",{...saved,trainingAuthorized:true}]
  ];
  for(const [label,evidence] of invalids){
   check((await r(b,"classify",d,evidence)).value.status!=="committed-receipt",engine+" "+label+" not accepted");
   check(!(await r(b,"acknowledge",d,evidence,true)).success&&JSON.stringify((await r(a,"read")).value)===JSON.stringify(d),engine+" "+label+" retains draft");
  }
  check(JSON.stringify(saved)===JSON.stringify((await f(a,"exportEvidence",true)).value),engine+" malformed receipt review never changes authority");
  const altered={...d,action:{...d.action,profile:{...profile,frequency:3}}};
  check((await r(b,"classify",altered,saved)).value.status==="conflicting-receipt",engine+" conflicting action refused");
  check(!(await r(b,"acknowledge",altered,saved,true)).success,engine+" altered draft not cleared");
  check(!(await r(b,"acknowledge",d,saved,false)).success,engine+" explicit acknowledgement");
  check((await r(b,"acknowledge",d,saved,true)).success,engine+" exact review clears draft");
  check((await r(a,"read")).value===null,engine+" draft cleared in both tabs");
  const status={left:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},right:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true}};
  const session=created.state.plan.sessions.find(s=>s.day===0);
  const args=[day,session.id,status,{confirmReduced:true}];
  const beginDraft=(await r(a,"prepare",{method:"begin",args},created.revision)).value;
  const begun=(await f(a,"act","begin",args,created.revision,beginDraft.id)).value;
  check(begun.ok,engine+" native start");
  const before=(await f(b,"exportEvidence",true)).value;
  const dup=(await f(b,"act","begin",args,begun.revision,beginDraft.id)).value;
  check(!dup.ok&&/receipt/.test(dup.error),engine+" duplicate receipt denied at current revision");
  check(JSON.stringify(before)===JSON.stringify((await f(a,"exportEvidence",true)).value),engine+" duplicate no mutation");
  const held=(await f(b,"report",{unsure:true},["left"])).value;
  check(held.ok&&held.safety.blocked&&held.state.activeSession.interrupted,engine+" safety report independent of pending draft");
  check(JSON.stringify((await r(a,"read")).value)===JSON.stringify(beginDraft),engine+" safety does not clear draft");
  const updated=(await f(a,"exportEvidence",true)).value;
  check((await r(a,"classify",beginDraft,updated)).value.status==="committed-receipt",engine+" receipt retained with safety evidence");
  check((await r(a,"acknowledge",beginDraft,updated,true)).success,engine+" review existing start without replay");
  check((await f(a,"inspect")).value.safety.blocked,engine+" receipt review cannot clear safety");
  check(await a.evaluate(()=>Object.keys(localStorage).length===0),engine+" no live writes");
  await ctx.close();console.log("RECEIPT-EDGE "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:108,releaseAdmission:false}));assert.equal(checks,108);
