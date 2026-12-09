// Isolated guest-to-account review. No actual account creation, network or writes.
import {snapshotDigest} from "./training-sync-contract.mjs";
import {connectedMilestoneKeys,additionalNativeKeys} from "./connected-family-coverage.mjs";
const ident=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const keys=new Set(connectedMilestoneKeys),notYetMapped=new Set(additionalNativeKeys);
export function createAccountLinkReview({inspectLocal,resolveAccount,reviewNativeSnapshot}){
 if(![inspectLocal,resolveAccount,reviewNativeSnapshot].every(x=>typeof x==="function"))throw Error("Trusted diagnostic adapters required");
 let preview=null,generation=0;
 const invalidate=()=>{preview=null;return ++generation;};
 const denied=reason=>({status:"review-required",reason,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false});
 async function account(){
  const a=structuredClone(await resolveAccount());
  if(!exact(a,["subject","tenant","epoch","verified","fresh","destination"])||!ident(a.subject)||!ident(a.tenant)||!Number.isSafeInteger(a.epoch)||a.epoch<0||a.verified!==true||a.fresh!==true||a.destination!=="verified-empty")throw Error("Account or destination needs review");
  return a;
 }
 async function observe(ticket){
  const a=await account(),s=await inspectLocal();
  if(ticket!==generation||s?.status!=="ready"||s.snapshot?.quarantined!==false||!Number.isSafeInteger(s.snapshot.revision)||s.snapshot.revision<0||!Array.isArray(s.snapshot.rows)||s.snapshot.rows.length>10000)throw Error("Local records unavailable");
  const seen=new Set();let size=0;const rows=[];
  for(const p of s.snapshot.rows){
   if(!Array.isArray(p)||p.length!==2||typeof p[0]!=="string"||typeof p[1]!=="string"||seen.has(p[0]))throw Error("Invalid observed records");
   seen.add(p[0]);size+=p[0].length+p[1].length;
   if(size>8000000)throw Error("Observed record limit");
   if(p[0]==="bfit-fixture-5k-attempt"||notYetMapped.has(p[0]))throw Error("Native records require separate review");
   if(keys.has(p[0])||p[0].startsWith("bfit-safety-v1:"))rows.push([...p]);
   else if(/^bfit[-.]/i.test(p[0]))throw Error("Unclassified BFit record requires review");
  }
  if(!rows.length)throw Error("No observed records");
  const revision=s.snapshot.revision,snapshot={schema:s.snapshot.schema,revision,quarantined:false,rows};
  const native=reviewNativeSnapshot(structuredClone(snapshot));
  if(native?.guides?.length!==4||native.guides.some(g=>!["native-valid","absent"].includes(g.status)||g.safety!=="no-recorded-hold"||g.interrupted)||native.attempt!=="absent")throw Error("Native records need review");
  const fingerprint=await snapshotDigest({subject:a.subject,revision,quarantined:false,rows});
  const final=await account();
  if(ticket!==generation||Object.keys(a).some(k=>a[k]!==final[k]))throw Error("Account changed during review");
  return {subject:a.subject,tenant:a.tenant,epoch:a.epoch,revision,fingerprint,recordCount:rows.length,scope:"self-training-records"};
 }
 async function review(){
  const ticket=invalidate();
  try{
   const observed=await observe(ticket);
   if(ticket!==generation)return denied("Review superseded");
   preview={...observed,reviewGeneration:ticket};
   return {status:"consent-preview",preview:structuredClone(preview),uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false};
  }catch{return denied("Local records or account require review");}
 }
 async function confirm(consent){
  const prior=preview,ticket=invalidate();
  if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return denied("Exact explicit consent required");
  try{
   const current=await observe(ticket);
   const {reviewGeneration,...binding}=prior;
   if(ticket!==generation||Object.keys(binding).some(k=>binding[k]!==current[k]))return denied("Account or local records changed");
   return {status:"link-evidence-reviewed",binding:current,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false};
  }catch{return denied("Account or local records changed");}
 }
 return Object.freeze({review,confirm,reset(){invalidate();}});
}
