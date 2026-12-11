// Private JS transaction layer for the existing edge hosting architecture.
// Driver contract: connectLane(name) returns a NEW dedicated connection with
// query(fixedSql,params)->rows and close(). No pool reuse, caller SQL or DSN.
// No customer route, secrets or provider-side activation in this module.
const HOLD=()=>({status:"review-required",releaseAdmission:false});
const roles=Object.freeze({control:"bfit_customer_control_gateway",receipt:"bfit_customer_receipt_gateway",history:"bfit_customer_history_gateway",writer:"bfit_customer_native_write_gateway"});
const F=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
const GUC=["request.jwt.claims","bfit.training_subject","bfit.training_account","bfit.enrollment_subject"];
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const need=v=>{if(!v)throw Error("private transaction held");};
const claimsOk=c=>exact(c,F)&&uid(c.sub)&&uid(c.session_id)&&c.iss==="https://plymigufepnnlzgybpuh.supabase.co/auth/v1"&&c.aud==="authenticated"&&c.role==="authenticated"&&c.is_anonymous===false&&uint(c.iat)&&uint(c.exp)&&c.exp>c.iat&&c.exp-c.iat<=3600;
const isHold=v=>exact(v,["status","releaseAdmission"])&&v.status==="review-required"&&v.releaseAdmission===false;
function consent(v,status){
 return exact(v,["status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"])&&v.status===status&&["active","paused","deletion-review"].includes(v.lifecycle)&&[v.identityRevision,v.consentRevision,v.epoch].every(uint)&&v.identityRevision>=1&&v.epoch>=1&&typeof v.enabled==="boolean"&&(!v.enabled||v.lifecycle==="active")&&v.uploadAuthorized===false&&v.releaseAdmission===false;
}
function control(c){
 need(exact(c,["claims","name","args"])&&claimsOk(c.claims)&&Array.isArray(c.args));
 const a=c.args;
 if(c.name==="enroll"){
  need(a.length===1&&a[0]===true);
  return {sql:"SELECT bfit_account.customer_enroll($1) AS result",args:a,ok:v=>isHold(v)||exact(v,["status","accountId","revision","consent","uploadAuthorized","releaseAdmission"])&&v.status==="account-ready"&&uid(v.accountId)&&uint(v.revision)&&consent(v.consent,"account-state")&&v.revision===v.consent.identityRevision&&["active","paused"].includes(v.consent.lifecycle)&&v.uploadAuthorized===false&&v.releaseAdmission===false};
 }
 need(c.name==="control"&&a.length===6&&uid(a[0]));
 if(a[1]==="inspect")need(a.slice(2,5).every(v=>v===null)&&a[5]===false);
 else need(["enable-sync","pause","resume","request-deletion"].includes(a[1])&&a.slice(2,5).every(v=>uint(v)&&v<Number.MAX_SAFE_INTEGER)&&a[2]>=1&&a[4]>=1&&a[5]===true);
 return {sql:"SELECT bfit_account.customer_consent_control($1::uuid,$2,$3,$4,$5,$6) AS result",args:a,ok:v=>isHold(v)||(a[1]==="inspect"?consent(v,"account-state"):consent(v,"control-applied")&&v.identityRevision===a[2]+1&&v.consentRevision===a[3]+1&&v.epoch===a[4]+1&&v.enabled===(a[1]==="enable-sync")&&v.lifecycle===({pause:"paused","request-deletion":"deletion-review"}[a[1]]??"active"))};
}
function receipt(c){
 need(exact(c,["claims","name","args"])&&claimsOk(c.claims)&&Array.isArray(c.args));
 const a=c.args;need(uid(a[0])&&uid(a[1]));
 const initial=c.name==="initial-receipt";
 if(initial)need(a.length===3&&digest(a[2]));
 else need(c.name==="increment-receipt"&&a.length===6&&uint(a[2])&&a[2]>=1&&a[2]<Number.MAX_SAFE_INTEGER&&a.slice(3).every(digest)&&a[3]!==a[4]);
 return {sql:initial?"SELECT bfit_account.customer_initial_native_receipt($1::uuid,$2::uuid,$3) AS result":"SELECT bfit_account.customer_native_receipt($1::uuid,$2::uuid,$3,$4,$5,$6) AS result",args:a,ok:v=>isHold(v)||exact(v,["status","revision","digest","releaseAdmission"])&&v.status==="receipt-verified"&&v.revision===(initial?1:a[2]+1)&&v.digest===(initial?a[2]:a[4])&&v.releaseAdmission===false};
}
export function createCustomerEdgeTransactions({enabled=false,connectLane}={}){
 if(enabled!==true)return Object.freeze({control:async()=>HOLD(),receipt:async()=>HOLD()});
 need(typeof connectLane==="function");
 async function run(name,command,prepare){
  let db,begun=false,committed=false;
  try{
   command=structuredClone(command);const spec=prepare(command),role=roles[name];
   db=await connectLane(name);need(typeof db?.query==="function"&&typeof db?.close==="function");
   const query=(q,a=[])=>db.query(q,a);
   const one=async(q,a=[])=>{const rows=await query(q,a);need(Array.isArray(rows)&&rows.length===1);return rows[0];};
   const scope=()=>one("SELECT current_user=session_user AS original, current_user::text AS role");
   const clean=async()=>{for(const k of GUC)need(!(await one("SELECT current_setting($1,true) AS v",[k])).v);};
   await query("BEGIN");begun=true;
   await query("SET LOCAL statement_timeout = '5s'");
   await query("SET LOCAL lock_timeout = '2s'");
   need((await one("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user")).restricted===true);
   const memberships=await query("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");
   need(memberships.length===1&&memberships[0].role===role);
   need((await one("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[role])).inherited===false);
   const before=await scope();need(before.original===true&&before.role!==role);await clean();
   // Role text is selected exclusively from immutable built-in lane constants.
   await query(name==="control"?"SET LOCAL ROLE bfit_customer_control_gateway":"SET LOCAL ROLE bfit_customer_receipt_gateway");
   const during=await scope();need(during.original===false&&during.role===role);
   await query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(command.claims)]);
   const row=await one(spec.sql,spec.args);need(exact(row,["result"])&&spec.ok(row.result));
   await query("SELECT set_config('request.jwt.claims','',true)");await clean();
   await query("RESET ROLE");const after=await scope();need(after.original===true&&after.role===before.role);await clean();
   await query("COMMIT");committed=true;
   return row.result;
  }catch{return HOLD();}
  finally{
   if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}
  }
 }
 return Object.freeze({control:c=>run("control",c,control),receipt:c=>run("receipt",c,receipt)});
}
