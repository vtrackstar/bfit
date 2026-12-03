/* Run: node docs/audit/bfit-conditioning-shared.test.cjs
 * Real conditioning engines, simulated clock and ledger. No browser claims.
 */
async function test(A,W,Ledger){
 let n=0;const assert=(v,m)=>{n++;if(!v)throw Error(m);};
 const day=20000,app=A.appNew(day,[0,3]),profile={setup:"walk",days:2,goal:"A",mode:"walk",restricted:false,vigorousSuitable:true,currentSevere:false,warning:false,pain:false,knownCondition:false,existingHard:false,comfortableMinutes:10,recovery:"normal"},slot=A.appCurrent(app).calendar.slots[0].id;
 const events=new Map(),storage={get length(){return events.size},key:i=>[...events.keys()][i]??null,getItem:k=>events.get(k)??null,setItem:(k,v)=>events.set(k,v)};
 let date="2026-12-02",seq=0;const ledger=Ledger.createStore(storage,{today:()=>date,makeId:()=>("conditioning_test_"+String(++seq).padStart(16,"0"))});
 let a=A.appStart(app,profile,slot,day,1800,"probe-timer","timer").app;
 assert(!!a.active,"normal prescription available");
 a=A.appTimer(a,"start",day,1000);a=A.appTimer(a,"tick",day,3000);
 const concern=ledger.report("first-5k","broad");
 assert(concern.ok&&ledger.inspect("build-conditioning").blocked,"foreign concern persists");
 const b=A.appInterrupt(a,day);
 assert(b.active.timer.state==="finished"&&b.active.safetyInterrupted,"timer cannot continue");
 assert(b.active.timer.actual[0].seconds===2,"actual confirmed seconds kept");
 let blocked=false;try{A.appTimer(b,"start",day,4000)}catch{blocked=true}
 assert(blocked,"direct timer command rejected");
 assert(A.appRestore(A.appBackup(b,day),day).active.safetyInterrupted===true,"interrupted snapshot round trips");
 assert(!ledger.resolve("build-conditioning",concern.hold.id,{advice:true,safeNow:true}).ok,"foreign return cannot clear concern");
 const saved=A.appSave(b,{confirmed:true,effort:2,quality:true,warning:false,pain:false},day);
 assert(saved.history.logs[0].actual[0].seconds===2,"actual seconds retained after save");
 assert(saved.history.logs[0].quality===false&&saved.history.logs[0].timingInterrupted,"no progression credit after interruption");
 const held=A.appSafetyHold(app,"walk","walk","pain-probe","pain",day);
 const alternate=W.visit(held.history,{...profile,mode:"bike",setup:"bike",slot:"steady"},day,1800);
 assert(!alternate.dose&&alternate.action==="pause-mode","switching activities cannot bypass unresolved pain");
 let manual=A.appStart(app,profile,slot,day,1800,"probe-manual","manual").app;
 manual=A.appInterrupt(manual,day);
 const manSaved=A.appSave(manual,{confirmed:true,effort:null,quality:true,warning:false,pain:false,status:"skipped",actual:[],recoveryExtended:false},day);
 assert(manSaved.history.logs[0].quality===false&&manSaved.history.logs[0].timingInterrupted,"manual interruption has no progression credit");
 date="2026-12-03";assert(ledger.resolve("first-5k",concern.hold.id,{advice:true,safeNow:true}).ok,"origin records later appropriate return");
 assert(!ledger.inspect("build-conditioning").blocked,"foreign event resolved");
 assert(!W.visit(held.history,{...profile,mode:"bike",setup:"bike",slot:"steady"},day+1,1800).dose,"separate local historical hold still retained");
 return n;
}
if(typeof module!=="undefined")module.exports=test;
if(typeof require!=="undefined"&&require.main===module)(async()=>{const A=await import("../../guides/conditioning/app-state.mjs"),W=await import("../../guides/conditioning/workflow.mjs");console.log(await test(A,W,require("../../shared/safety-ledger.js"))+" assertions passed");})().catch(e=>{console.error(e);process.exitCode=1;});
