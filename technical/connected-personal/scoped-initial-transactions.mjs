import {prepareScopedInitialMigration} from "./scoped-initial-migration.mjs";
// Isolated read-only adapter: reuse existing history lane and trusted locked
// customer functions; no direct QA/Auth/identity table access or new roles.
// Claims must come ONLY from the internal provider-verified projection.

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
const rk=["account","subject","request","identityRevision","consentRevision","epoch","sourceDigest","nextDigest","domain","checkpointDigest","packetDigest","explicit"];
// This confirmation binds the selected initial transfer; the full intent, including subject and packet digest, is independently compared before writing.
export async function scopedInitialReviewDigest(r){
 if(!exact(r,rk)||!uid(r.account)||!uid(r.subject)||r.account===r.subject||!uid(r.request)||!["identityRevision","consentRevision","epoch"].every(k=>uint(r[k])&&r[k]<Number.MAX_SAFE_INTEGER)||r.identityRevision<1||r.epoch<1||![r.sourceDigest,r.nextDigest,r.checkpointDigest,r.packetDigest].every(hex)||!["training","nutrition"].includes(r.domain)||r.explicit!==true)return null;
 return hash(JSON.stringify(["bfit-scoped-initial-review-v1",r.account,r.request,r.identityRevision,r.consentRevision,r.epoch,r.sourceDigest,r.nextDigest,r.domain,r.checkpointDigest,true]));
}
// Server-only candidate: readers must be internal trusted adapters, never
// caller-supplied JSON or a browser assertion of backup verification.
export function createScopedInitialTransactions({enabled=false,issuer,trialApprovalDigest,connectLane,sourceReaders,readSelectedProposal,writeAllowed=null,transactionFence=null,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return Object.freeze({prepare:async()=>hold(),write:async()=>hold(),receipt:async()=>hold()});
 if(typeof issuer!=="string"||!/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer)||!hex(trialApprovalDigest)||typeof connectLane!=="function"||(!sourceReaders&&typeof readSelectedProposal!=="function")||(sourceReaders&&readSelectedProposal!==undefined))throw Error("private scoped configuration");
 // Use trusted internal evidence ports; a browser assertion does not prove the local source or backup.
 const readers=Object.freeze({...sourceReaders});
 const derive=async(domain,request)=>{
  need(["training","nutrition"].includes(domain)&&uid(request));
  // Re-read the selected proposal and verify its raw bytes against the expected digest.
  if(typeof readSelectedProposal==="function"){
   const x=await readSelectedProposal(domain,request);
   need(x?.intent?.domain===domain&&x.intent.request===request&&typeof x.raw==="string"&&await hash(x.raw)===x.intent.nextDigest&&await scopedInitialReviewDigest(x.intent));
   return x;
  }
  // The initial transfer derives its payload from a reviewed snapshot rather than sending every local record.
  const p=await prepareScopedInitialMigration({...readers,enabled:true,includePrivatePacket:true});
  need(p.status==="scoped-payload-reviewed"&&p.privatePacket?.selection?.[domain]===true);
  const x=p.privatePacket,raw=JSON.stringify(x[domain].rows);
  need(await hash(raw)===x[domain].digest);
  const intent={account:x.accountId,subject:x.subject,request,identityRevision:x.identityRevision,consentRevision:x.consentRevision,epoch:x.epoch,sourceDigest:x.sourceDigest,nextDigest:x[domain].digest,domain,checkpointDigest:x.checkpointDigest,packetDigest:p.packetDigest,explicit:true};
  need(await scopedInitialReviewDigest(intent));
  return {intent,raw};
 };
 async function run(lane,c,op){
  let db,begun=false,committed=false,attempted=false;
  try{
   if(!exact(c,fields))return hold();c=Object.freeze(structuredClone(c));const t=clock(),fresh=n=>uint(n)&&n>=t&&c.iat<=n&&n-c.iat<=300&&n<c.exp;
   if(!uid(c.sub)||!uid(c.session_id)||c.iss!==issuer||c.aud!=="authenticated"||c.role!=="authenticated"||c.is_anonymous!==false||!uint(c.iat)||!uint(c.exp)||c.exp<=c.iat||c.exp-c.iat>3600||!fresh(t))return hold();
   // Use separate restricted database lanes for mutations and independent receipt reads.
   const login=lane==="writer"?"bfit_customer_native_write_login":"bfit_customer_receipt_login",role=lane==="writer"?"bfit_customer_native_write_gateway":"bfit_customer_receipt_gateway";
   db=await connectLane(lane);const q=(s,a=[])=>db.query(s,a),one=async(s,a=[])=>{const v=await q(s,a);need(Array.isArray(v)&&v.length===1);return v[0];};
   const clean=async()=>{const v=await one(cleanSql);need(settings.every((_,i)=>v["g"+i]===null||v["g"+i]===""));};
   const scope=()=>one("SELECT current_user=session_user AS original,current_user::text AS role,session_user::text AS login");
   await q("BEGIN");begun=true;await q("SET LOCAL statement_timeout='5s'");await q("SET LOCAL lock_timeout='2s'");
   const original=await scope();need(original.original===true&&original.role===login&&original.login===login);
   need((await one("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user")).restricted===true);
   const memberships=await q("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");need(memberships.length===1&&memberships[0].role===role);need((await one("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[role])).inherited===false);
   await clean();await q("SET LOCAL ROLE "+role);const during=await scope();need(during.original===false&&during.role===role&&during.login===login);await clean();
   await q("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(c)]);await q("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   // Check the current write lease before the operation and again immediately before commit.
   if(lane==="writer"&&writeAllowed!==null)need(writeAllowed()===true);
   // Same restricted writer connection and transaction, not a second
   // membership read connection. A denied fence rolls back the write.
   if(lane==="writer"&&transactionFence!==null)need(await transactionFence(one)===true);
   // Require a valid operation result and current claims before the final same-transaction fence.
   const v=await op(one,c);need(v&&fresh(clock()));
   if(lane==="writer"&&transactionFence!==null)need(await transactionFence(one)===true);
   await q("SELECT set_config('request.jwt.claims','',true)");await q("SELECT set_config('bfit.restricted_trial_approval','',true)");await clean();await q("RESET ROLE");const after=await scope();need(after.original===true&&after.role===login&&after.login===login);await clean();need(fresh(clock()));
   // Check the current write lease before the operation and again immediately before commit.
   if(lane==="writer"&&writeAllowed!==null)need(writeAllowed()===true);
   // A missing commit acknowledgement may mean the write committed; the caller must reconcile via receipt rather than automatically resubmit.
   attempted=true;await q("COMMIT");committed=true;return {...v,...flags()};
  }catch{return attempted&&lane==="writer"?{status:"commit-review-required",...flags()}:hold();}finally{if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}}
 }

 return Object.freeze({
  async prepare(domain,request){
   try{const x=await derive(domain,request);return {status:"scoped-intent-reviewed",intent:x.intent,confirmationDigest:await scopedInitialReviewDigest(x.intent),...flags()};}catch{return hold();}
  },
  async write(context,claims,intent){
   try{
    // Detach the reviewed intent and confirmation context before asynchronous rederivation.
    context=structuredClone(context);intent=structuredClone(intent);claims=structuredClone(claims);
    if(!await scopedInitialReviewDigest(intent)||claims?.sub!==intent.subject||!exact(context,["browserToken","sessionToken","browserEpoch","generation","confirmationToken"])||![context.browserToken,context.sessionToken,context.confirmationToken].every(hex)||!uint(context.browserEpoch)||!uint(context.generation))return hold();
    const x=await derive(intent.domain,intent.request);
    // Require every original reviewed intent field to match the newly derived source.
    need(rk.every(k=>x.intent[k]===intent[k]));
    // Pass hashes of the opaque browser, session and confirmation tokens into the restricted writer.
    const [browser,ref,grant]=await Promise.all([hash(context.browserToken),hash(context.sessionToken),hash(context.confirmationToken)]);
    return run("writer",claims,async(one,c)=>{
     // The first write is acknowledged only for revision one with the reviewed exact domain and payload digest.
     const v=(await one("SELECT bfit_account.customer_scoped_initial_write($1,$2,$3,$4,$5::uuid,$6::uuid,$7,$8,$9,$10,$11,$12,$13,$14,true) AS result",[browser,ref,context.browserEpoch,context.generation,intent.account,intent.request,intent.identityRevision,intent.consentRevision,intent.epoch,grant,intent.domain,intent.sourceDigest,intent.checkpointDigest,x.raw])).result;
     need(exact(v,["status","domain","revision","digest","releaseAdmission"])&&v.status==="committed"&&v.domain===intent.domain&&v.revision===1&&v.digest===intent.nextDigest&&v.releaseAdmission===false);
     return {status:"commit-acknowledged",domain:v.domain,revision:1,digest:v.digest};
    });
   }catch{return hold();}
  },
  async receipt(claims,intent){
   try{intent=structuredClone(intent);claims=structuredClone(claims);if(!await scopedInitialReviewDigest(intent)||claims?.sub!==intent.subject)return hold();
    // Receipt recovery checks retained identity and digest evidence through a read lane; it does not initiate another transfer.
    return run("receipt",claims,async(one,c)=>{
     const v=(await one("SELECT bfit_account.customer_scoped_initial_receipt($1::uuid,$2,$3::uuid,$4,$5,$6) AS result",[intent.account,intent.domain,intent.request,intent.sourceDigest,intent.checkpointDigest,intent.nextDigest])).result;
     need(exact(v,["status","domain","revision","digest","releaseAdmission"])&&v.status==="receipt-verified"&&v.domain===intent.domain&&v.revision===1&&v.digest===intent.nextDigest&&v.releaseAdmission===false);
     return {status:"receipt-verified",subject:c.sub,account:intent.account,domain:intent.domain,request:intent.request,sourceDigest:intent.sourceDigest,checkpointDigest:intent.checkpointDigest,revision:1,digest:v.digest};
    });
   }catch{return hold();}
  }
 });
}
