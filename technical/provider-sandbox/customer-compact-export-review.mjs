// Independent complete compact event history verification. No export file,
// restore or account authority. Trusted head/initial receipt are external.
import {canonicalMixed} from "./customer-mixed-history-review.mjs";
import {strict,sha,digest} from "./customer-edge-native-replay.mjs";
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
import {applyDiaryDelta} from "./customer-mixed-delta-history.mjs";
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const need=v=>{if(!v)throw Error("history page review held");};
const flags={restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
const bytes=s=>new TextEncoder().encode(s).length;
export async function reviewCompleteCompactHistory({subject,initialRaw,trustedInitialDigest,trustedHead,readPage}={}){
 try{
  need(uid(subject)&&digest(trustedInitialDigest)&&typeof readPage==="function"&&exact(trustedHead,["subject","revision","digest"])&&trustedHead.subject===subject&&Number.isSafeInteger(trustedHead.revision)&&trustedHead.revision>=1&&trustedHead.revision<=5001&&digest(trustedHead.digest));
  need(canonicalMixed(strict(initialRaw),subject)===initialRaw&&await sha(initialRaw)===trustedInitialDigest);
  let current=initialRaw,revision=1,pageCount=0;const intents=new Set();
  while(revision<trustedHead.revision){
   const page=await readPage(revision);
   need(exact(page,["status","revision","digest","after","nextAfter","complete","events","releaseAdmission"])&&page.status==="compact-event-page-ready"&&page.releaseAdmission===false&&page.revision===trustedHead.revision&&page.digest===trustedHead.digest&&page.after===revision&&Array.isArray(page.events)&&page.events.length>=1&&page.events.length<=32&&bytes(JSON.stringify(page))<=10485760);
   need(page.nextAfter===revision+page.events.length&&page.nextAfter<=trustedHead.revision&&page.complete===(page.nextAfter===trustedHead.revision));
   for(const e of page.events){
    need(exact(e,["revision","intent","base_digest","next_digest","fingerprint","body"])&&e.revision===revision+1&&digest(e.fingerprint)&&typeof e.intent==="string"&&e.intent.startsWith("customer-mixed-diary-append-v1:")&&uid(e.intent.slice("customer-mixed-diary-append-v1:".length))&&!intents.has(e.intent));
    need(e.base_digest===e.body?.baseDigest&&e.next_digest===e.body?.nextDigest&&e.body.revision===e.revision);
    current=await applyDiaryDelta({subject,priorRaw:current,baseRevision:revision,delta:e.body});need(current!==null);intents.add(e.intent);revision++;
   }
   pageCount++;
  }
  need(await sha(current)===trustedHead.digest);
  return {status:"compact-complete-history-reviewed",revision,digest:trustedHead.digest,eventCount:revision-1,pageCount,semanticVerified:false,...flags};
 }catch{return {status:"review-required",...flags};}
}
