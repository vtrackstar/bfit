// Isolated read-only adapter: reuse existing control lane and trusted locked
// customer functions; no direct QA/Auth/identity table access or new roles.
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
export function createControlLaneIdentityInspection({enabled=false,issuer,trialApprovalDigest,admissionMode="restricted-trial",connectLane,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>null;
 if(typeof issuer!=="string"||!/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer)||!["restricted-trial","public"].includes(admissionMode)||(admissionMode==="restricted-trial"&&(typeof trialApprovalDigest!=="string"||!/^[a-f0-9]{64}$/.test(trialApprovalDigest)))||typeof connectLane!=="function"||typeof clock!=="function")throw Error("private identity configuration");
 return async (binding,verifiedClaims,{enroll=false}={})=>{
  let db,begun=false,committed=false;
  try{
   // Enrollment is a separate public-mode operation; the restricted trial inspection cannot enroll.
   if(enroll!==false&&(enroll!==true||admissionMode!=="public"))return null;
   if(!exact(binding,["subject","sessionId"])||!exact(verifiedClaims,fields))return null;
   // Detach the exact verified claim projection and evaluate freshness in Unix seconds.
   const c=Object.freeze(structuredClone(verifiedClaims)),t=clock();
   const fresh=n=>uint(n)&&n>=t&&c.iat<=n&&n-c.iat<=300&&n<c.exp;
   if(!uid(c.sub)||!uid(c.session_id)||binding.subject!==c.sub||binding.sessionId!==c.session_id||c.iss!==issuer||c.aud!=="authenticated"||c.role!=="authenticated"||c.is_anonymous!==false||!uint(c.iat)||!uint(c.exp)||c.exp<=c.iat||c.exp-c.iat>3600||!fresh(t))return null;
   // Select the dedicated control connection only after the identity and claims preflight passes.
   db=await connectLane("control");
   const q=(sql,args=[])=>db.query(sql,args);
   const one=async(sql,args=[])=>{const r=await q(sql,args);need(Array.isArray(r)&&r.length===1);return r[0];};
   const clean=async()=>{const v=await one(cleanSql);need(settings.every((_,i)=>v["g"+i]===null||v["g"+i]===""));};
   const scope=()=>one("SELECT current_user=session_user AS original,current_user::text AS role,session_user::text AS login");
   // Keep role selection, transaction-local claims and all authority checks inside one bounded transaction.
   await q("BEGIN");begun=true;
   await q("SET LOCAL statement_timeout='5s'");await q("SET LOCAL lock_timeout='2s'");
   // Verify the actual connected login rather than trusting the pool or connection label.
   const original=await scope();need(original.original===true&&original.role===LOGIN&&original.login===LOGIN);
   need((await one("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user")).restricted===true);
   // The control login must have exactly the intended noninherited gateway membership.
   const memberships=await q("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");
   need(memberships.length===1&&memberships[0].role===ROLE);
   need((await one("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[ROLE])).inherited===false);
   // Reject ambient claim or operation settings before entering the restricted role.
   await clean();await q("SET LOCAL ROLE "+ROLE);
   // Confirm the role switch and original session login before installing verified claims.
   const during=await scope();need(during.original===false&&during.role===ROLE&&during.login===LOGIN);
   await clean();
   await q("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(c)]);
   if(admissionMode==="restricted-trial")await q("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   // Public admission and exact restricted-trial approval are separate database checks, not client flags.
   const trial=async account=>{const row=admissionMode==="public"?await one("SELECT bfit_account.customer_public_release_enabled() AS result"):await one("SELECT bfit_account.customer_trial_scope_matches($1::uuid,$2::uuid) AS result",[c.sub,account]);need(exact(row,["result"])&&row.result===true);};
   // Check admission before resolving or creating an account, then bind it to the returned account identity.
   await trial(null);
   let enrolled=null;
   if(enroll===true){
    enrolled=(await one("SELECT bfit_account.customer_enroll(true) AS result")).result;
    need(enrolled?.status==="account-ready"&&uid(enrolled.accountId)&&enrolled.accountId!==c.sub&&enrolled.uploadAuthorized===false&&enrolled.releaseAdmission===false);
   }
   // Resolve the account through its scoped function; the provider subject is not the application account ID.
   const own=(await one("SELECT bfit_account.customer_own_account() AS result")).result;
   need(exact(own,["status","accountId","releaseAdmission"])&&own.status==="own-account-verified"&&uid(own.accountId)&&own.accountId!==c.sub&&own.releaseAdmission===false);
   const account=own.accountId;if(enrolled)need(enrolled.accountId===account);await trial(account);
   // Read lifecycle and consent revisions without granting upload authority, including paused identity-only access.
   const state=(await one("SELECT bfit_account.customer_consent_control($1::uuid,'inspect',NULL,NULL,NULL,false) AS result",[account])).result;
   need(exact(state,["status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"])&&state.status==="account-state"&&["active","paused"].includes(state.lifecycle)&&[state.identityRevision,state.consentRevision,state.epoch].every(uint)&&state.identityRevision>=1&&state.epoch>=1&&typeof state.enabled==="boolean"&&(!state.enabled||state.lifecycle==="active")&&state.uploadAuthorized===false&&state.releaseAdmission===false);
   if(enrolled)need(enrolled.revision===state.identityRevision&&enrolled.consent?.identityRevision===state.identityRevision&&enrolled.consent?.consentRevision===state.consentRevision&&enrolled.consent?.epoch===state.epoch&&enrolled.consent?.enabled===state.enabled);
   // Recheck admission and freshness before clearing transaction-local authority context.
   await trial(account);need(fresh(clock()));
   await q("SELECT set_config('request.jwt.claims','',true)");await q("SELECT set_config('bfit.restricted_trial_approval','',true)");
   await clean();await q("RESET ROLE");
   // Verify role restoration and empty claim settings before committing.
   const after=await scope();need(after.original===true&&after.role===LOGIN&&after.login===LOGIN);
   await clean();need(fresh(clock()));await q("COMMIT");committed=true;
   // A committed inspection whose proof has expired before return is not a usable admission result.
   if(!fresh(clock()))return null;
   return {subject:c.sub,sessionId:c.session_id,active:true,restrictedTrial:admissionMode==="restricted-trial",...(admissionMode==="public"?{publicAdmission:true}:{}),accountId:account,identityRevision:state.identityRevision,lifecycle:state.lifecycle};
  }catch{return null;}
  // Roll back an uncommitted transaction and close its connection on every exit.
  finally{if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}}
 };
}
