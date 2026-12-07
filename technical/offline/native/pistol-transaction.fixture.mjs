// Native Pistol journal adapter, fictional local diagnostic only. Not a live guide integration.
import {initializeFixture,mutateFixture,exportFixture} from "./transaction-boundary.fixture.mjs";
const SOURCE="first-pistol-squat";
const day="2026-12-07";
const symptoms=x=>x&&["pain","unsure","urgent","emergency"].some(k=>x[k]===true);
export function createPistolFixture({idb,J,L,confirmed}){
 if(confirmed!==true||!J?.dispatch||!L?.createStore)throw Error("Fictional native adapter only");
 const transaction=(revision,allowStaleSafety,decide)=>mutateFixture(idb,{expectedRevision:revision,allowStaleSafety,decide});
 const read=s=>{const raw=s.getItem(J.KEY);return raw===null?{ok:true,journal:null,state:null}:J.decode(raw,day);};
 const ledger=s=>L.createStore(s,{today:()=>day});
 const commit=(s,q)=>{if(!q.ok)return q;const encoded=J.encode(q.journal,day);if(!encoded.ok)return {...encoded,quarantine:true};s.setItem(J.KEY,encoded.text);return q;};
 const fail=error=>({ok:false,error});
 const scope=x=>x.unsure||x.urgent||x.emergency?"broad":"local";
 function inspect(){return transaction(null,true,s=>{const q=read(s),safety=ledger(s).inspect(SOURCE);return q.ok&&safety.ok?{...q,safety}:{ok:false,quarantine:true,error:"Native records unavailable"};});}
 function create(profile,revision){return transaction(revision,false,s=>{
  const q=read(s),health=ledger(s).inspect(SOURCE);
  if(!q.ok||!health.ok)return {ok:false,quarantine:true,error:"Native records unavailable"};
  if(q.journal||health.blocked||profile?.id!=="synthetic-pistol"||Object.values(profile.legs||{}).some(symptoms))return fail("Existing record, safety hold or unsupported fixture profile");
  return commit(s,J.create(profile,day));
 });}
 function report(status,sides,source=SOURCE){
  if(!symptoms(status)||!Array.isArray(sides)||!sides.length||new Set(sides).size!==sides.length||sides.some(x=>!["left","right"].includes(x))||![SOURCE,"foundation"].includes(source))return Promise.resolve(fail("Invalid fictional safety report"));
  return transaction(null,true,s=>{
   const q=read(s),l=ledger(s),h=l.report(source,scope(status));
   // Keep canonical report evidence even if native journal cannot be updated.
   if(!h.ok||!q.ok)return {ok:false,quarantine:true,error:"Safety evidence requires review"};
   if(!q.journal||source!==SOURCE)return {ok:true,safety:l.inspect(SOURCE),state:q.state};
   const result=J.dispatch(q.journal,"reportSafety",[q.state.activeSession?.date||day,sides,status],day);
   if(!result.ok)return {...result,quarantine:true};
   return {...commit(s,result),safety:l.inspect(SOURCE)};
  });
 }
 function act(method,args,revision){
  if(!["begin","logSet","finish"].includes(method)||!Array.isArray(args))return Promise.resolve(fail("Unsupported fixture action"));
  // This limited probe uses explicit safety report entry point, never processes symptom-bearing workout actions as routine work.
  const statuses=method==="begin"?Object.values(args[2]||{}):method==="finish"?Object.values(args[0]||{}):[args[0]];
  if(statuses.some(symptoms))return Promise.resolve(fail("Use explicit safety report; stop affected activity"));
  return transaction(revision,false,s=>{
   const q=read(s),health=ledger(s).inspect(SOURCE);
   if(!q.ok||!health.ok)return {ok:false,quarantine:true,error:"Native records unavailable"};
   if(!q.journal)return fail("No native journal");
   if(health.blocked){
    // Only retain incomplete work after an existing native interruption. No new award, attempt or progression.
    if(method!=="finish"||!q.state.activeSession?.interrupted||args[1]?.forceIncomplete!==true)return fail("Shared safety hold");
   }
   return commit(s,J.dispatch(q.journal,method,args,day));
  });
 }
 // Review only; existing native replay/prefix validation remains authority. Never import/clear safety or journal in this probe.
 function previewRestore(raw){return transaction(null,true,s=>{const q=read(s);return q.ok?{...J.previewRestore(q.journal,raw,day),reviewOnly:true}:q;});}
 return Object.freeze({initialize:()=>initializeFixture(idb,true),inspect,create,report,act,previewRestore,exportEvidence:choice=>exportFixture(idb,choice)});
}
