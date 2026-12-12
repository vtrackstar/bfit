// Private HTTPS rehearsal. All safety events use the original ledger rules
// inside the same durable transaction as native workouts.
import "../shared/safety-ledger.js";
import {inspectFixture,mutateFixture} from "./common-transaction.fixture.mjs";
const ledger=globalThis.BFitSafetyLedger;
const base="/bfit/app-rehearsal/";
function scope(){if(globalThis.isSecureContext!==true||location.origin!=="https://vtrackstar.github.io"||!location.pathname.startsWith(base))throw Error("Private safety rehearsal only");}
const unavailable=()=>({ok:false,blocked:true,reason:"Safety records unavailable; keep training paused",trainingAuthorized:false});
function readOnly(rows){
 const m=new Map(rows.filter(([k])=>k.startsWith(ledger.PREFIX)));const keys=[...m.keys()];
 return {length:m.size,key:i=>keys[i]??null,getItem:k=>m.get(k)??null};
}
export const sources=ledger.SOURCES;
export async function inspectSafety(idb,source){
 scope();if(!sources.includes(source))return unavailable();
 try{const r=await inspectFixture(idb);if(r.status!=="ready")return unavailable();
 const q=ledger.createStore(readOnly(r.snapshot.rows)).inspect(source);
 return {...q,revision:r.snapshot.revision,trainingAuthorized:false};
 }catch{return unavailable();}
}
export async function reportSafety(idb,source,kind){
 scope();if(!sources.includes(source)||!["local","broad"].includes(kind))return unavailable();
 try{return await mutateFixture(idb,{allowStaleSafety:true,decide:storage=>ledger.createStore(storage).report(source,kind)});}
 catch{return unavailable();}
}
export async function returnSafety(idb,source,id,confirmation,revision){
 scope();if(!sources.includes(source)||!Number.isSafeInteger(revision)||confirmation?.advice!==true||confirmation?.safeNow!==true)return unavailable();
 try{return await mutateFixture(idb,{expectedRevision:revision,decide:storage=>ledger.createStore(storage).resolve(source,id,confirmation)});}
 catch{return unavailable();}
}
