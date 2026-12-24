// Disposable integration test only. Reuse the existing billing fixture and
// identity probe in the SAME PostgreSQL database as the native writer.
// No hosted migration, new storage authority, real Stripe objects or keys.
import assert from "node:assert/strict";
import {execFile,execFileSync} from "node:child_process";
import {promisify} from "node:util";
import {fileURLToPath} from "node:url";
import {connectRealFixtureLane} from "./state-psql-driver.mjs";
const execute=promisify(execFile);
const fenceSql="SELECT bfit_billing_fixture.device_membership_fence($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7) AS allowed";
const signature="bfit_billing_fixture.device_membership_fence(uuid,uuid,uuid,bigint,bigint,text,bigint)";
const customer="cus_fixture_same_tx",subscription="sub_fixture_same_tx",price="price_fixture_plus";
const uuid=v=>{assert.match(v,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);return "'"+v+"'::uuid";};
export function installSameTransactionBilling({sql,account,claims}){
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 const a=uuid(account);uuid(claims.sub);uuid(claims.session_id);
 const load=name=>execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f",fileURLToPath(new URL("../"+name,import.meta.url))],{timeout:20000,stdio:["ignore","pipe","pipe"]});
 load("identity-inspection-candidate.sql");
 sql("CREATE ROLE bfit_identity_fixture_owner NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB;\nGRANT USAGE ON SCHEMA auth,bfit_account TO bfit_identity_fixture_owner;\nGRANT SELECT(id,role,is_anonymous,email_confirmed_at,deleted_at,banned_until,email) ON auth.users TO bfit_identity_fixture_owner;\nGRANT SELECT(id,user_id,not_after) ON auth.sessions TO bfit_identity_fixture_owner;\nGRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_identity_fixture_owner;\nGRANT SELECT(singleton,enabled,owner_pilot_enabled,restricted_trial_enabled,restricted_trial_subject,restricted_trial_account,restricted_trial_expires,restricted_trial_approval_digest) ON bfit_account.customer_release_gate TO bfit_identity_fixture_owner;\nGRANT SELECT(subject) ON bfit_account.qa_native_subject TO bfit_identity_fixture_owner;\nCREATE POLICY fixture_owner_qa_read ON bfit_account.qa_native_subject FOR SELECT TO bfit_identity_fixture_owner USING (true);\nCREATE POLICY fixture_owner_identity_read ON bfit_account.identity FOR SELECT TO bfit_identity_fixture_owner USING (true);\nCREATE POLICY fixture_owner_gate_read ON bfit_account.customer_release_gate FOR SELECT TO bfit_identity_fixture_owner USING (true);\nALTER FUNCTION bfit_account.connected_identity_inspection(uuid,uuid) OWNER TO bfit_identity_fixture_owner;");
 // The previous standalone identity fixture created plain auth tables.
 // Real GoTrue may apply RLS to these tables. Give this test-only owner
 // precisely the synthetic user/session rows required by the existing probe,
 // never BYPASSRLS, table-wide access or any real provider privileges.
 const fixtureSubject=uuid(claims.sub),fixtureSession=uuid(claims.session_id);
 const asIdentity=expression=>sql("BEGIN; SET LOCAL ROLE bfit_identity_fixture_owner; SELECT ("+expression+") IS TRUE; ROLLBACK");
 for(const [table,policy,predicate] of [
  ["auth.users","bfit_fixture_identity_user_read","id="+fixtureSubject],
  ["auth.sessions","bfit_fixture_identity_session_read","id="+fixtureSession+" AND user_id="+fixtureSubject]
 ]){
  const visible="EXISTS(SELECT 1 FROM "+table+" WHERE "+predicate+")";
  assert.equal(sql("SELECT "+visible),"t","disposable provider row exists");
  if(asIdentity(visible)!=="t"){
   assert.equal(asIdentity("row_security_active('"+table+"'::regclass)"),"t","missing provider row must be explained by active RLS");
   sql("CREATE POLICY "+policy+" ON "+table+" FOR SELECT TO bfit_identity_fixture_owner USING ("+predicate+")");
   assert.equal(asIdentity(visible),"t","restricted fixture identity owner sees only permitted provider row");
   console.log("PASS explicit synthetic provider row RLS policy: "+table);
  }
 }
 load("stripe-subscription.fixture.sql");load("stripe-connected-store.fixture.sql");
 sql("GRANT USAGE ON SCHEMA bfit_billing_fixture TO bfit_customer_native_write_gateway; GRANT EXECUTE ON FUNCTION "+signature+" TO bfit_customer_native_write_gateway");
 for(const role of ["anon","authenticated","service_role","bfit_customer_receipt_gateway","bfit_customer_history_gateway","bfit_customer_control_gateway","bfit_customer_state_gateway"])assert.equal(sql("SELECT has_function_privilege('"+role+"','"+signature+"','EXECUTE')"),"f");
 assert.equal(sql("SELECT has_function_privilege('bfit_customer_native_write_gateway','"+signature+"','EXECUTE')"),"t");
 for(const privilege of ["SELECT","INSERT","UPDATE","DELETE"])assert.equal(sql("SELECT has_table_privilege('bfit_customer_native_write_gateway','bfit_billing_fixture.connected_membership','"+privilege+"')"),"f");
 // Seed the established fixture binding only. Every membership transition
 // uses the existing restricted CAS routine and the same account lock.
 sql("INSERT INTO bfit_billing_fixture.connected_binding VALUES("+a+",'acct_fixture','"+customer+"','"+subscription+"','"+price+"')");
 let revision=0,contentionProved=false;
 const commit=(base,paid,risk=false)=>"SELECT bfit_billing_fixture.connected_membership_commit("+a+",'"+customer+"','"+subscription+"','"+price+"',"+base+",floor(extract(epoch FROM clock_timestamp()))::bigint,"+(paid?"floor(extract(epoch FROM clock_timestamp()))::bigint+2592000":"0")+",'"+(paid||risk?"active":"cancelled")+"',"+paid+","+risk+",false)";
 const advance=(paid,risk=false)=>{const next=revision+1;assert.equal(sql("BEGIN; SET LOCAL ROLE bfit_subscription_fixture_worker; "+commit(revision,paid,risk)+"; COMMIT"),String(next));revision=next;return revision;};
 advance(true);
 // Check each existing authority independently, then exercise the exact
 // function under the native writer role. Output only fixed assertion labels
 // and booleans, never auth claims, identifiers or database error contents.
 const u=uuid(claims.sub),sid=uuid(claims.session_id);
 const identityCall="bfit_account.connected_identity_inspection("+u+","+sid+")";
 const identityOk="bfit_billing_fixture.connected_identity_ok("+a+","+u+","+sid+",1)";
 const preflight=(role,expression,label)=>{
  let result;
  try{result=sql("BEGIN; SET LOCAL ROLE "+role+"; SELECT ("+expression+") IS TRUE; ROLLBACK");}
  catch{throw Error("same-transaction billing preflight SQL failed: "+label);}
  assert.equal(result,"t","same-transaction billing preflight: "+label);
 };
 preflight("bfit_identity_fixture_owner","EXISTS(SELECT 1 FROM bfit_account.identity WHERE account_id="+a+" AND auth_subject="+u+" AND revision=1 AND lifecycle='active')","account identity row");
 preflight("bfit_identity_fixture_owner","EXISTS(SELECT 1 FROM auth.users WHERE id="+u+" AND role='authenticated' AND is_anonymous IS FALSE AND email_confirmed_at<=clock_timestamp() AND email IS NOT NULL AND email IS DISTINCT FROM 'bfit-qa-test@example.com' AND deleted_at IS NULL AND (banned_until IS NULL OR banned_until<=clock_timestamp()))","provider user eligibility");
 preflight("bfit_identity_fixture_owner","EXISTS(SELECT 1 FROM auth.sessions WHERE id="+sid+" AND user_id="+u+" AND (not_after IS NULL OR not_after>clock_timestamp()))","provider session eligibility");
 preflight("bfit_identity_fixture_owner","EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND enabled IS FALSE AND owner_pilot_enabled IS FALSE AND restricted_trial_enabled IS TRUE AND restricted_trial_subject="+u+" AND restricted_trial_account="+a+" AND restricted_trial_expires>clock_timestamp() AND restricted_trial_approval_digest ~ '^[a-f0-9]{64}"->>'accountId'="+a+"::text AND "+identityCall+"->>'identityRevision'='1' AND "+identityCall+"->>'lifecycle'='active'","restricted identity owner");
 preflight("bfit_subscription_fixture_owner",identityOk,"billing identity adapter");
 preflight("bfit_customer_native_write_gateway","bfit_billing_fixture.device_membership_fence("+a+","+u+","+sid+",1,1,'cloud-backup',floor(extract(epoch FROM clock_timestamp())*1000)::bigint+10000)","native writer positive membership");
 console.log("PASS same-database identity and membership preflight using actual restricted roles");
 let lastFailure=null;
 const fence=async(one,g)=>{
  assert.equal(g.ownerId,account);assert.equal(g.subject,claims.sub);assert.equal(g.sessionBinding,claims.session_id);
  assert.equal((await one("SELECT current_user::text AS role")).role,"bfit_customer_native_write_gateway");
  let row;
  try{row=await one(fenceSql,[g.ownerId,g.subject,g.sessionBinding,g.identityRevision,g.entitlementRevision,g.feature,g.validUntilMs]);}
  catch(e){lastFailure="membership SQL failed";throw e;}
  if(row?.allowed!==true){lastFailure="membership denied";return false;}
  lastFailure=null;return true;
 };
 const proveContention=async()=>{
  if(contentionProved)return;
  // The caller's successful fence must still hold the account lock. A
  // separate restricted billing transaction attempts an actual refund CAS.
  try{await assert.rejects(execute("psql",["-X","-U","postgres","-Atq","-v","ON_ERROR_STOP=1","-c","BEGIN; SET LOCAL ROLE bfit_subscription_fixture_worker; SET LOCAL lock_timeout='200ms'; "+commit(revision,false,true)+"; COMMIT"],{timeout:5000}),e=>/lock timeout/i.test(String(e.stderr??e.message)));}catch(e){lastFailure="refund lock contention assertion failed";throw e;}
  contentionProved=true;
  console.log("PASS real billing refund CAS blocked by the actual scoped writer transaction lock");
 };
 async function checkRefund(){
  assert(contentionProved);
  const previous=revision;
  const inspect=async(r)=>{const db=connectRealFixtureLane("writer");try{
   await db.query("BEGIN",[]);await db.query("SET LOCAL ROLE bfit_customer_native_write_gateway",[]);
   return await fence(async(s,args=[])=>{const rows=await db.query(s,args);assert.equal(rows.length,1);return rows[0];},{ownerId:account,subject:claims.sub,sessionBinding:claims.session_id,identityRevision:1,entitlementRevision:r,feature:"cross-device-sync",validUntilMs:Date.now()+10000});
  }finally{try{await db.query("ROLLBACK",[]);}finally{await db.close();}}};
  assert.equal(await inspect(previous),true);advance(false,true);
  assert.equal(await inspect(previous),false);assert.equal(await inspect(revision),false);
  console.log("PASS actual refund invalidates stale and current device fences in the restricted native writer");
 }
 return {get revision(){return revision;},get lastFailure(){return lastFailure;},advance,fence,proveContention,checkRefund,close(){sql("DROP SCHEMA bfit_billing_fixture CASCADE; DROP FUNCTION bfit_account.connected_identity_inspection(uuid,uuid); DROP POLICY fixture_owner_identity_read ON bfit_account.identity; DROP POLICY fixture_owner_gate_read ON bfit_account.customer_release_gate; DROP POLICY fixture_owner_qa_read ON bfit_account.qa_native_subject; DROP POLICY IF EXISTS bfit_fixture_identity_user_read ON auth.users; DROP POLICY IF EXISTS bfit_fixture_identity_session_read ON auth.sessions; DROP OWNED BY bfit_identity_fixture_owner; DROP ROLE bfit_identity_fixture_owner");}};
}
)","closed restricted trial binding");
 preflight("bfit_identity_fixture_owner","NOT EXISTS(SELECT 1 FROM bfit_account.qa_native_subject WHERE subject="+u+")","QA exclusion");
 preflight("bfit_identity_fixture_owner",identityCall+"->>'accountId'="+a+"::text AND "+identityCall+"->>'identityRevision'='1' AND "+identityCall+"->>'lifecycle'='active'","restricted identity owner");
 preflight("bfit_subscription_fixture_owner",identityOk,"billing identity adapter");
 preflight("bfit_customer_native_write_gateway","bfit_billing_fixture.device_membership_fence("+a+","+u+","+sid+",1,1,'cloud-backup',floor(extract(epoch FROM clock_timestamp())*1000)::bigint+10000)","native writer positive membership");
 console.log("PASS same-database identity and membership preflight using actual restricted roles");
 let lastFailure=null;
 const fence=async(one,g)=>{
  assert.equal(g.ownerId,account);assert.equal(g.subject,claims.sub);assert.equal(g.sessionBinding,claims.session_id);
  assert.equal((await one("SELECT current_user::text AS role")).role,"bfit_customer_native_write_gateway");
  let row;
  try{row=await one(fenceSql,[g.ownerId,g.subject,g.sessionBinding,g.identityRevision,g.entitlementRevision,g.feature,g.validUntilMs]);}
  catch(e){lastFailure="membership SQL failed";throw e;}
  if(row?.allowed!==true){lastFailure="membership denied";return false;}
  lastFailure=null;return true;
 };
 const proveContention=async()=>{
  if(contentionProved)return;
  // The caller's successful fence must still hold the account lock. A
  // separate restricted billing transaction attempts an actual refund CAS.
  try{await assert.rejects(execute("psql",["-X","-U","postgres","-Atq","-v","ON_ERROR_STOP=1","-c","BEGIN; SET LOCAL ROLE bfit_subscription_fixture_worker; SET LOCAL lock_timeout='200ms'; "+commit(revision,false,true)+"; COMMIT"],{timeout:5000}),e=>/lock timeout/i.test(String(e.stderr??e.message)));}catch(e){lastFailure="refund lock contention assertion failed";throw e;}
  contentionProved=true;
  console.log("PASS real billing refund CAS blocked by the actual scoped writer transaction lock");
 };
 async function checkRefund(){
  assert(contentionProved);
  const previous=revision;
  const inspect=async(r)=>{const db=connectRealFixtureLane("writer");try{
   await db.query("BEGIN",[]);await db.query("SET LOCAL ROLE bfit_customer_native_write_gateway",[]);
   return await fence(async(s,args=[])=>{const rows=await db.query(s,args);assert.equal(rows.length,1);return rows[0];},{ownerId:account,subject:claims.sub,sessionBinding:claims.session_id,identityRevision:1,entitlementRevision:r,feature:"cross-device-sync",validUntilMs:Date.now()+10000});
  }finally{try{await db.query("ROLLBACK",[]);}finally{await db.close();}}};
  assert.equal(await inspect(previous),true);advance(false,true);
  assert.equal(await inspect(previous),false);assert.equal(await inspect(revision),false);
  console.log("PASS actual refund invalidates stale and current device fences in the restricted native writer");
 }
 return {get revision(){return revision;},get lastFailure(){return lastFailure;},advance,fence,proveContention,checkRefund,close(){sql("DROP SCHEMA bfit_billing_fixture CASCADE; DROP FUNCTION bfit_account.connected_identity_inspection(uuid,uuid); DROP POLICY fixture_owner_identity_read ON bfit_account.identity; DROP POLICY fixture_owner_gate_read ON bfit_account.customer_release_gate; DROP POLICY fixture_owner_qa_read ON bfit_account.qa_native_subject; DROP POLICY IF EXISTS bfit_fixture_identity_user_read ON auth.users; DROP POLICY IF EXISTS bfit_fixture_identity_session_read ON auth.sessions; DROP OWNED BY bfit_identity_fixture_owner; DROP ROLE bfit_identity_fixture_owner");}};
}
