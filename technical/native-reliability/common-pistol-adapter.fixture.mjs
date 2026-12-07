// Native Pistol journal adapter, fictional local diagnostic only. Not a live guide integration.
import {initializeFixture,mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
const SOURCE="first-pistol-squat";
const fixedDay="2026-12-07";
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const symptoms=x=>x&&["pain","unsure","urgent","emergency"].some(k=>x[k]===true);
export function createPistolFixture({idb,J,L,confirmed,calendar=false}){
 if(confirmed!==true||!J?.dispatch||!L?.createStore)throw Error("Fictional native adapter only");
 const day=()=>calendar===true?localDay():fixedDay;
 const transaction=(revision,allowStaleSafety,decide,receipt=null)=>mutateFixture(idb,{expectedRevision:revision,allowStaleSafety,decide,receipt});
 const receiptFor=(id,action)=>id===null?null:{id,action:JSON.stringify(action)};
 const read=s=>{const raw=s.getItem(J.KEY);return raw===null?{ok:true,journal:null,state:null}:J.decode(raw,day());};
 const ledger=s=>L.createStore(s,{today:day});
 const commit=(s,q)=>{if(!q.ok)return q;const encoded=J.encode(q.journal,day());if(!encoded.ok)return {...encoded,quarantine:true};s.setItem(J.KEY,encoded.text);return q;};
 const fail=error=>({ok:false,error});
 const scope=x=>x.unsure||x.urgent||x.emergency?"broad":"local";
 function inspect(){return transaction(null,true,s=>{const q=read(s),safety=ledger(s).inspect(SOURCE);return q.ok&&safety.ok?{...q,safety}:{ok:false,quarantine:true,error:"Native records unavailable"};});}
 function create(profile,revision,receiptId=null){return transaction(revision,false,s=>{
  const q=read(s),health=ledger(s).inspect(SOURCE);
  if(!q.ok||!health.ok)return {ok:false,quarantine:true,error:"Native records unavailable"};
  if(q.journal||health.blocked||profile?.id!=="synthetic-pistol"||Object.values(profile.legs||{}).some(symptoms))return fail("Existing record, safety hold or unsupported fixture profile");
  return commit(s,J.create(profile,day()));
 },receiptFor(receiptId,{method:"create",profile}));}
 function report(status,sides,source=SOURCE){
  if(!symptoms(status)||!Array.isArray(sides)||!sides.length||new Set(sides).size!==sides.length||sides.some(x=>!["left","right"].includes(x))||![SOURCE,"foundation"].includes(source))return Promise.resolve(fail("Invalid fictional safety report"));
  return transaction(null,true,s=>{
   const q=read(s),l=ledger(s),h=l.report(source,scope(status));
   // Keep canonical report evidence even if native journal cannot be updated.
   if(!h.ok||!q.ok)return {ok:false,quarantine:true,error:"Safety evidence requires review"};
   if(!q.journal||source!==SOURCE)return {ok:true,safety:l.inspect(SOURCE),state:q.state};
   const result=J.dispatch(q.journal,"reportSafety",[q.state.activeSession?.date||day(),sides,status],day());
   if(!result.ok)return {...result,quarantine:true};
   return {...commit(s,result),safety:l.inspect(SOURCE)};
  });
 }
 function act(method,args,revision,receiptId=null){
  if(!["begin","logSet","finish","startAttempt","recordAttempt","chooseEasierAfterAttempt","applyAdjustment","acknowledgeReview","resumeVoluntary","applySchedule","startComparison","recordComparison","applyTransition","abandonCheck","applyReassessment","startMicro","applySupportDose"].includes(method)||!Array.isArray(args))return Promise.resolve(fail("Unsupported fixture action"));
  // This limited probe uses explicit safety report entry point, never processes symptom-bearing workout actions as routine work.
  const bothAt={begin:2,finish:0,startAttempt:2,recordAttempt:1,resumeVoluntary:1,startComparison:2,recordComparison:2,applyReassessment:2,startMicro:1};
  const singleAt={logSet:0,chooseEasierAfterAttempt:2,applyAdjustment:3,applyTransition:3,applySupportDose:3};
  const statuses=Object.hasOwn(bothAt,method)?Object.values((method==="recordAttempt"?args[1]?.status:args[bothAt[method]])||{}):Object.hasOwn(singleAt,method)?[args[singleAt[method]]]:[];
  if(method==="recordComparison")statuses.push(args[1]);
  if(statuses.some(symptoms))return Promise.resolve(fail("Use explicit safety report; stop affected activity"));
  return transaction(revision,false,s=>{
   const q=read(s),health=ledger(s).inspect(SOURCE);
   if(!q.ok||!health.ok)return {ok:false,quarantine:true,error:"Native records unavailable"};
   if(!q.journal)return fail("No native journal");
   if(health.blocked){
    // Only retain incomplete work under canonical hold, including foreign concern. No new award, attempt or progression.
    if(method!=="finish"||!q.state.activeSession||args[1]?.forceIncomplete!==true)return fail("Shared safety hold");
   }
   const result=J.dispatch(q.journal,method,args,day());
   if(!result.ok)return result;
   if(health.blocked&&method==="finish"&&(result.state.history.at(-1)?.complete||result.state.history.at(-1)?.qualified))return {ok:false,quarantine:true,error:"Unsafe native outcome"};
   return commit(s,result);
  },receiptFor(receiptId,{method,args}));
 }
 // Return from an originating concern only; all affected native sides must resolve before canonical release.
 function returnReferral(args,revision,receiptId=null){
  if(calendar!==true||!Array.isArray(args)||args.length!==4)return Promise.resolve(fail("Unsupported return"));
  const [date,side,confirmation,status]=args;
  if(date!==day()||!["left","right"].includes(side)||confirmation?.consultedProfessional!==true||confirmation?.returnConsistentWithAdvice!==true||confirmation?.explicitChoice!==true||symptoms(status)||status?.safeSupported!==true)return Promise.resolve(fail("Confirm appropriate professional advice and current safe movement status."));
  return transaction(revision,false,s=>{
   const q=read(s),health=ledger(s).inspect(SOURCE),own=health.active?.filter(h=>h.source===SOURCE)||[];
   if(!q.ok||!health.ok||!q.journal||!own.length||own.some(h=>h.day>=date)||q.state.activeSession||!q.state.legProgress[side]?.referralRequired)return fail("Finish interrupted work and return on a later day from the recorded concern.");
   const result=J.dispatch(q.journal,"resumeAfterReferral",args,date);
   if(!result.ok)return result;
   if(JSON.stringify(result.state.history)!==JSON.stringify(q.state.history)||JSON.stringify(result.state.achievements)!==JSON.stringify(q.state.achievements)||result.state.activeSession||result.state.legProgress[side]?.needsCheck!==true)return fail("Native return changed protected records.");
   const encoded=J.encode(result.journal,date);if(!encoded.ok)return fail("Return record could not be verified.");
   if(!["left","right"].some(x=>result.state.legProgress[x].referralRequired)){
    const shadow=new Map();for(let i=0;i<s.length;i++){const k=s.key(i);shadow.set(k,s.getItem(k));}
    const store={get length(){return shadow.size},key:i=>[...shadow.keys()][i]??null,getItem:k=>shadow.get(k)??null,setItem:(k,v)=>shadow.set(k,v),removeItem:k=>shadow.delete(k)};
    const resolved=ledger(store).resolveOwn(SOURCE,{advice:true,safeNow:true});
    if(!resolved.ok||resolved.active.some(h=>h.source===SOURCE))return fail("Canonical return could not be verified.");
    for(const [k,v] of shadow)if(s.getItem(k)!==v)s.setItem(k,v);
   }
   s.setItem(J.KEY,encoded.text);return {...result,safety:ledger(s).inspect(SOURCE)};
  },receiptFor(receiptId,{method:"resumeAfterReferral",args}));
 }
 // Review only; existing native replay/prefix validation remains authority. Never import/clear safety or journal in this probe.
 function previewRestore(raw){return transaction(null,true,s=>{const q=read(s);return q.ok?{...J.previewRestore(q.journal,raw,day()),reviewOnly:true}:q;});}
 return Object.freeze({initialize:()=>initializeFixture(idb,true),inspect,create,report,act,returnReferral,previewRestore,exportEvidence:choice=>exportFixture(idb,choice)});
}
