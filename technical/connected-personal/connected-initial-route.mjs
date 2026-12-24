// Initial selected-domain transfer over the authenticated app runtime.
// The browser verifies its own encrypted backup; the server validates only
// proposed selected records and commits their exact bytes. Unselected data,
// backup file and passphrase never need to leave the device.
import {createScopedInitialTransactions,scopedInitialReviewDigest} from "./scoped-initial-transactions.mjs";
import {createInitialHistoryInventory} from "./initial-history-inventory.mjs";
import {validateScopedSnapshot} from "./scoped-conflict-review.mjs";
import {sha256,canonicalJson} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("initial migration needs review");};
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const send=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"private, no-store"}});
const hold=(status=409)=>send({status:"review-required",releaseAdmission:false},status);
async function body(req){
 const reader=req.body?.getReader();need(reader);const chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;need(n<=10000000);chunks.push(value);}
 const bytes=new Uint8Array(n);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
}
export function createConnectedInitialRoute({enabled=false,origin,issuer,trialApprovalDigest,connectLane,confirmations,validateSelectedSnapshot}={}){
 if(enabled!==true)return async()=>hold(503);
 if(typeof validateSelectedSnapshot!=="function"||typeof confirmations?.issue!=="function")throw Error("initial transfer host configuration");
 const config={enabled:true,issuer,trialApprovalDigest,connectLane},inventory=createInitialHistoryInventory(config);
 return async(req,s,lease)=>{
  try{
   const u=new URL(req.url);if(u.origin!==origin||u.pathname!=="/bfit/api/connected-initial"||u.search||req.method!=="POST"||req.headers.get("origin")!==origin||req.headers.get("content-type")!=="application/json")return hold(403);
   if(s?.status!=="connected-session"||s.identity.lifecycle!=="active")return hold(401);
   const value=await body(req);need(exact(value,["action","args"]));const {action,args:a}=value,account=s.identity.accountId,subject=s.claims.sub,ir=s.identity.identityRevision;
   const binding={accountId:account,subject,sessionId:s.claims.session_id,identityRevision:ir},scope={status:"scope-verified",accountId:account,subject,identityRevision:ir,releaseAdmission:false};
   if(action==="inventory"){need(exact(a,[]));const observed=await inventory(binding,s.claims);need(observed);return send({status:"initial-inventory-ready",identity:s.identity,scope,inventory:observed,releaseAdmission:false});}
   const domain=a?.domain;need(["training","nutrition"].includes(domain));
   const readSelectedProposal=async(d,request)=>{
    const q=a.proposal;
    need(exact(q,["domain","sourceRevision","sourceDigest","reviewDigest","checkpointDigest","rows"])&&d===domain&&q.domain===domain&&uuid(request)&&Number.isSafeInteger(q.sourceRevision)&&q.sourceRevision>=0&&[q.sourceDigest,q.reviewDigest,q.checkpointDigest].every(hex)&&Array.isArray(q.rows)&&q.rows.length>=1&&q.rows.length<=11);
    const raw=JSON.stringify(q.rows),nextDigest=await sha256(raw);
    const snapshot={accountId:account,subject,domain,revision:1,digest:nextDigest,raw};
    const projected=await validateScopedSnapshot(snapshot,scope,domain);
    if(domain==="training")need(projected.attempts.every(v=>v.status==="completed"));
    const selected={schema:1,revision:q.sourceRevision,quarantined:false,rows:q.rows};
    need(validateSelectedSnapshot(selected)===selected);
    const i=await inventory(binding,s.claims);need(i?.status==="candidate-history-empty"&&i.legacyInventoryVerified===true&&i.legacySnapshotPresent===false);
    // Source/checkpoint digests bind the client's local review, not a server
    // assertion that the full local backup was independently examined.
    const packetDigest=await sha256(["bfit-selected-initial-v1",account,subject,ir,i.consentRevision,i.epoch,request,q]);
    const intent={account,subject,request,identityRevision:ir,consentRevision:i.consentRevision,epoch:i.epoch,sourceDigest:q.sourceDigest,nextDigest,domain,checkpointDigest:q.checkpointDigest,packetDigest,explicit:true};
    return {intent,raw};
   };
   const tx=createScopedInitialTransactions({...config,readSelectedProposal,writeAllowed:()=>lease.valid(),transactionFence:one=>lease.fence(one)});
   if(action==="receipt"){
    need(exact(a,["domain","intent"])&&a.intent?.account===account&&a.intent.subject===subject&&a.intent.identityRevision===ir&&a.intent.domain===domain&&await scopedInitialReviewDigest(a.intent));
    return send(await tx.receipt(s.claims,a.intent));
   }
   need(action==="prepare"||action==="commit");
   need(exact(a,action==="prepare"?["domain","request","proposal"]:["domain","request","proposal","intent","confirmed"]));
   const plan=await tx.prepare(domain,a.request);need(plan.status==="scoped-intent-reviewed");
   if(action==="prepare")return send(plan);
   need(a.confirmed===true&&canonicalJson(plan.intent)===canonicalJson(a.intent));
   need(await lease.refresh());
   const token=await confirmations.issue({sessionRef:s.sessionRef,subject,session:s.claims.session_id,account,operation:"scoped-initial-link",requestDigest:plan.confirmationDigest},{explicit:true,browserToken:s.browserToken});
   need(typeof token==="string");
   return send(await tx.write({browserToken:s.browserToken,sessionToken:s.sessionToken,browserEpoch:s.browserEpoch,generation:s.generation,confirmationToken:token},s.claims,plan.intent));
  }catch{return hold();}
 };
}
