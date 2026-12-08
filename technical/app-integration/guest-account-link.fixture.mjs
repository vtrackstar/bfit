// Isolated guest-to-account review. No actual account creation, network or writes.
import {snapshotDigest} from "./training-sync-contract.mjs";
const ident=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
import {connectedMilestoneKeys,additionalNativeKeys} from "./connected-family-coverage.mjs";
const keys=new Set(connectedMilestoneKeys),notYetMapped=new Set(additionalNativeKeys);
export function createAccountLinkReview({inspectLocal,resolveAccount,reviewNativeSnapshot}){
 if(![inspectLocal,resolveAccount,reviewNativeSnapshot].every(x=>typeof x==="function"))throw Error("Trusted diagnostic adapters required");
 let preview=null;
 const denied=reason=>({status:"review-required",reason,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false});
 async function observe(){
  const a=await resolveAccount(),s=await inspectLocal();
  if(!exact(a,["subject","tenant","epoch","verified","fresh","destination"])||!ident(a.subject)||!ident(a.tenant)||!Number.isSafeInteger(a.epoch)||a.epoch<0||a.verified!==true||a.fresh!==true||a.destination!=="verified-empty")throw Error("Account or destination needs review");
  if(s?.status!=="ready"||s.snapshot?.quarantined!==false||!Number.isSafeInteger(s.snapshot.revision)||s.snapshot.revision<0||!Array.isArray(s.snapshot.rows))throw Error("Local records unavailable");
  const snapshot=structuredClone(s.snapshot);
  // Active attempt, transaction receipts and device-specific metadata remain local.
  if(snapshot.rows.some(([k])=>k==="bfit-fixture-5k-attempt"))throw Error("Interrupted workout");
  // The four-family fixture must never silently imply complete continuity for an all-nine app.
  if(snapshot.rows.some(([k])=>notYetMapped.has(k)))throw Error("Additional native records require migration review");
  const rows=snapshot.rows.filter(([k])=>keys.has(k)||k.startsWith("bfit-safety-v1:"));
  if(!rows.length)throw Error("No observed records");
  const native=reviewNativeSnapshot({...snapshot,rows});
  if(native?.guides?.length!==4||native.guides.some(g=>!["native-valid","absent"].includes(g.status)||g.safety!=="no-recorded-hold"||g.interrupted)||native.attempt!=="absent")throw Error("Native records need review");
  const fingerprint=await snapshotDigest({subject:a.subject,revision:snapshot.revision,quarantined:false,rows});
  return {subject:a.subject,tenant:a.tenant,epoch:a.epoch,revision:snapshot.revision,fingerprint,recordCount:rows.length,scope:"self-training-records"};
 }
 async function review(){
  preview=null;
  try{preview=await observe();return {status:"consent-preview",preview:structuredClone(preview),uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false};}
  catch{return denied("Local records or account require review");}
 }
 async function confirm(consent){
  const prior=preview;preview=null;
  if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return denied("Exact explicit consent required");
  try{
   const current=await observe();
   if(JSON.stringify(current)!==JSON.stringify(prior))return denied("Account or local records changed");
   return {status:"link-evidence-reviewed",binding:current,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false};
  }catch{return denied("Account or local records changed");}
 }
 return Object.freeze({review,confirm,reset(){preview=null;}});
}
