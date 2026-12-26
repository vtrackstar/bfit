// Private explicit consent-version reader; old adapter remains unchanged.
// Isolated read-only adapter: reuse existing history lane and trusted locked
// customer functions; no direct QA/Auth/identity table access or new roles.
// Claims must come ONLY from the internal provider-verified projection.
const LOGIN="bfit_customer_history_login",ROLE="bfit_customer_history_gateway";
const fields=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
// auth.jwt() and auth.uid() may prioritize legacy singular claim GUCs.
// A reused connection with either populated must be rejected before SQL admission.
const settings=["request.jwt.claims","request.jwt.claim","request.jwt.claim.sub","request.jwt.claim.role","bfit.training_subject","bfit.training_account","bfit.enrollment_subject","bfit.deletion_job_account","bfit.deletion_job_subject","bfit.deletion_worker_job","bfit.restricted_trial_approval"];
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("private identity held");};
const cleanSql="SELECT "+settings.map((k,i)=>"pg_catalog.current_setting('"+k+"',true) AS g"+i).join(",");

export function createScopedHistoryAtConsentReader({enabled=false,issuer,trialApprovalDigest,connectLane,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>null;
 if(typeof issuer!=="string"||!/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer)||typeof trialApprovalDigest!=="string"||!/^[a-f0-9]{64}$/.test(trialApprovalDigest)||typeof connectLane!=="function")throw Error("private history configuration");
 return async (binding,verifiedClaims,domain,mode)=>{
  let db,begun=false,committed=false;
  try{
   if(!["training","nutrition"].includes(domain)||!["head","chain"].includes(mode)||!exact(binding,["subject","sessionId","accountId","identityRevision","scopeRevision","scopeEpoch"])||!uid(binding.accountId)||!uint(binding.identityRevision)||binding.identityRevision<1||!uint(binding.scopeRevision)||binding.scopeRevision<1||binding.scopeRevision>=Number.MAX_SAFE_INTEGER||binding.scopeRevision%2!==1||binding.scopeRevision!==binding.scopeEpoch||!exact(verifiedClaims,fields))return null;
   binding=Object.freeze(structuredClone(binding));const c=Object.freeze(structuredClone(verifiedClaims)),t=clock();
   const fresh=n=>uint(n)&&n>=t&&c.iat<=n&&n-c.iat<=300&&n<c.exp;
   if(!uid(c.sub)||!uid(c.session_id)||binding.subject!==c.sub||binding.sessionId!==c.session_id||c.iss!==issuer||c.aud!=="authenticated"||c.role!=="authenticated"||c.is_anonymous!==false||!uint(c.iat)||!uint(c.exp)||c.exp<=c.iat||c.exp-c.iat>3600||!fresh(t))return null;
   db=await connectLane("history");const q=(sql,args=[])=>db.query(sql,args);
   const one=async(sql,args=[])=>{const r=await q(sql,args);need(Array.isArray(r)&&r.length===1);return r[0];};
   const clean=async()=>{const v=await one(cleanSql);need(settings.every((_,i)=>v["g"+i]===null||v["g"+i]===""));};
   const scope=()=>one("SELECT current_user=session_user AS original,current_user::text AS role,session_user::text AS login");
   await q("BEGIN");begun=true;await q("SET LOCAL statement_timeout='5s'");await q("SET LOCAL lock_timeout='2s'");
   const original=await scope();need(original.original===true&&original.role===LOGIN&&original.login===LOGIN);
   need((await one("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user")).restricted===true);
   const memberships=await q("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");
   need(memberships.length===1&&memberships[0].role===ROLE);need((await one("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[ROLE])).inherited===false);
   await clean();await q("SET LOCAL ROLE "+ROLE);const during=await scope();need(!during.original&&during.role===ROLE&&during.login===LOGIN);await clean();
   await q("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(c)]);await q("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   const v=(await one("SELECT bfit_account.customer_scoped_history_at_consent($1::uuid,$2,$3,$4,$5,$6) AS result",[binding.accountId,domain,mode,binding.identityRevision,binding.scopeRevision,binding.scopeEpoch])).result;
   const common=["status","accountId","subject","domain","identityRevision","scopeRevision","scopeEpoch","revision","digest","releaseAdmission"];
   need(exact(v,[...common,mode==="head"?"complete":"history"])&&v.status===(mode==="head"?"head-verified":"chain-verified")&&v.accountId===binding.accountId&&v.subject===binding.subject&&v.domain===domain&&v.identityRevision===binding.identityRevision&&v.scopeRevision===binding.scopeRevision&&v.scopeEpoch===binding.scopeEpoch&&uint(v.revision)&&v.revision>=1&&v.revision<=64&&typeof v.digest==="string"&&/^[a-f0-9]{64}$/.test(v.digest)&&v.releaseAdmission===false);
   if(mode==="head")need(v.complete===true);else need(Array.isArray(v.history)&&v.history.length===v.revision);
   await q("SELECT set_config('request.jwt.claims','',true)");await q("SELECT set_config('bfit.restricted_trial_approval','',true)");await clean();await q("RESET ROLE");
   const after=await scope();need(after.original===true&&after.role===LOGIN&&after.login===LOGIN);await clean();need(fresh(clock()));await q("COMMIT");committed=true;return fresh(clock())?v:null;
  }catch{return null;}finally{if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}}
 };
}
