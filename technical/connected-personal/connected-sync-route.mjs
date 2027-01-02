// Explicit device synchronization over the existing authenticated runtime.
// Client snapshots are proposed data, not trusted identity or history.
// The existing semantic merge verifies them against the actual cloud chain.
import {createScopedUpdateTransactions,scopedUpdateReviewDigest} from "./scoped-update-transactions.mjs";
import {createScopedUpdateAtConsentTransactions,scopedUpdateAtConsentReviewDigest} from "./scoped-update-at-consent.mjs";
import {createScopedHistoryReader} from "./scoped-history-reader.mjs";
import {createScopedHistoryAtConsentReader} from "./scoped-history-at-consent.mjs";
import {validateScopedSnapshot} from "./scoped-conflict-review.mjs";
import {canonicalJson} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("sync needs review");};
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const send=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"private, no-store","x-content-type-options":"nosniff"}});
const held=(status=409)=>send({status:"review-required",releaseAdmission:false},status);
const epochOK=v=>Number.isSafeInteger(v)&&v>=1&&v<Number.MAX_SAFE_INTEGER&&v%2===1;
// Bound the request bytes before decoding JSON; malformed UTF-8 or oversized proposals are rejected.
async function body(req){
 const reader=req.body?.getReader();need(reader);const chunks=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;need(total<=10000000);chunks.push(value);}
 const bytes=new Uint8Array(total);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
}
export function createConnectedSyncRoute({enabled=false,origin,issuer,trialApprovalDigest,connectLane,confirmations,readScopeEpoch}={}){
 if(enabled!==true)return async()=>held(503);
 if(typeof readScopeEpoch!=="function"||typeof confirmations?.issue!=="function"||typeof connectLane!=="function")throw Error("sync host configuration");
 const config={enabled:true,issuer,trialApprovalDigest,connectLane};
 const legacyRead=createScopedHistoryReader(config),versionedRead=createScopedHistoryAtConsentReader(config);
 return async(req,s,lease)=>{
  try{
   const u=new URL(req.url);if(u.origin!==origin||u.pathname!=="/bfit/api/connected-sync"||u.search||req.method!=="POST"||req.headers.get("origin")!==origin||req.headers.get("content-type")!=="application/json")return held(403);
   // Require a current authenticated active session from the host; request fields cannot establish identity.
   if(s?.status!=="connected-session"||s.identity.lifecycle!=="active")return held(401);
   const message=await body(req);need(exact(message,["action","args"]));const {action,args:a}=message;need(["training","nutrition"].includes(a?.domain));
   // Use server-resolved account and subject for the scope, even when client data contains its own identifiers.
   const domain=a.domain,accountId=s.identity.accountId,subject=s.claims.sub,identityRevision=s.identity.identityRevision;
   // An enabled odd epoch is required; a revoked or invalid epoch cannot access normal synchronization.
   const ep=await readScopeEpoch(s,domain);need(epochOK(ep));
   const b={accountId,subject,sessionId:s.claims.session_id,identityRevision},binding=ep===1?b:{...b,scopeRevision:ep,scopeEpoch:ep};
   // Keep the original epoch-one history contract distinct from the restored versioned consent lane.
   const reader=ep===1?legacyRead:versionedRead,read=mode=>reader(binding,s.claims,domain,mode);
   const scope={status:"scope-verified",accountId,subject,identityRevision,releaseAdmission:false};
   const head=await read("head");need(head?.status==="head-verified");
   if(action==="head"){
    need(exact(a,["domain"]));return send({status:"sync-head-ready",scope,scopeEpoch:ep,revision:head.revision,digest:head.digest,releaseAdmission:false});
   }
   // Return only the requested current cloud revision and digest under the current scope epoch.
   if(action==="cloud"){
    need(exact(a,["domain","revision","digest","scopeEpoch"])&&a.scopeEpoch===ep&&a.revision===head.revision&&a.digest===head.digest);
    const chain=await read("chain"),row=chain?.history?.at(-1);need(row&&chain.revision===head.revision&&chain.digest===head.digest);
    const {baseDigest,...snapshot}=row;await validateScopedSnapshot(snapshot,scope,domain);
    // Recheck the verified head after reading history to avoid returning a snapshot against a changed head.
    need(same(head,await read("head")));
    return send({...snapshot,...(ep===1?{}:{scopeEpoch:ep,scopeRevision:ep})});
   }
   const restored=ep>1,build=restored?createScopedUpdateAtConsentTransactions:createScopedUpdateTransactions,digest=restored?scopedUpdateAtConsentReviewDigest:scopedUpdateReviewDigest;
   // Receipt recovery checks the exact scoped intent and does not reconstruct a new write proposal.
   if(action==="receipt"){
    need(exact(a,["domain","intent"])&&a.intent?.domain===domain&&a.intent.account===accountId&&a.intent.subject===subject&&a.intent.identityRevision===identityRevision&&(a.intent.scopeEpoch??1)===ep&&await digest(a.intent));
    const tx=build({...config,readLocal:async()=>null,readCheckpoint:async()=>null});
    return send(await tx.receipt(s.claims,a.intent));
   }
   need(action==="prepare"||action==="commit");
   need(exact(a,action==="prepare"?["domain","request","checkpoint","local"]:["domain","request","checkpoint","local","intent","confirmed"]));
   // Treat browser snapshots as proposed records and validate their scope before preparing a transaction.
   const checkpoint=structuredClone(a.checkpoint),local=structuredClone(a.local);
   need(exact(checkpoint,["accountId","subject","domain","revision","digest"])&&checkpoint.accountId===accountId&&checkpoint.subject===subject&&checkpoint.domain===domain);
   await validateScopedSnapshot(local,scope,domain);
   // Supply the active host lease as the write fence; a client confirmation is not independent authorization.
   const tx=build({...config,readCheckpoint:async()=>checkpoint,readLocal:async()=>local,writeAllowed:()=>lease.valid(),transactionFence:one=>lease.fence(one)});
   const plan=await tx.prepare(binding,s.claims,domain,a.request);need(plan.status==="scoped-update-reviewed");
   if(action==="prepare")return send(plan);
   // Rebuild the plan against current evidence and require exact reviewed intent equality at commit.
   need(a.confirmed===true&&same(plan.intent,a.intent)&&plan.confirmationDigest===await digest(a.intent));
   // Refresh the authenticated lease before issuing a single operation-bound confirmation.
   need(await lease.refresh());
   // Bind confirmation to browser/session identity, account, operation and the exact reviewed request digest.
   const token=await confirmations.issue({sessionRef:s.sessionRef,subject,session:s.claims.session_id,account:accountId,operation:"scoped-update",requestDigest:plan.confirmationDigest},{explicit:true,browserToken:s.browserToken});
   need(typeof token==="string");
   const result=await tx.write({browserToken:s.browserToken,sessionToken:s.sessionToken,browserEpoch:s.browserEpoch,generation:s.generation,confirmationToken:token},s.claims,plan.intent);
   // No automatic write retry. A client keeps its exact intent and can
   // verify the committed receipt after an interrupted response.
   return send(result);
  }catch{return held();}
 };
}
