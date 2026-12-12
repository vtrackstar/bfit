// Read-only mixed-history integrity candidate, not a restoration or write path.
// Use the existing strict parser and workout canonicalizer. No provider calls.
import {canonical,strict,sha,digest} from "./customer-edge-native-replay.mjs";
const enc=new TextEncoder(),prefix="bfit-nutrition-v1:";
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const need=v=>{if(!v)throw Error("mixed integrity review held");};
const fields=(v,k)=>need(v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x)));
export function canonicalMixed(rows,subject){
 need(uid(subject)&&Array.isArray(rows)&&rows.length>=2&&rows.length<=10);
 let prev="",food=0;const workouts=[];
 for(const row of rows){
  need(Array.isArray(row)&&row.length===2&&row.every(v=>typeof v==="string")&&row[0]>prev);
  const [key,raw]=row;prev=key;
  if(key.startsWith(prefix)){
   need(++food===1&&key===prefix+subject&&enc.encode(raw).length<=2000000);
   const v=strict(raw);fields(v,["schema","owner","revision","nutrition","habits"]);
   need(v.schema===1&&v.owner===subject&&Number.isSafeInteger(v.revision)&&v.revision>=0&&v.nutrition?.owner===subject&&[1,2].includes(v.nutrition.schema)&&v.habits&&typeof v.habits==="object"&&!Array.isArray(v.habits));
  }else workouts.push(row);
 }
 need(food===1);canonical(workouts);
 const raw=JSON.stringify(rows);need(enc.encode(raw).length<=2400000);return raw;
}
// Revision one only until recurring mixed event domains are qualified.
// Trusted subject, digest and source digest must come from the existing
// session/receipt authority, not from a client or the packet being reviewed.
export async function reviewInitialMixedHistory({subject,packet,trustedDigest,trustedSourceDigest,trustedRequest}={}){
 const hold={status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 try{
  need(uid(subject)&&uid(trustedRequest)&&digest(trustedDigest)&&digest(trustedSourceDigest));
  fields(packet,["status","head","anchors","events","initialReceipt","releaseAdmission"]);
  need(packet.status==="snapshot-ready"&&packet.releaseAdmission===false);
  const h=packet.head;fields(h,["revision","generation","digest"]);need(h.revision===1&&h.generation===0&&h.digest===trustedDigest);
  need(Array.isArray(packet.anchors)&&packet.anchors.length===1&&Array.isArray(packet.events)&&packet.events.length===0);
  const a=packet.anchors[0];fields(a,["revision","digest","body"]);need(a.revision===1&&a.digest===trustedDigest);
  const b=a.body;fields(b,["domain","revision","digest","sourceDigest","rows"]);
  need(b.domain==="customer-mixed-initial-v1"&&b.revision===1&&b.digest===trustedDigest&&b.sourceDigest===trustedSourceDigest);
  const raw=canonicalMixed(b.rows,subject);need(await sha(raw)===trustedDigest);
  const r=packet.initialReceipt;fields(r,["revision","intent","fingerprint","digest"]);
  need(r.revision===1&&r.intent==="customer-mixed-link-v1:"+trustedRequest&&digest(r.fingerprint)&&r.digest===trustedDigest);
  return {status:"mixed-initial-history-integrity-verified",revision:1,digest:trustedDigest,recordCount:b.rows.length,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold;}
}
