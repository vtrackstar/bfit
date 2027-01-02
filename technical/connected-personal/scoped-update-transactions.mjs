// Default-off private sync candidate. Trusted local/checkpoint readers are
// still required. No public route, auto-upload, local apply or write retry.
import {reviewConflictFromVerifiedHistory} from "./scoped-history-review.mjs";
import {createScopedHistoryReader} from "./scoped-history-reader.mjs";
import {createInitialHistoryInventory} from "./initial-history-inventory.mjs";
const fields=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
// auth.jwt() and auth.uid() may prioritize legacy singular claim GUCs.
// A reused connection with either populated must be rejected before SQL admission.
const settings=["request.jwt.claims","request.jwt.claim","request.jwt.claim.sub","request.jwt.claim.role","bfit.training_subject","bfit.training_account","bfit.enrollment_subject","bfit.deletion_job_account","bfit.deletion_job_subject","bfit.deletion_worker_job","bfit.restricted_trial_approval"];
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("private identity held");};
const cleanSql="SELECT "+settings.map((k,i)=>"pg_catalog.current_setting('"+k+"',true) AS g"+i).join(",");


const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");

const flags=()=>({uploadAuthorized:false,releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});

const rk=["account","subject","request","identityRevision","consentRevision","epoch","sourceDigest","nextDigest","domain","baseDigest","baseRevision","historyProofDigest","localDigest","explicit"];
// A later update pins the observed base revision and digest and a different proposed digest; the current candidate supports at most revision 64.
export async function scopedUpdateReviewDigest(r){
 if(!exact(r,rk)||!uid(r.account)||!uid(r.subject)||r.account===r.subject||!uid(r.request)||!["identityRevision","consentRevision","epoch","baseRevision"].every(k=>uint(r[k])&&r[k]<Number.MAX_SAFE_INTEGER)||r.identityRevision<1||r.epoch<1||r.baseRevision<1||r.baseRevision>63||![r.sourceDigest,r.nextDigest,r.baseDigest,r.historyProofDigest,r.localDigest].every(hex)||r.nextDigest===r.baseDigest||!["training","nutrition"].includes(r.domain)||r.explicit!==true)return null;
 // The source digest commits to both the verified cloud history proof and the exact reviewed local snapshot.
 if(r.sourceDigest!==await hash(JSON.stringify(["bfit-scoped-update-source-v1",r.historyProofDigest,r.localDigest])))return null;
 return hash(JSON.stringify(["bfit-scoped-update-review-v1",r.account,r.request,r.identityRevision,r.consentRevision,r.epoch,r.sourceDigest,r.nextDigest,r.domain,r.baseDigest,r.baseRevision,true]));
}
export function createScopedUpdateTransactions({enabled=false,issuer,trialApprovalDigest,connectLane,readLocal,readCheckpoint,writeAllowed=null,transactionFence=null,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return Object.freeze({prepare:async()=>hold(),write:async()=>hold(),receipt:async()=>hold()});
 if(typeof issuer!=="string"||!/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer)||!hex(trialApprovalDigest)||![connectLane,readLocal,readCheckpoint,clock].every(v=>typeof v==="function"))throw Error("private scoped sync configuration");
 const config={enabled:true,issuer,trialApprovalDigest,connectLane,clock};
 const read=createScopedHistoryReader(config),inventory=createInitialHistoryInventory(config);
 async function derive(binding,claims,domain,request){
  need(["training","nutrition"].includes(domain)&&uid(request)&&exact(binding,["subject","sessionId","accountId","identityRevision"])&&uid(binding.accountId)&&uid(binding.subject)&&binding.subject===claims?.sub&&binding.sessionId===claims.session_id);
  binding=Object.freeze(structuredClone(binding));claims=Object.freeze(structuredClone(claims));
  // Refuse the scoped path unless the legacy inventory has been independently verified and no legacy snapshot is present.
  const i=await inventory(binding,claims);
  need(i?.status==="candidate-history-empty"&&i.legacyInventoryVerified===true&&i.legacySnapshotPresent===false);
  const target=Object.freeze({accountId:binding.accountId,subject:binding.subject,domain});
  const scope=()=>({status:"scope-verified",accountId:binding.accountId,subject:binding.subject,identityRevision:binding.identityRevision,releaseAdmission:false});
  // Reobserve the same identity, consent revision and epoch during merge review; a changed scope invalidates the proposal.
  const readScope=async()=>{const current=await inventory(binding,claims);need(current?.status==="candidate-history-empty"&&current.identityRevision===i.identityRevision&&current.consentRevision===i.consentRevision&&current.epoch===i.epoch&&current.legacyInventoryVerified===true&&current.legacySnapshotPresent===false);return scope();};
  // Derive the merge from independent history, head, checkpoint and local readers; this step has no write authority.
  const p=await reviewConflictFromVerifiedHistory({enabled:true,domain,readScope,readHead:()=>read(binding,claims,domain,"head"),readHistory:async()=> (await read(binding,claims,domain,"chain"))?.history,readCheckpoint:()=>readCheckpoint(target),readLocal:()=>readLocal(target),includePrivatePreview:true});
  need(p.status==="merge-preview-reviewed"&&typeof p.privateRaw==="string"&&await hash(p.privateRaw)===p.nextDigest&&hex(p.privateLocalDigest)&&hex(p.historyProofDigest));
  // Retain all evidence necessary to reproduce the exact reviewed update, not just its resulting rows.
  const intent={account:binding.accountId,subject:binding.subject,request,identityRevision:binding.identityRevision,consentRevision:i.consentRevision,epoch:i.epoch,sourceDigest:await hash(JSON.stringify(["bfit-scoped-update-source-v1",p.historyProofDigest,p.privateLocalDigest])),nextDigest:p.nextDigest,domain,baseDigest:p.baseDigest,baseRevision:p.baseRevision,historyProofDigest:p.historyProofDigest,localDigest:p.privateLocalDigest,explicit:true};
  need(await scopedUpdateReviewDigest(intent));return {intent,raw:p.privateRaw,counts:p.counts};
 }
 async function run(lane,c,op){
  let db,begun=false,committed=false,attempted=false;
  try{
   if(!exact(c,fields))return hold();c=Object.freeze(structuredClone(c));const t=clock(),fresh=n=>uint(n)&&n>=t&&c.iat<=n&&n-c.iat<=300&&n<c.exp;
   if(!uid(c.sub)||!uid(c.session_id)||c.iss!==issuer||c.aud!=="authenticated"||c.role!=="authenticated"||c.is_anonymous!==false||!uint(c.iat)||!uint(c.exp)||c.exp<=c.iat||c.exp-c.iat>3600||!fresh(t))return hold();
   // Writer and receipt connections have separate login and gateway contracts.
   const login=lane==="writer"?"bfit_customer_native_write_login":"bfit_customer_receipt_login",role=lane==="writer"?"bfit_customer_native_write_gateway":"bfit_customer_receipt_gateway";
   db=await connectLane(lane);const q=(s,a=[])=>db.query(s,a),one=async(s,a=[])=>{const v=await q(s,a);need(Array.isArray(v)&&v.length===1);return v[0];};
   const clean=async()=>{const v=await one(cleanSql);need(settings.every((_,i)=>v["g"+i]===null||v["g"+i]===""));};
   const scope=()=>one("SELECT current_user=session_user AS original,current_user::text AS role,session_user::text AS login");
   await q("BEGIN");begun=true;await q("SET LOCAL statement_timeout='5s'");await q("SET LOCAL lock_timeout='2s'");
   const original=await scope();need(original.original===true&&original.role===login&&original.login===login);
   need((await one("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user")).restricted===true);
   const memberships=await q("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");need(memberships.length===1&&memberships[0].role===role);need((await one("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[role])).inherited===false);
   // Reject ambient operation or claim context before installing the verified transaction-local context.
   await clean();await q("SET LOCAL ROLE "+role);const during=await scope();need(during.original===false&&during.role===role&&during.login===login);await clean();
   await q("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(c)]);await q("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   if(lane==="writer"&&writeAllowed!==null)need(writeAllowed()===true);
   // Same restricted writer connection and transaction, not a second
   // membership read connection. A denied fence rolls back the write.
   if(lane==="writer"&&transactionFence!==null)need(await transactionFence(one)===true);
   // Recheck the writer fence after the operation while the same database transaction is open.
   const v=await op(one,c);need(v&&fresh(clock()));
   if(lane==="writer"&&transactionFence!==null)need(await transactionFence(one)===true);
   await q("SELECT set_config('request.jwt.claims','',true)");await q("SELECT set_config('bfit.restricted_trial_approval','',true)");await clean();await q("RESET ROLE");const after=await scope();need(after.original===true&&after.role===login&&after.login===login);await clean();need(fresh(clock()));
   if(lane==="writer"&&writeAllowed!==null)need(writeAllowed()===true);
   // An uncertain commit requires independent receipt reconciliation, not an automatic update retry.
   attempted=true;await q("COMMIT");committed=true;return {...v,...flags()};
  }catch{return attempted&&lane==="writer"?{status:"commit-review-required",...flags()}:hold();}finally{if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}}
 }


 return Object.freeze({
  async prepare(binding,claims,domain,request){
   try{const x=await derive(binding,claims,domain,request);return {status:"scoped-update-reviewed",intent:x.intent,confirmationDigest:await scopedUpdateReviewDigest(x.intent),counts:x.counts,...flags()};}catch{return hold();}
  },
  async write(context,claims,intent){
   try{
    context=structuredClone(context);claims=structuredClone(claims);intent=structuredClone(intent);
    if(!await scopedUpdateReviewDigest(intent)||claims?.sub!==intent.subject||!exact(context,["browserToken","sessionToken","browserEpoch","generation","confirmationToken"])||![context.browserToken,context.sessionToken,context.confirmationToken].every(hex)||!uint(context.browserEpoch)||!uint(context.generation))return hold();
    // Rebuild the merge against current trusted evidence; any changed reviewed field holds the entire write.
    const x=await derive({subject:intent.subject,sessionId:claims.session_id,accountId:intent.account,identityRevision:intent.identityRevision},claims,intent.domain,intent.request);
    need(rk.every(k=>x.intent[k]===intent[k]));
    const [browser,ref,grant]=await Promise.all([hash(context.browserToken),hash(context.sessionToken),hash(context.confirmationToken)]);
    return run("writer",claims,async(one)=>{
     // The restricted writer compares the reviewed base and confirmation in the durable transaction.
     const v=(await one("SELECT bfit_account.customer_scoped_update($1,$2,$3,$4,$5::uuid,$6::uuid,$7,$8,$9,$10,$11,$12,$13,$14,$15,true) AS result",[browser,ref,context.browserEpoch,context.generation,intent.account,intent.request,intent.identityRevision,intent.consentRevision,intent.epoch,grant,intent.domain,intent.sourceDigest,intent.baseDigest,intent.baseRevision,x.raw])).result;
     // Accept only the exact next revision and reviewed payload digest.
     need(exact(v,["status","domain","revision","digest","releaseAdmission"])&&v.status==="committed"&&v.domain===intent.domain&&v.revision===intent.baseRevision+1&&v.digest===intent.nextDigest&&v.releaseAdmission===false);
     return {status:"commit-acknowledged",domain:v.domain,revision:v.revision,digest:v.digest};
    });
   }catch{return hold();}
  },
  async receipt(claims,intent){
   try{claims=structuredClone(claims);intent=structuredClone(intent);if(!await scopedUpdateReviewDigest(intent)||claims?.sub!==intent.subject)return hold();
    // Look up the precise successor receipt without rederiving or submitting a new write.
    return run("receipt",claims,async(one,c)=>{
     const v=(await one("SELECT bfit_account.customer_scoped_update_receipt($1::uuid,$2,$3::uuid,$4,$5,$6,$7) AS result",[intent.account,intent.domain,intent.request,intent.baseRevision+1,intent.sourceDigest,intent.baseDigest,intent.nextDigest])).result;
     need(exact(v,["status","domain","revision","digest","releaseAdmission"])&&v.status==="receipt-verified"&&v.domain===intent.domain&&v.revision===intent.baseRevision+1&&v.digest===intent.nextDigest&&v.releaseAdmission===false);
     return {status:"receipt-verified",subject:c.sub,account:intent.account,domain:intent.domain,request:intent.request,sourceDigest:intent.sourceDigest,baseDigest:intent.baseDigest,revision:v.revision,digest:v.digest};
    });
   }catch{return hold();}
  }
 });
}
