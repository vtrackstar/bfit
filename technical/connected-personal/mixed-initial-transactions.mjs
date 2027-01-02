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
const rk=["account","request","identityRevision","consentRevision","epoch","sourceDigest","nextDigest","explicitTraining","explicitNutrition"];
const flags=()=>({uploadAuthorized:false,releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});
export async function mixedInitialReviewDigest(r){
 if(!exact(r,rk)||!uid(r.account)||!uid(r.request)||!["identityRevision","consentRevision","epoch"].every(k=>uint(r[k])&&r[k]<Number.MAX_SAFE_INTEGER)||r.identityRevision<1||r.epoch<1||!hex(r.sourceDigest)||!hex(r.nextDigest)||r.explicitTraining!==true||r.explicitNutrition!==true)return null;
 return hash(JSON.stringify(["bfit-mixed-initial-review-v1",r.account,r.request,r.identityRevision,r.consentRevision,r.epoch,r.sourceDigest,r.nextDigest,true,true]));
}
// Trusted candidate only. Independent semantic review and checkpoint are upstream;
// not a browser-facing write path or a general Personal/nutrition migration codec.
export function createMixedInitialTransactions({enabled=false,issuer,trialApprovalDigest,connectLane,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return {write:async()=>hold(),receipt:async()=>hold()};
 if(typeof issuer!=="string"||!hex(trialApprovalDigest)||typeof connectLane!=="function")throw Error("private mixed configuration");
 async function run(lane,c,op){
  let db,begun=false,committed=false,attempted=false;
  try{
   if(!exact(c,fields))return hold();c=Object.freeze(structuredClone(c));const t=clock(),fresh=n=>uint(n)&&n>=t&&c.iat<=n&&n-c.iat<=300&&n<c.exp;
   if(!uid(c.sub)||!uid(c.session_id)||c.iss!==issuer||c.aud!=="authenticated"||c.role!=="authenticated"||c.is_anonymous!==false||!uint(c.iat)||!uint(c.exp)||c.exp<=c.iat||c.exp-c.iat>3600||!fresh(t))return hold();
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
   const v=await op(one,c);need(v&&fresh(clock()));
   await q("SELECT set_config('request.jwt.claims','',true)");await q("SELECT set_config('bfit.restricted_trial_approval','',true)");await clean();await q("RESET ROLE");const after=await scope();need(after.original===true&&after.role===login&&after.login===login);await clean();need(fresh(clock()));attempted=true;await q("COMMIT");committed=true;return {...v,...flags()};
  }catch{return attempted&&lane==="writer"?{status:"commit-review-required",...flags()}:hold();}finally{if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}}
 }
 return Object.freeze({
  async write(context,claims,review,reviewedRows){
   try{
    context=structuredClone(context);review=structuredClone(review);
    if(!await mixedInitialReviewDigest(review)||!exact(context,["browserToken","sessionToken","browserEpoch","generation","confirmationToken"])||![context.browserToken,context.sessionToken,context.confirmationToken].every(hex)||!uint(context.browserEpoch)||!uint(context.generation)||typeof reviewedRows!=="string"||new TextEncoder().encode(reviewedRows).length>2400000||await hash(reviewedRows)!==review.nextDigest)return hold();
    const [browser,ref,grant]=await Promise.all([hash(context.browserToken),hash(context.sessionToken),hash(context.confirmationToken)]);
    return run("writer",claims,async(one,c)=>{
     need((await one("SELECT bfit_customer_state.consume_mixed_initial_confirmation($1,$2,$3,$4,$5::uuid,$6::uuid,$7::uuid,$8,$9,$10,$11,$12,$13::uuid,$14,$15) AS result",[browser,ref,context.browserEpoch,context.generation,review.account,c.sub,c.session_id,"mixed-initial-link",review.identityRevision,review.consentRevision,review.epoch,grant,review.request,review.sourceDigest,review.nextDigest])).result===true);
     const i=(await one("SELECT bfit_account.customer_mixed_writer_inventory($1::uuid) AS result",[review.account])).result;
     need(i?.status==="candidate-history-empty"&&i.accountId===review.account&&i.identityRevision===review.identityRevision&&i.consentRevision===review.consentRevision&&i.epoch===review.epoch&&i.legacyInventoryVerified===true&&i.legacySnapshotPresent===false&&i.uploadAuthorized===false&&i.releaseAdmission===false);
     const v=(await one("SELECT bfit_account.customer_link_reviewed_mixed_initial($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,true,true) AS result",[review.account,review.request,review.identityRevision,review.consentRevision,review.epoch,review.sourceDigest,reviewedRows,review.nextDigest])).result;
     need(exact(v,["status","revision","digest","releaseAdmission"])&&v.status==="committed"&&v.revision===1&&v.digest===review.nextDigest&&v.releaseAdmission===false);
     return {status:"commit-acknowledged",revision:1,digest:v.digest};
    });
   }catch{return hold();}
  },
  async receipt(claims,review){
   try{review=structuredClone(review);if(!await mixedInitialReviewDigest(review))return hold();
    return run("receipt",claims,async(one,c)=>{
     const v=(await one("SELECT bfit_account.customer_initial_mixed_receipt($1::uuid,$2::uuid,$3,$4) AS result",[review.account,review.request,review.sourceDigest,review.nextDigest])).result;
     need(exact(v,["status","revision","digest","releaseAdmission"])&&v.status==="receipt-verified"&&v.revision===1&&v.digest===review.nextDigest&&v.releaseAdmission===false);
     return {status:"receipt-verified",subject:c.sub,account:review.account,request:review.request,sourceDigest:review.sourceDigest,revision:1,digest:v.digest};
    });
   }catch{return hold();}
  }
 });
}
