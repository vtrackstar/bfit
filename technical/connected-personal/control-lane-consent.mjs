// Isolated consent-only transaction candidate: reuse existing control lane and trusted locked
// customer functions; no direct QA/Auth/identity or state table access.
// Claims must come ONLY from the internal provider-verified projection.
const LOGIN="bfit_customer_control_login",ROLE="bfit_customer_control_gateway";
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
const revisions=["identityRevision","consentRevision","epoch"];
const hold=()=>({status:"review-required",uploadAuthorized:false,releaseAdmission:false});
// Bind the explicit pause/resume operation to the reviewed account and all relevant revisions.
export async function controlReviewDigest(review){
 if(!exact(review,["account","operation",...revisions,"explicit"])||!uid(review.account)||!["pause","resume"].includes(review.operation)||review.explicit!==true||!revisions.every(k=>uint(review[k])&&review[k]<Number.MAX_SAFE_INTEGER)||review.identityRevision<1||review.epoch<1)return null;
 return hash(JSON.stringify(["bfit-control-review-v1",review.account,review.operation,...revisions.map(k=>review[k]),true]));
}
export function createControlLaneConsentMutation({enabled=false,issuer,trialApprovalDigest,connectLane,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>hold();
 if(typeof issuer!=="string"||!/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer)||!hex(trialApprovalDigest)||typeof connectLane!=="function"||typeof clock!=="function")throw Error("private consent configuration");
 return async (context,verifiedClaims,review)=>{
  let db,begun=false,committed=false,commitAttempted=false;
  try{
   if(!exact(context,["browserToken","sessionToken","browserEpoch","generation","confirmationToken"])||![context.browserToken,context.sessionToken,context.confirmationToken].every(hex)||!uint(context.browserEpoch)||!uint(context.generation)||!exact(verifiedClaims,fields))return hold();
   // Freeze detached request and verified claim values before asynchronous checks.
   context=Object.freeze(structuredClone(context));review=Object.freeze(structuredClone(review));const c=Object.freeze(structuredClone(verifiedClaims)),t=clock();
   if(!await controlReviewDigest(review))return hold();
   // Use the injected clock to enforce short-lived provider evidence throughout the transaction.
   const fresh=n=>uint(n)&&n>=t&&c.iat<=n&&n-c.iat<=300&&n<c.exp;
   if(!uid(c.sub)||!uid(c.session_id)||c.iss!==issuer||c.aud!=="authenticated"||c.role!=="authenticated"||c.is_anonymous!==false||!uint(c.iat)||!uint(c.exp)||c.exp<=c.iat||c.exp-c.iat>3600||!fresh(t)||review.account===c.sub)return hold();
   // Derive credential references before opening the database transaction; raw tokens do not become SQL arguments.
   const [browser,ref,confirmation]=await Promise.all([hash(context.browserToken),hash(context.sessionToken),hash(context.confirmationToken)]);
   db=await connectLane("control");const q=(sql,args=[])=>db.query(sql,args);
   const one=async(sql,args=[])=>{const rows=await q(sql,args);need(Array.isArray(rows)&&rows.length===1);return rows[0];};
   const clean=async()=>{const v=await one(cleanSql);need(settings.every((_,i)=>v["g"+i]===null||v["g"+i]===""));};
   const scope=()=>one("SELECT current_user=session_user AS original,current_user::text AS role,session_user::text AS login");
   await q("BEGIN");begun=true;
   await q("SET LOCAL statement_timeout='5s'");await q("SET LOCAL lock_timeout='2s'");
   // Verify the actual login and restricted role membership rather than trusting the lane name.
   const original=await scope();need(original.original===true&&original.role===LOGIN&&original.login===LOGIN);
   need((await one("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user")).restricted===true);
   const memberships=await q("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");
   need(memberships.length===1&&memberships[0].role===ROLE);need((await one("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[ROLE])).inherited===false);
   // Reject residual request context before and after switching to the scoped gateway role.
   await clean();await q("SET LOCAL ROLE "+ROLE);
   const during=await scope();need(during.original===false&&during.role===ROLE&&during.login===LOGIN);await clean();
   await q("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(c)]);await q("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   // Browser/credential locks precede account gate/consent locks. No remote IO
   // while the SQL transaction is open. Exact token is consumed in this tx.
   // Consume the operation-bound confirmation under the browser and credential locks before changing consent.
   const admitted=await one("SELECT bfit_customer_state.consume_control_confirmation($1,$2,$3,$4,$5::uuid,$6::uuid,$7::uuid,$8,$9,$10,$11,$12) AS result",[browser,ref,context.browserEpoch,context.generation,review.account,c.sub,c.session_id,review.operation,...revisions.map(k=>review[k]),confirmation]);
   need(admitted.result===true);need(fresh(clock()));
   const trial=async()=>need((await one("SELECT bfit_account.customer_trial_scope_matches($1::uuid,$2::uuid) AS result",[c.sub,review.account])).result===true);
   await trial();
   // The trusted account function owns consent mutation; the caller verifies its exact revision and lifecycle result.
   const state=(await one("SELECT bfit_account.customer_consent_control($1::uuid,$2,$3,$4,$5,true) AS result",[review.account,review.operation,...revisions.map(k=>review[k])])).result;
   // Resuming account lifecycle does not automatically restore upload permission; scoped reconsent remains separate.
   need(exact(state,["status","lifecycle",...revisions,"enabled","uploadAuthorized","releaseAdmission"])&&state.status==="control-applied"&&state.lifecycle===(review.operation==="pause"?"paused":"active")&&revisions.every(k=>state[k]===review[k]+1)&&state.enabled===false&&state.uploadAuthorized===false&&state.releaseAdmission===false);
   await trial();need(fresh(clock()));
   await q("SELECT set_config('request.jwt.claims','',true)");await q("SELECT set_config('bfit.restricted_trial_approval','',true)");
   // Clear transaction-local claim context and verify return to the restricted login before commit.
   await clean();await q("RESET ROLE");const after=await scope();need(after.original===true&&after.role===LOGIN&&after.login===LOGIN);
   await clean();need(fresh(clock()));commitAttempted=true;await q("COMMIT");committed=true;
   // A lost acknowledgement must not be retried; reconcile durable account state.
   return state;
  // Distinguish uncertain commit outcome from an ordinary hold; reconciliation is required instead of a retry.
  }catch{return commitAttempted?{status:"commit-review-required",uploadAuthorized:false,releaseAdmission:false}:hold();}
  // Rollback uncommitted work where possible and close the scoped connection on every path.
  finally{if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}}
 };
}
