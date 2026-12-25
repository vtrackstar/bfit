// Real Auth enrollment integration. Test-only psql transport; never a host adapter.
import {execFileSync,execFile} from "node:child_process";
import {createControlLaneIdentityInspection} from "./control-lane-identity.mjs";
import {connectNativeRealFixtureLane as connectRealFixtureLane} from "./fixtures/native-pg-transport.mjs";
import {qualifyNativeTransport} from "./hosted-postgres-transport.test.mjs";
import {promisify} from "node:util";
const exec=promisify(execFile);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const must=(v,label)=>{if(!v)throw Error(label);};
const fields=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
const hold=r=>r?.status==="review-required"&&r.releaseAdmission===false;
const dbargs=["-X","-U","postgres","-Atq","-v","ON_ERROR_STOP=1"];
function sql(q){return execFileSync("psql",[...dbargs,"-c",q],{encoding:"utf8",timeout:10000,stdio:["ignore","pipe","pipe"]}).trim();}
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
const uuid=v=>{must(uid(v),"invalid fixture uuid");return lit(v)+"::uuid";};
const projection=p=>Object.fromEntries(fields.map(k=>[k,p[k]]));
function command(c,operation,digest=""){
 must(c&&fields.every(k=>Object.hasOwn(c,k))&&uid(c.sub)&&uid(c.session_id),"fixture claims invalid");
 const raw=JSON.stringify(projection(c));
 // Input is verified provider projection in positive paths. Negative tests
 // deliberately forge fixture claims to exercise locked DB session checks.
 return "SET SESSION AUTHORIZATION bfit_customer_control_login; BEGIN; SET LOCAL ROLE bfit_customer_control_gateway; "+
 "DO $$ BEGIN PERFORM set_config('request.jwt.claims',"+lit(raw)+",true); PERFORM set_config('bfit.restricted_trial_approval',"+lit(digest)+",true); END $$; "+
 "SELECT "+operation+"; COMMIT; RESET SESSION AUTHORIZATION;";
}
const run=(c,operation,digest)=>JSON.parse(sql(command(c,operation,digest)));
const enroll="bfit_account.customer_enroll(true)";
const own="bfit_account.customer_own_account()";
const inspect=a=>"bfit_account.customer_consent_control("+uuid(a)+",'inspect',NULL,NULL,NULL,false)";
const count=(sub)=>Number(sql("SELECT count(*) FROM bfit_account.identity WHERE auth_subject="+uuid(sub)));
const defaults=r=>r?.status==="account-ready"&&uid(r.accountId)&&r.revision===1&&r.consent?.status==="account-state"&&r.consent.lifecycle==="active"&&r.consent.identityRevision===1&&r.consent.consentRevision===0&&r.consent.epoch===1&&r.consent.enabled===false&&r.consent.uploadAuthorized===false&&r.uploadAuthorized===false&&r.releaseAdmission===false;
export async function qualifyEnrollment({first,second,anonymous,revoked,recover,qualifyConnected}){
 must(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE==="1","fixture only");
 execFileSync("psql",[...dbargs,"-f","/tmp/bfit-connected-personal/real-enrollment.fixture.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 await qualifyNativeTransport();
 let checks=0;
 const pass=x=>{checks++;console.log("PASS "+x);};
 must(hold(run(first,enroll))&&count(first.sub)===0,"closed gate allowed enrollment");pass("closed gate blocks real confirmed user enrollment");
 // EXCLUSIVELY disposable fixture release gate. Hosted gates are untouched.
 sql("UPDATE bfit_account.customer_release_gate SET enabled=true");
 must(hold(run(first,"bfit_account.customer_enroll(false)"))&&count(first.sub)===0,"implicit enrollment allowed");pass("explicit enrollment required");
 must(hold(run(anonymous,enroll))&&count(anonymous.sub)===0,"anonymous enrollment allowed");pass("real anonymous enrollment denied");
 must(hold(run(revoked,enroll))&&count(revoked.sub)===0,"revoked session enrollment allowed");pass("real revoked session enrollment denied");
 must(hold(run({...first,session_id:second.session_id},enroll))&&count(first.sub)===0,"cross-subject session enrollment allowed");pass("cross-subject session binding denied");
 sql("INSERT INTO bfit_account.qa_native_subject VALUES("+uuid(first.sub)+")");
 must(hold(run(first,enroll))&&count(first.sub)===0,"QA enrolled");sql("DELETE FROM bfit_account.qa_native_subject");pass("QA registry exclusion preserved");
 const results=await Promise.all([1,2].map(()=>exec("psql",[...dbargs,"-c",command(first,enroll)],{timeout:15000,maxBuffer:65536}).then(x=>JSON.parse(x.stdout.trim()))));
 must(results.every(defaults)&&results[0].accountId===results[1].accountId&&count(first.sub)===1,"parallel enrollment not idempotent");const account=results[0].accountId;must(account!==first.sub,"account equals auth subject");pass("real parallel enrollment creates one account and disabled consent");
 const publicInspect=createControlLaneIdentityInspection({enabled:true,issuer:second.iss,admissionMode:"public",connectLane:connectRealFixtureLane});
 const b=await publicInspect({subject:second.sub,sessionId:second.session_id},projection(second),{enroll:true});
 must(b?.publicAdmission===true&&b.restrictedTrial===false&&b.identityRevision===1&&b.accountId!==account&&count(second.sub)===1,"second account not independent");
 must(defaults(run(second,enroll))&&run(second,own).accountId===b.accountId,"enrollment state mismatch");
 must((await publicInspect({subject:second.sub,sessionId:second.session_id},projection(second)))?.accountId===b.accountId,"public account readback");
 pass("second real identity enrolls through shared hosted control adapter with disabled consent");
 must(run(first,own).accountId===account&&run(second,own).accountId===b.accountId,"own lookup mismatch");must(hold(run(first,inspect(b.accountId))),"cross-account state exposed");pass("role-scoped own-account lookup and cross-account denial");
 must(defaults(run(first,enroll))&&count(first.sub)===1,"repeat enrollment changed state");pass("repeat enrollment preserves existing identity and consent");
 // Recovery uses the actual provider email/PKCE/update-user flow, then a new
 // verified bearer. Never call enrollment to recover an existing account.
 const original=first;
 first=await recover();
 must(first.sub===original.sub&&first.session_id!==original.session_id,"recovery did not preserve subject with new session");
 pass("real PKCE recovery code one-use, password update and old-password rejection");
 must(run(first,own).accountId===account&&count(first.sub)===1,"recovery created or changed BFIT account");
 const recoveredState=run(first,inspect(account));
 must(recoveredState.status==="account-state"&&recoveredState.enabled===false&&recoveredState.identityRevision===1&&recoveredState.consentRevision===0&&recoveredState.epoch===1,"recovery changed consent");
 pass("recovered identity resolves original BFIT account and unchanged consent");
 must(hold(run(first,inspect(b.accountId)))&&hold(run(second,inspect(account))),"recovery crossed account boundary");
 pass("recovered and separate accounts remain isolated");
 sql("UPDATE bfit_account.customer_release_gate SET enabled=false,restricted_trial_enabled=true,restricted_trial_subject="+uuid(first.sub)+",restricted_trial_account="+uuid(account)+",restricted_trial_expires=clock_timestamp()+interval '1 hour',restricted_trial_approval_digest=repeat('a',64)");
 must(await publicInspect({subject:first.sub,sessionId:first.session_id},projection(first),{enroll:true})===null,"closed public gate admitted hosted enrollment");must(hold(run(first,enroll,"a".repeat(64))),"trial admitted enrollment");must(run(first,own,"a".repeat(64)).accountId===account,"trial own lookup failed");must(hold(run(second,own,"a".repeat(64))),"wrong trial subject allowed");pass("restricted trial permits existing identity only, not enrollment");
 await qualifyConnected({account,subject:first.sub,otherSubject:second.sub});
 sql("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=false,restricted_trial_subject=NULL,restricted_trial_account=NULL,restricted_trial_expires=NULL,restricted_trial_approval_digest=NULL");
 must(hold(run(first,own))&&hold(run(second,enroll)),"gate close failed");pass("closing disposable gate denies further admission");
 const totals=sql("SELECT count(*)||':'||(SELECT count(*) FROM bfit_training_candidate.consent WHERE enabled IS FALSE AND revision=0 AND epoch=1) FROM bfit_account.identity");
 must(totals==="2:2","unexpected identity or consent rows");
 console.log("PASS "+checks+" actual BFIT enrollment scenarios; real Auth users, existing SQL bodies, non-bypass owners, forced RLS, disposable DB only");
 return checks;
}
