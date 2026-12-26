// Private disposable host adapter. Not a real entitlement issuer, public
// endpoint or hosted driver. The entire decide/read/append shares one
// account lock and database transaction. No retry on uncertain commit.
import {projectVerifiedNativeComparison} from "./native-history-projector.mjs";
import {validateHistoricalLedger} from "../workout-import/history-ledger-candidate.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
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

const flags=()=>({releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
export function createDisposableImportedHistoryAuthority({enabled=false,fixtureMode=false,issuer,trialApprovalDigest,connectLane,claims,identityRevision,scopeEpoch,catalog,timeZone,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true||fixtureMode!==true)return Object.freeze({read:async()=>null,transact:async()=>hold()});
 if(typeof window!=="undefined"||typeof issuer!=="string"||!hex(trialApprovalDigest)||typeof connectLane!=="function"||!uint(identityRevision)||identityRevision<1||!uint(scopeEpoch)||scopeEpoch<1||scopeEpoch%2!==1||scopeEpoch>=Number.MAX_SAFE_INTEGER)throw Error("private fixture configuration");
 claims=Object.freeze(structuredClone(claims));catalog=structuredClone(catalog);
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
 const validBinding=b=>exact(b,["ownerId","sessionBinding","epoch"])&&uid(b.ownerId)&&b.sessionBinding===claims.session_id&&b.epoch===scopeEpoch;
 async function state(one,b){
  need(validBinding(b));
  const s=(await one("SELECT bfit_account.customer_imported_history_state($1::uuid,$2,$3) AS result",[b.ownerId,identityRevision,scopeEpoch])).result;
  need(exact(s,["status","accountId","subject","identityRevision","scopeEpoch","nativeRevision","nativeDigest","nativeRaw","historyRevision","batchRows","fixtureGrant","releaseAdmission"])&&s.status==="history-state-verified"&&s.accountId===b.ownerId&&s.subject===claims.sub&&s.identityRevision===identityRevision&&s.scopeEpoch===scopeEpoch&&uint(s.historyRevision)&&Array.isArray(s.batchRows)&&s.batchRows.length===s.historyRevision&&s.releaseAdmission===false);
  const history=validateHistoricalLedger({schema:1,revision:s.historyRevision,batches:s.batchRows.map(v=>JSON.parse(v))});
  const projected=await projectVerifiedNativeComparison({enabled:true,scope:{accountId:s.accountId,subject:s.subject},snapshot:{accountId:s.accountId,subject:s.subject,domain:"training",revision:s.nativeRevision,digest:s.nativeDigest,raw:s.nativeRaw},catalog,timeZone});
  const g=s.fixtureGrant,now=clock()*1000;
  const grant=g&&uint(g.revision)&&g.revision>0&&uint(g.validUntil)&&g.validUntil*1000>now?{status:"authorized",feature:"historical-import",ownerId:b.ownerId,sessionBinding:b.sessionBinding,entitlementRevision:g.revision,checkedAtMs:now,validUntilMs:g.validUntil*1000,synthetic:true,releaseAdmission:false}:null;
  return {s,row:{...b,lifecycle:"active",quarantined:false,revision:s.historyRevision,trainingConsent:true,history,native:projected.native,nativeComparisonComplete:projected.nativeComparisonComplete,nativeComparableCount:projected.nativeComparableCount,grant}};
 }
 return Object.freeze({
  async read(b){
   const v=await run("writer",claims,async one=>(await state(one,structuredClone(b))).row);
   return v?.status==="review-required"||v?.status==="commit-review-required"?null:v;
  },
  async transact(b,expectedRevision,decide){
   if(typeof decide!=="function"||!uint(expectedRevision))return hold();b=structuredClone(b);
   return run("writer",claims,async one=>{
    const {s,row}=await state(one,b);need(row.revision===expectedRevision&&row.grant&&row.nativeComparisonComplete===true);
    const patch=decide(structuredClone(row));need(exact(patch,["family","value"])&&patch.family==="imported-history-v1");
    const next=validateHistoricalLedger(patch.value);need(next.revision===expectedRevision+1&&same(next.batches.slice(0,-1),row.history.batches));
    const raw=JSON.stringify(next.batches.at(-1)),digest=await sha256(raw);
    const v=(await one("SELECT bfit_account.customer_imported_history_append($1::uuid,$2,$3,$4,$5,$6,$7,$8) AS result",[b.ownerId,identityRevision,scopeEpoch,expectedRevision,s.nativeRevision,s.nativeDigest,row.grant.entitlementRevision,raw])).result;
    need(v?.status==="history-batch-committed"&&v.revision===next.revision&&v.digest===digest&&v.releaseAdmission===false);
    const after=await state(one,b);need(same(after.row.history,next)&&same(after.row.native,row.native)&&after.row.grant?.entitlementRevision===row.grant.entitlementRevision);
    return {committed:true,revision:v.revision};
   });
  }
 });
}
