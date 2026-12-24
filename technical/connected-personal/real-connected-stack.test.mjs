// Disposable real Auth + actual restricted state and control connections.
// No synthetic BFIT account, no browser-facing route, no live driver or secrets.
import assert from "node:assert/strict";
import {createConnectedRequestSession} from "./connected-personal-runtime.mjs";
import {qualifyPartitionedLoginLimits} from "./fixtures/partitioned-login-limits.mjs";
import {reviewPartialDeletionInventory} from "./partial-deletion-inventory.mjs";
import {qualifyScopedSemanticWriter} from "./real-scoped-semantic-writer.test.mjs";
import {qualifyScopedInitialWriter} from "./real-scoped-initial-writer.test.mjs";
import {qualifyMixedInitialWriter} from "./real-mixed-initial-writer.test.mjs";
import {qualifyInitialHistoryInventory} from "./real-initial-history-inventory.test.mjs";
import {qualifyConsentTransaction} from "./real-consent-transaction.test.mjs";
import {execFileSync,execFile} from "node:child_process";
import {createProviderErasureVerifier} from "./provider-admin-erasure.mjs";
import {createHash} from "node:crypto";
import {createConnectedHostedState} from "./connected-hosted-state.mjs";
import {createConnectedSessionLifecycle} from "./session-lifecycle.mjs";
import {createControlLaneIdentityInspection} from "./control-lane-identity.mjs";
import {createProviderCurrentUser} from "./provider-current-user.mjs";
import {createVaultIdentityInspection} from "./vault-identity-inspection.mjs";
import {createBrowserBoundIdentityInspection} from "./browser-bound-identity.mjs";
import {createBrowserBoundRenewal} from "./browser-bound-renewal.mjs";
import {createConnectedAuthRoutes} from "./connected-auth-routes.mjs";
import {connectRealFixtureLane} from "./fixtures/state-psql-driver.mjs";
const origin="https://fixture.example.invalid",base=origin+"/bfit/api/customer-auth/",digest="a".repeat(64);
const sha=v=>createHash("sha256").update(v).digest("hex");
const cookie=r=>r.split(";")[0];
const token=c=>c.split("=")[1];
const hold=r=>assert.equal(r.status,"identity-review-required");
function sql(q){return execFileSync("psql",["-X","-U","postgres","-Atq","-v","ON_ERROR_STOP=1","-c",q],{encoding:"utf8",timeout:10000,stdio:["ignore","pipe","pipe"]}).trim();}
const req=(path,{cookie,body}={})=>new Request(base+path,{method:"POST",headers:{origin,"sec-fetch-site":"same-origin",...(cookie?{cookie}:{}),...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
export async function qualifyRealConnected({account,subject,otherSubject,issuer,publishableKey,fetcher,beginEmail,revokeProvider,revokeAllProvider,createIndependentSession}){
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 for(const file of ["connected-hosted-state.fixture.sql","browser-fence.candidate.sql","control-confirmation-fence.candidate.sql","initial-history-inventory.fixture.sql"])execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/"+file],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
 const config={enabled:true,browserFenceEnabled:true,atomicBrowserPublication:true,origin,key,flowKey,connectLane:connectRealFixtureLane};
 const state=createConnectedHostedState(config),other=createConnectedHostedState(config),{vault,flows,browserFence,confirmations}=state;
 const inspectSession=createControlLaneIdentityInspection({enabled:true,issuer,trialApprovalDigest:digest,connectLane:connectRealFixtureLane});
 const verifyProvider=createProviderCurrentUser({enabled:true,issuer,publishableKey,fetcher});
 const lifecycle=createConnectedSessionLifecycle({enabled:true,issuer,publishableKey,vault,flows,inspectSession,fetcher});
 const inspectIdentity=createVaultIdentityInspection({enabled:true,vault:other.vault,issuer,verifyProvider,inspectSession});
 const inspect=createBrowserBoundIdentityInspection({enabled:true,browserFence:other.browserFence,inspectIdentity});
 let callbackUrl,code,checks=0;
 const pass=x=>{checks++;console.log("PASS "+x);};
 const routeConfig={enabled:true,origin,browserFence,vault,flows,confirmations,verifyRetired:vault.verifyRetired,verifyFlowAbsent:flows.verifyAbsent,admit:async()=>true,allowStart:async()=>true,signIn:lifecycle.signIn,beginProvider:async p=>{callbackUrl=p.redirectTo;code=await beginEmail(p.challenge);return typeof code==="string";},revokeProvider};
 const route=createConnectedAuthRoutes(routeConfig),route2=createConnectedAuthRoutes({...routeConfig,browserFence:other.browserFence,vault:other.vault,flows:other.flows,confirmations:other.confirmations,verifyRetired:other.vault.verifyRetired,verifyFlowAbsent:other.flows.verifyAbsent});
 const bootstrap=await route(req("browser"));assert.equal(bootstrap.status,204);
 const browser=cookie(bootstrap.headers.get("set-cookie"));
 const start=await route(req("start",{cookie:browser,body:{email:"fixture@example.invalid",kind:"established-sign-in",explicit:true}}));assert.equal(start.status,202);
 const flow=cookie(start.headers.get("set-cookie")),u=new URL(callbackUrl);u.searchParams.set("code",code);
 const callback=new Request(u,{headers:{cookie:browser+"; "+flow}});
 const signed=await route2(callback);assert.equal(signed.status,303);
 const session=cookie(signed.headers.getSetCookie().find(c=>c.startsWith("__Host-bfit-customer=")));
 const ref=sha(token(session)),input={browserToken:token(browser),sessionToken:token(session)};
 const saved=await other.vault.get(ref);assert(saved&&saved.binding.account===account&&saved.binding.subject===subject&&saved.binding.subject!==otherSubject);
 pass("real PKCE route atomically publishes actual BFIT account through restricted control and state logins");
 const expected={status:"identity-inspected",accountId:account,identityRevision:1,lifecycle:"active",uploadAuthorized:false,releaseAdmission:false};
 assert.deepEqual(await inspect(input),expected);
 pass("real Auth verified browser-bound identity through actual control-lane transaction");
 assert.equal((await route(callback)).status,409);
 hold(await inspect({...input,browserToken:"b".repeat(64)}));
 pass("real callback replay and wrong browser rejected");
 const proof=await verifyProvider(saved.authorization.slice(7));assert(proof);
 const claims=Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,proof.claims[k]])));
 const own=await inspectSession({subject,sessionId:claims.session_id},claims);assert.equal(own?.accountId,account);
 await qualifyInitialHistoryInventory({issuer,trialApprovalDigest:digest,claims,account,otherSubject,sql});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/mixed-initial-writer.fixture.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 await qualifyMixedInitialWriter({issuer,trialApprovalDigest:digest,claims,account,input,ref,browserFence,confirmations,sql});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/scoped-initial-writer.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 await qualifyScopedInitialWriter({claims,account,otherSubject,input,ref,browserFence,confirmations,sql,trialApprovalDigest:digest});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/scoped-update.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/scoped-history-reader.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/scoped-revocation.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/scoped-lifecycle-fence.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/scoped-deletion-inventory.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/confirmed-deletion-review.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 // Seed an unrelated historical row before the disposable legacy freeze.
 sql("INSERT INTO public.bfit_account_sync_training_snapshot(user_id) VALUES('"+otherSubject+"'::uuid)");
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/legacy-snapshot-freeze.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/provider-deletion-inventory.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/deletion-session-retirement.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/credential-lifecycle-fence.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/deletion-review-checkpoint.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/post-logout-inventory.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/scoped-recovery-head.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 const resolveSession=createConnectedRequestSession({enabled:true,inspectBrowser:inspect,browserFence:other.browserFence,vault:other.vault,verifyProvider});
 const connectedRequest={origin,cookie:browser+"; "+session,resolveSession,auth:route2};
 const actualSession=await resolveSession(new Request(origin+"/bfit/api/connected-account",{headers:{cookie:connectedRequest.cookie}}));
 assert.equal(actualSession.status,"connected-session");assert.equal(actualSession.identity.accountId,account);assert.deepEqual(actualSession.claims,claims);
 await qualifyScopedSemanticWriter({issuer,claims,account,input,ref,browserFence,confirmations,sql,trialApprovalDigest:digest,connectedRequest});
 assert.equal(await inspectSession({subject:otherSubject,sessionId:claims.session_id},Object.freeze({...claims,sub:otherSubject})),null);
 pass("actual control lane rejects mismatched Auth subject");
 const wrongDigest=createControlLaneIdentityInspection({enabled:true,issuer,trialApprovalDigest:"b".repeat(64),connectLane:connectRealFixtureLane});
 assert.equal(await wrongDigest({subject,sessionId:claims.session_id},claims),null);
 pass("actual control lane rejects wrong restricted trial digest");
 // Local fixture JWTs expire after 60s; renewal threshold already reached.
 await new Promise(r=>setTimeout(r,2200));
 const renew=createBrowserBoundRenewal({enabled:true,browserFence:other.browserFence,lifecycle,admit:async()=>true});
 assert.equal((await renew({...input,foreground:true,online:true})).status,"renewed");
 const current=await other.vault.get(ref);assert(current&&current.binding.generation===1&&current.binding.session===saved.binding.session);
 assert.deepEqual(await inspect(input),expected);
 pass("real refresh rotation through atomic browser-bound PostgreSQL vault and control lane");
 const confirmation={sessionRef:ref,subject,session:current.binding.session,account,operation:"enable-sync",requestDigest:sha("fixture review")};
 const grant=await confirmations.issue(confirmation,{explicit:true,browserToken:input.browserToken});assert(grant);
 assert.equal(await other.confirmations.consume(grant,confirmation,{browserToken:"b".repeat(64)}),false);
 assert(await other.confirmations.consume(grant,confirmation,{browserToken:input.browserToken}));
 pass("actual shared database confirmation requires matching browser and account");
 // Gate denial is real SQL; local state still exists but cannot admit identity.
 sql("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=false");
 hold(await inspect(input));
 sql("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=true");
 assert.deepEqual(await inspect(input),expected);
 pass("actual hosted-style gate closure blocks identity without modifying credentials");
 const logout=await route2(req("logout",{cookie:browser+"; "+session}));assert.equal(logout.status,204);
 assert(await vault.verifyRetired(ref));hold(await inspect(input));
 assert.equal(sql("SELECT EXISTS(SELECT 1 FROM auth.sessions WHERE id='"+current.binding.session+"'::uuid)"),"f");
 pass("real route logout atomically retires shared credential and revokes Auth session");
 console.log("PASS "+checks+" integrated real Auth, BFIT account, browser, state and control-lane scenarios; disposable PostgreSQL and psql fixture only");
 // Reauthenticate after the previous verified logout, using the same real account.
 const again=await route(req("start",{cookie:browser,body:{email:"fixture@example.invalid",kind:"established-sign-in",explicit:true}}));assert.equal(again.status,202);
 const flow2=cookie(again.headers.get("set-cookie")),u2=new URL(callbackUrl);u2.searchParams.set("code",code);
 const signed2=await route2(new Request(u2,{headers:{cookie:browser+"; "+flow2}}));assert.equal(signed2.status,303);
 const session2=cookie(signed2.headers.getSetCookie().find(c=>c.startsWith("__Host-bfit-customer="))),ref2=sha(token(session2)),input2={browserToken:token(browser),sessionToken:token(session2)};
 const saved2=await vault.get(ref2);assert(saved2);
 await qualifyConsentTransaction({issuer,trialApprovalDigest:digest,browserFence,confirmations,verifyProvider,vault,input:input2,ref:ref2,account,sql,inspect});
 assert(await revokeProvider(saved2.authorization));
 // Independent real sign-in after lifecycle tests. This time commit actual
 // deletion review and connected session retirement before provider logout.
 const third=await route(req("start",{cookie:browser,body:{email:"fixture@example.invalid",kind:"established-sign-in",explicit:true}}));assert.equal(third.status,202);
 const flow3=cookie(third.headers.get("set-cookie")),u3=new URL(callbackUrl);u3.searchParams.set("code",code);
 const signed3=await route2(new Request(u3,{headers:{cookie:browser+"; "+flow3}}));assert.equal(signed3.status,303);
 const session3=cookie(signed3.headers.getSetCookie().find(c=>c.startsWith("__Host-bfit-customer="))),ref3=sha(token(session3)),input3={browserToken:token(browser),sessionToken:token(session3)};
 const saved3=await vault.get(ref3);assert(saved3);const proof3=await verifyProvider(saved3.authorization.slice(7));assert(proof3);
 const claims3=Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,proof3.claims[k]]));
 const snap3=await browserFence.snapshot(input3.browserToken,ref3);assert(snap3);
 const run3=async(statement,args,rollback=false)=>{const db=connectRealFixtureLane("control");try{await db.query("BEGIN",[]);await db.query("SET LOCAL ROLE bfit_customer_control_gateway",[]);await db.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims3)]);await db.query("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[digest]);const result=(await db.query(statement,args))[0].result;await db.query(rollback?"ROLLBACK":"COMMIT",[]);return result;}catch{return {status:"review-required"};}finally{try{await db.query("ROLLBACK",[]);}catch{}await db.close();}};
 const retire=(id=account,rev=6,rollback=false)=>run3("SELECT bfit_account.customer_retire_deletion_review_sessions($1::uuid,$2) AS result",[id,rev],rollback);
 assert.equal((await retire()).status,"review-required");assert(await vault.get(ref3));console.log("PASS active account cannot enter deletion session retirement");
 const tryCredentialWrite=async(statement,args=[])=>{const db=connectRealFixtureLane("state");try{await db.query("BEGIN",[]);await db.query("SET LOCAL ROLE bfit_customer_state_gateway",[]);await db.query(statement,args);await db.query("ROLLBACK",[]);return true;}catch{return false;}finally{try{await db.query("ROLLBACK",[]);}catch{}await db.close();}};
 const pendingWrite=()=>tryCredentialWrite("UPDATE bfit_customer_state.credential SET state='pending' WHERE ref=$1",[ref3]);
 assert.equal(await pendingWrite(),true);
 const lock=connectRealFixtureLane("control");try{await lock.query("BEGIN",[]);await lock.query("SELECT pg_advisory_xact_lock(hashtextextended($1,58241029))",[account]);assert.equal(await pendingWrite(),false);}finally{await lock.query("ROLLBACK",[]);await lock.close();}
 assert(await vault.get(ref3));console.log("PASS credential publication or renewal holds on concurrent account lifecycle lock");
 const independent=await createIndependentSession();assert.equal(independent.claims.sub,subject);assert.notEqual(independent.claims.session_id,claims3.session_id);
 const dt3=await confirmations.issue({sessionRef:ref3,subject,session:claims3.session_id,account,operation:"request-deletion",requestDigest:sha(JSON.stringify(["bfit-control-review-v1",account,"request-deletion",5,4,5,true]))},{explicit:true,browserToken:input3.browserToken});assert(dt3);
 const unrelated=await confirmations.issue({sessionRef:ref3,subject,session:claims3.session_id,account,operation:"pause",requestDigest:sha("fixture pending control")},{explicit:true,browserToken:input3.browserToken});assert(unrelated);
 const deletion=await run3("SELECT bfit_account.customer_confirmed_deletion_review($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,true) AS result",[sha(input3.browserToken),ref3,snap3.epoch,snap3.binding.generation,account,5,4,5,sha(dt3)]);assert.equal(deletion.status,"deletion-review-requested");
 assert.equal((await retire(account,5)).status,"review-required");assert.equal((await retire("22222222-2222-4222-8222-222222222222")).status,"review-required");assert(await vault.get(ref3));console.log("PASS deletion retirement requires exact account and review revision");
 assert.match(deletion.jobId,/^[a-f0-9-]{36}$/);
 const checkpoint=(job=deletion.jobId,approval=digest)=>JSON.parse(sql("SET SESSION AUTHORIZATION bfit_deletion_review_worker; SELECT bfit_account.inspect_deletion_review_job('"+job+"'::uuid,'"+approval+"')"));
 const postInventory=(job=deletion.jobId,approval=digest)=>JSON.parse(sql("SET SESSION AUTHORIZATION bfit_deletion_review_worker; SELECT bfit_account.inspect_deletion_review_inventory('"+job+"'::uuid,'"+approval+"')"));
 assert.equal(postInventory().status,"review-required");
 console.log("PASS post-logout inventory holds while sessions remain");
 const before=checkpoint();assert.equal(before.status,"deletion-review-checkpoint");assert.equal(before.sessionClearAtObservation,false);assert(before.counts.authSessions>=2);assert(before.counts.activeCredentials>=1);
 assert.equal(before.deletionAuthorized,false);
 assert.equal(sql("SELECT count(*) FROM bfit_account.deletion_review_job WHERE account_id='"+account+"'::uuid AND identity_revision=6"),"1");
 console.log("PASS confirmed request creates durable job and worker holds while sessions remain");
 const syntheticInsert=()=>tryCredentialWrite("INSERT INTO bfit_customer_state.credential(ref,account,subject,session,generation,issued_at,expires_at,local_until,state,nonce,ciphertext) SELECT repeat('c',64),account,subject,gen_random_uuid(),0,issued_at,expires_at,local_until,'ready',decode(repeat('00',12),'hex'),decode(repeat('00',17),'hex') FROM bfit_customer_state.credential WHERE ref=$1",[ref3]);
 assert.equal(await syntheticInsert(),false);assert.equal(await pendingWrite(),false);assert(await vault.get(ref3));console.log("PASS deletion review denies new credential creation and existing renewal");
 const rolled=await retire(account,6,true);assert.equal(rolled.status,"connected-sessions-retired");assert(await vault.get(ref3));assert(await browserFence.snapshot(input3.browserToken,ref3));console.log("PASS rolled back session retirement preserves current credential and binding");
 const retired=await retire();assert.equal(retired.status,"connected-sessions-retired");assert.equal(retired.providerSessionsRevoked,false);assert.equal(retired.deletionAuthorized,false);assert(retired.counts.credentialsRetired>=1);assert(retired.counts.browsersRetired>=1);assert(retired.counts.confirmationsRetired>=1);
 assert(await vault.verifyRetired(ref3));assert.equal(await browserFence.snapshot(input3.browserToken,ref3),null);hold(await inspect(input3));
 assert.equal(sql("SELECT count(*) FROM bfit_customer_state.confirmation WHERE session_hash='"+sha(ref3)+"'"),"0");
 const replay=await retire();assert.equal(replay.status,"connected-sessions-retired");assert.deepEqual(replay.counts,{credentialsRetired:0,browsersRetired:0,confirmationsRetired:0});console.log("PASS committed retirement invalidates bound credential browser and confirmations without replay effects");
 assert.equal(await tryCredentialWrite("UPDATE bfit_customer_state.credential SET state='ready',nonce=decode(repeat('00',12),'hex'),ciphertext=decode(repeat('00',17),'hex') WHERE ref=$1",[ref3]),false);assert(await vault.verifyRetired(ref3));console.log("PASS retired credential cannot be resurrected");
 const subjectSessions=()=>Number(sql("SELECT count(*) FROM auth.sessions WHERE user_id='"+subject+"'::uuid"));
 const unrelatedSessions=()=>Number(sql("SELECT count(*) FROM auth.sessions WHERE user_id='"+otherSubject+"'::uuid"));
 const otherBefore=unrelatedSessions();assert(otherBefore>=1);assert(subjectSessions()>=2);
 assert(await revokeAllProvider(saved3.authorization));assert.equal(subjectSessions(),0);
 console.log("PASS actual global provider logout retires all existing subject sessions after connected retirement");
 assert.equal(unrelatedSessions(),otherBefore);
 assert.equal(await independent.refreshRejected(),true);
 console.log("PASS global provider logout rejects independent device refresh without affecting other subject");
 assert.equal(await inspectSession({subject,sessionId:claims3.session_id},claims3),null);
 const independentClaims=Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,independent.claims[k]]));
 assert.equal(await inspectSession({subject,sessionId:independentClaims.session_id},independentClaims),null);
 console.log("PASS retained access-token claims cannot admit either revoked provider session");
 const verified=checkpoint();assert.equal(verified.status,"deletion-review-checkpoint");assert.equal(verified.sessionClearAtObservation,true);assert(Object.values(verified.counts).every(x=>x===0));assert.equal(verified.providerInventoryComplete,false);assert.equal(verified.deletionAuthorized,false);
 console.log("PASS independent read-only worker observes cleared sessions after customer logout");
 const observed=postInventory();assert.equal(observed.status,"post-logout-inventory-reviewed");assert.equal(observed.jobId,deletion.jobId);assert.equal(observed.identityRevision,6);
 assert.equal(observed.provider.authUsers,1);assert.equal(observed.provider.authSessions,0);assert.equal(observed.provider.authRefreshTokens,Number(sql("SELECT count(*) FROM auth.refresh_tokens WHERE user_id::text='"+subject+"'")));
 assert.equal(observed.provider.credentials,Number(sql("SELECT count(*) FROM bfit_customer_state.credential WHERE account='"+account+"'::uuid AND subject='"+subject+"'::uuid")));
 assert.equal(observed.legacy.publicSnapshot,0);assert.equal(sql("SELECT count(*) FROM public.bfit_account_sync_training_snapshot"),"1");
 assert.deepEqual(observed.scoped,{training:{consent:0,initial:0,events:0},nutrition:{consent:0,initial:0,events:0}});
 assert.equal(observed.providerInventoryComplete,false);assert.equal(observed.deletionAuthorized,false);
 console.log("PASS post-logout worker counts actual account records without foreign inventory or erasure authority");
 assert.equal(postInventory(deletion.jobId,"b".repeat(64)).status,"review-required");assert.equal(postInventory("22222222-2222-4222-8222-222222222222").status,"review-required");
 assert.equal(sql("SELECT has_function_privilege('bfit_customer_control_gateway','bfit_account.inspect_deletion_review_inventory(uuid,text)','EXECUTE')"),"f");
 console.log("PASS post-logout inventory is restricted to exact worker job and approval");
 const partial=await reviewPartialDeletionInventory({enabled:true,readCheckpoint:async()=>checkpoint(),readInventory:async()=>postInventory()});
 assert.equal(partial.status,"partial-inventory-reviewed");assert.equal(partial.jobId,deletion.jobId);assert.equal(partial.identityRevision,6);assert.deepEqual(partial.observed.provider,observed.provider);assert(partial.unverified.includes("billing")&&partial.unverified.includes("retentionDispositions"));assert.equal(partial.deletionAuthorized,false);
 console.log("PASS actual post-logout worker inventory feeds partial evidence review without execution admission");
 // A new real provider sign-in after global logout invalidates point-in-time
 // evidence, even though BFIT still denies connected publication.
 const laterSession=await createIndependentSession();
 try{
  const laterClaims=Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,laterSession.claims[k]]));
  assert.equal(laterClaims.sub,subject);assert.notEqual(laterClaims.session_id,claims3.session_id);
  const later=checkpoint();assert.equal(later.status,"deletion-review-checkpoint");assert.equal(later.sessionClearAtObservation,false);assert(later.counts.authSessions>=1);
  assert.equal(postInventory().status,"review-required");assert.equal((await reviewPartialDeletionInventory({enabled:true,readCheckpoint:async()=>checkpoint(),readInventory:async()=>postInventory()})).status,"review-required");
  const laterIdentity=await inspectSession({subject,sessionId:laterClaims.session_id},laterClaims);
  assert(laterIdentity===null||laterIdentity.lifecycle==="deletion-review");
  console.log("PASS new real provider session invalidates prior deletion-clear evidence");
 }finally{assert(await laterSession.logout());}
 assert.equal(checkpoint().sessionClearAtObservation,true);assert.equal(postInventory().status,"post-logout-inventory-reviewed");assert.equal(unrelatedSessions(),otherBefore);
 console.log("PASS fresh post-logout observation restores review only after new session retirement");



 assert.equal(checkpoint(deletion.jobId,"b".repeat(64)).status,"review-required");
 assert.equal(checkpoint("22222222-2222-4222-8222-222222222222").status,"review-required");
 const priorJob=sql("SELECT job_id FROM bfit_account.deletion_review_job WHERE account_id='"+account+"'::uuid AND identity_revision=4");
 assert.equal(checkpoint(priorJob).status,"review-required");
 assert.equal(sql("SELECT has_table_privilege('bfit_deletion_review_worker','bfit_account.deletion_review_job','SELECT')"),"f");
 assert.equal(sql("SELECT has_table_privilege('bfit_scoped_deletion_inventory_owner','bfit_account.deletion_review_job','DELETE')"),"f");
 sql("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=false");
 try{assert.equal(checkpoint().status,"review-required");}finally{sql("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=true");}
 console.log("PASS worker rejects stale or unknown jobs wrong approval and closed gate without data privileges");


 sql("UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id='"+account+"'::uuid");
 await qualifyPartitionedLoginLimits(sql);

 {
 // Disposable-only experiment: clone one exact catalog policy expression onto
 // synthetic rows. The existing identity relation and grants are untouched.
 // No hosted throughput claim; indexed and forced-scan plans are both recorded.
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 const schema="bfit_rls_plan_fixture";
 assert.equal(sql("SELECT to_regnamespace('"+schema+"') IS NULL"),"t");
 const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
 const context="bfit.enrollment_subject";
 const role="bfit_customer_lookup_owner";
 const predicate="auth_subject = (NULLIF(current_setting('bfit.enrollment_subject'::text, true), ''::text))::uuid";
 const observed=sql("SELECT qual FROM pg_policies WHERE schemaname='bfit_account' AND tablename='identity' AND policyname='customer_lookup_identity_read' AND cmd='SELECT' AND roles=ARRAY['bfit_customer_lookup_owner']::name[]");
 // Fail closed if the exact fixture policy has changed; no generic rewrites.
 assert.equal(observed,"("+predicate+")");
 assert.equal(sql("SELECT NOT (rolsuper OR rolbypassrls OR rolcanlogin) FROM pg_roles WHERE rolname='"+role+"'"),"t");
 const table=schema+".identity";
 const subjectCheck=`DO $check$ DECLARE expected uuid; actual uuid[]; BEGIN
  FOREACH expected IN ARRAY ARRAY['${a}'::uuid,'${b}'::uuid,NULL::uuid,'33333333-3333-4333-8333-333333333333'::uuid,'${a}'::uuid] LOOP
   PERFORM set_config('${context}',coalesce(expected::text,''),true);
   SELECT coalesce(array_agg(auth_subject ORDER BY auth_subject),'{}'::uuid[]) INTO actual FROM ${table};
   IF actual IS DISTINCT FROM (CASE WHEN expected IN ('${a}'::uuid,'${b}'::uuid) THEN ARRAY[expected] ELSE '{}'::uuid[] END) THEN RAISE EXCEPTION 'RLS subject isolation failed'; END IF;
  END LOOP;
  PERFORM set_config('${context}','malformed',true);
  BEGIN PERFORM auth_subject FROM ${table}; RAISE EXCEPTION 'malformed context unexpectedly accepted'; EXCEPTION WHEN invalid_text_representation THEN NULL; END;
  PERFORM set_config('${context}','${a}',true);
  BEGIN UPDATE ${table} SET revision=9; RAISE EXCEPTION 'unexpected write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END $check$;`;
 const plans=label=>`SELECT '${label}_INDEX';
 EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT account_id FROM ${table} WHERE auth_subject='${a}'::uuid;
 SET LOCAL enable_indexscan=off; SET LOCAL enable_indexonlyscan=off; SET LOCAL enable_bitmapscan=off;
 SELECT '${label}_SCAN';
 EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT count(*) FROM ${table};
 SET LOCAL enable_indexscan=on; SET LOCAL enable_indexonlyscan=on; SET LOCAL enable_bitmapscan=on;`;
 const output=sql(`BEGIN;
 CREATE SCHEMA ${schema};
 CREATE TABLE ${table}(account_id uuid PRIMARY KEY, auth_subject uuid UNIQUE NOT NULL,lifecycle text NOT NULL,revision bigint NOT NULL);
 INSERT INTO ${table} SELECT md5('account-'||i)::uuid,CASE i WHEN 1 THEN '${a}'::uuid WHEN 2 THEN '${b}'::uuid ELSE md5('subject-'||i)::uuid END,'active',1 FROM generate_series(1,20000) i;
 ANALYZE ${table};
 ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY; ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;
 GRANT USAGE ON SCHEMA ${schema} TO ${role}; GRANT SELECT ON ${table} TO ${role};
 CREATE POLICY lookup ON ${table} FOR SELECT TO ${role} USING (${observed});
 SET LOCAL ROLE ${role};
 ${subjectCheck}
 ${plans("BASE")}
 RESET ROLE;
 ALTER POLICY lookup ON ${table} USING (auth_subject=(SELECT NULLIF(current_setting('${context}',true),'')::uuid));
 SET LOCAL ROLE ${role};
 ${subjectCheck}
 ${plans("CANDIDATE")}
 RESET ROLE;
 SELECT 'END_PLANS';
 ROLLBACK;`);
 const labels=["BASE_INDEX","BASE_SCAN","CANDIDATE_INDEX","CANDIDATE_SCAN","END_PLANS"];
 const measurements={};
 for(let i=0;i<4;i++){
  const start=output.indexOf(labels[i]+"\n"),end=output.indexOf(labels[i+1],start+labels[i].length);
  assert(start>=0&&end>start);
  const [report]=JSON.parse(output.slice(start+labels[i].length,end).trim());
  assert.equal(report.Plan["Actual Rows"],1);
  assert(Number.isFinite(report["Execution Time"]));
  const hasInitPlan=node=>node["Parent Relationship"]==="InitPlan"||(node.Plans??[]).some(hasInitPlan);
  measurements[labels[i]]={node:report.Plan["Node Type"],cost:report.Plan["Total Cost"],executionMs:report["Execution Time"],sharedHit:report.Plan["Shared Hit Blocks"],sharedRead:report.Plan["Shared Read Blocks"],initPlan:hasInitPlan(report.Plan)};
 }
 assert.equal(measurements.CANDIDATE_SCAN.initPlan,true);
 assert.equal(sql("SELECT to_regnamespace('"+schema+"') IS NULL"),"t");
 assert.equal(sql("SELECT qual FROM pg_policies WHERE schemaname='bfit_account' AND tablename='identity' AND policyname='customer_lookup_identity_read'"),observed);
 console.log("PASS exact restricted lookup role RLS baseline/candidate same-backend context isolation and denied writes");
 console.log("PASS disposable 20000-row indexed and forced-scan RLS plan comparison, initPlan observed, fixture rolled back "+JSON.stringify(measurements));

 }


 {
 // Disposable policy-only scoped history experiment. It deliberately does
 // not assert route consent or session admission: those are separate gates.
 const schema="bfit_rls_history_plan_fixture",role="bfit_customer_history_reader";
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 assert.equal(sql("SELECT to_regnamespace('"+schema+"') IS NULL"),"t");
 assert.equal(sql("SELECT NOT (rolsuper OR rolbypassrls OR rolcanlogin) FROM pg_roles WHERE rolname='"+role+"'"),"t");
 const identityQual=sql("SELECT qual FROM pg_policies WHERE schemaname='bfit_account' AND tablename='identity' AND policyname='customer_history_identity_read' AND cmd='SELECT' AND roles=ARRAY['bfit_customer_history_reader']::name[]");
 const eventQual=sql("SELECT qual FROM pg_policies WHERE schemaname='bfit_training_candidate' AND tablename='scoped_event' AND policyname='scoped_history_read' AND cmd='SELECT' AND roles=ARRAY['bfit_customer_history_reader']::name[]");
 const contextExpr=/\(NULLIF\(current_setting\('bfit\.training_(?:account|subject)'::text, true\), ''::text\)\)::uuid/g;
 const optimize=(expr,expected)=>{
  assert.equal((expr.match(contextExpr)??[]).length,expected);
  return expr.replace(contextExpr,part=>"(SELECT "+part+")");
 };
 assert(identityQual.includes("auth_subject")&&identityQual.includes("account_id"));
 assert(eventQual.includes("bfit_account.identity")&&eventQual.includes("scoped_event.account_id")&&eventQual.includes("lifecycle")&&eventQual.includes("'active'"));
 const identityCandidate=optimize(identityQual,2);
 const eventBase=eventQual.replace("bfit_account.identity",schema+".identity");
 const eventCandidate=optimize(eventBase,2);
 const idTable=schema+".identity",eventTable=schema+".scoped_event";
 const checks=`DO $check$ DECLARE v record; actual_count bigint; wrong_count bigint; BEGIN
 FOR v IN SELECT * FROM (VALUES (1,1,16),(2,2,16),(1,2,0),(2,1,0),(3,3,0),(4,4,0),(5,99999,0),(NULL::integer,1,0),(1,NULL::integer,0),(1,1,16)) AS x(account_n,subject_n,expected_count) LOOP
  PERFORM set_config('bfit.training_account',coalesce(md5('history-account-'||v.account_n)::uuid::text,''),true);
  PERFORM set_config('bfit.training_subject',coalesce(md5('history-subject-'||v.subject_n)::uuid::text,''),true);
  SELECT count(*),count(*) FILTER(WHERE account_id IS DISTINCT FROM md5('history-account-'||v.account_n)::uuid) INTO actual_count,wrong_count FROM ${eventTable};
  IF actual_count<>v.expected_count OR wrong_count<>0 THEN RAISE EXCEPTION 'history account isolation failed'; END IF;
 END LOOP;
 PERFORM set_config('bfit.training_subject','malformed',true);
 BEGIN PERFORM revision FROM ${eventTable}; RAISE EXCEPTION 'malformed subject accepted'; EXCEPTION WHEN invalid_text_representation THEN NULL; END;
 PERFORM set_config('bfit.training_subject',md5('history-subject-1')::uuid::text,true);
 PERFORM set_config('bfit.training_account','malformed',true);
 BEGIN PERFORM revision FROM ${eventTable}; RAISE EXCEPTION 'malformed account accepted'; EXCEPTION WHEN invalid_text_representation THEN NULL; END;
 PERFORM set_config('bfit.training_account',md5('history-account-1')::uuid::text,true);
 BEGIN DELETE FROM ${eventTable}; RAISE EXCEPTION 'unexpected delete'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END $check$;`;
 const plans=label=>`SELECT '${label}_INDEX';
 EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT revision FROM ${eventTable} WHERE account_id=md5('history-account-1')::uuid ORDER BY revision;
 SET LOCAL enable_indexscan=off; SET LOCAL enable_indexonlyscan=off; SET LOCAL enable_bitmapscan=off;
 SELECT '${label}_SCAN';
 EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT revision FROM ${eventTable};
 SET LOCAL enable_indexscan=on; SET LOCAL enable_indexonlyscan=on; SET LOCAL enable_bitmapscan=on;`;
 const output=sql(`BEGIN;
 CREATE SCHEMA ${schema};
 CREATE TABLE ${idTable}(account_id uuid PRIMARY KEY,auth_subject uuid UNIQUE NOT NULL,lifecycle text NOT NULL,revision bigint NOT NULL);
 CREATE TABLE ${eventTable}(account_id uuid NOT NULL REFERENCES ${idTable},revision bigint NOT NULL,PRIMARY KEY(account_id,revision));
 INSERT INTO ${idTable} SELECT md5('history-account-'||i)::uuid,md5('history-subject-'||i)::uuid,CASE i WHEN 3 THEN 'paused' WHEN 4 THEN 'deletion-review' ELSE 'active' END,1 FROM generate_series(1,2000) i;
 INSERT INTO ${eventTable} SELECT account_id,r FROM ${idTable} CROSS JOIN generate_series(1,16) r;
 ANALYZE ${idTable}; ANALYZE ${eventTable};
 ALTER TABLE ${idTable} ENABLE ROW LEVEL SECURITY; ALTER TABLE ${idTable} FORCE ROW LEVEL SECURITY;
 ALTER TABLE ${eventTable} ENABLE ROW LEVEL SECURITY; ALTER TABLE ${eventTable} FORCE ROW LEVEL SECURITY;
 GRANT USAGE ON SCHEMA ${schema} TO ${role}; GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON ${idTable} TO ${role}; GRANT SELECT ON ${eventTable} TO ${role};
 CREATE POLICY lookup ON ${idTable} FOR SELECT TO ${role} USING (${identityQual});
 CREATE POLICY history ON ${eventTable} FOR SELECT TO ${role} USING (${eventBase});
 SET LOCAL ROLE ${role};
 ${checks}
 ${plans("HISTORY_BASE")}
 RESET ROLE;
 ALTER POLICY lookup ON ${idTable} USING (${identityCandidate});
 ALTER POLICY history ON ${eventTable} USING (${eventCandidate});
 SET LOCAL ROLE ${role};
 ${checks}
 ${plans("HISTORY_CANDIDATE")}
 RESET ROLE;
 SELECT 'END_HISTORY_PLANS';
 ROLLBACK;`);
 const labels=["HISTORY_BASE_INDEX","HISTORY_BASE_SCAN","HISTORY_CANDIDATE_INDEX","HISTORY_CANDIDATE_SCAN","END_HISTORY_PLANS"],measurements={};
 for(let i=0;i<4;i++){
  const start=output.indexOf(labels[i]+"\n"),end=output.indexOf(labels[i+1],start+labels[i].length);
  assert(start>=0&&end>start);
  const [report]=JSON.parse(output.slice(start+labels[i].length,end).trim());
  assert.equal(report.Plan["Actual Rows"],16);
  assert(Number.isFinite(report["Execution Time"]));
  const hasInitPlan=node=>node["Parent Relationship"]==="InitPlan"||(node.Plans??[]).some(hasInitPlan);
  measurements[labels[i]]={node:report.Plan["Node Type"],cost:report.Plan["Total Cost"],executionMs:report["Execution Time"],sharedHit:report.Plan["Shared Hit Blocks"],sharedRead:report.Plan["Shared Read Blocks"],initPlan:hasInitPlan(report.Plan)};
 }
 assert.equal(measurements.HISTORY_CANDIDATE_SCAN.initPlan,true);
 assert.equal(sql("SELECT to_regnamespace('"+schema+"') IS NULL"),"t");
 assert.equal(sql("SELECT qual FROM pg_policies WHERE schemaname='bfit_account' AND tablename='identity' AND policyname='customer_history_identity_read'"),identityQual);
 assert.equal(sql("SELECT qual FROM pg_policies WHERE schemaname='bfit_training_candidate' AND tablename='scoped_event' AND policyname='scoped_history_read'"),eventQual);
 console.log("PASS restricted history role baseline/candidate account-subject binding, inactive lifecycle, malformed context and denied deletes");
 console.log("PASS disposable 32000-row scoped history indexed/forced scan plan comparison and rollback "+JSON.stringify(measurements));
 }


 {
 // Actual disposable restricted connections reused across transactions.
 // This is a direct PostgreSQL fixture, NOT a hosted transaction pooler.
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 const roles={state:"state",control:"control",history:"history",writer:"native_write",receipt:"receipt"};
 const settings=["request.jwt.claims","request.jwt.claim","request.jwt.claim.sub","request.jwt.claim.role","bfit.training_subject","bfit.training_account","bfit.enrollment_subject","bfit.deletion_job_account","bfit.deletion_job_subject","bfit.deletion_worker_job","bfit.restricted_trial_approval"];
 const contextSql="SELECT pg_backend_pid() AS pid,current_user::text AS role,session_user::text AS login,"+settings.map((k,i)=>"current_setting('"+k+"',true) AS g"+i).join(",");
 const read=async db=>(await db.query(contextSql))[0];
 const clean=(v,login,pid)=>{assert.equal(v.login,login);assert.equal(v.role,login);assert.equal(v.pid,pid);for(let i=0;i<settings.length;i++)assert(v["g"+i]===null||v["g"+i]==="");};
 const put=async(db,tag)=>{for(let i=0;i<settings.length;i++)await db.query("SELECT set_config($1,$2,true) AS value",[settings[i],tag+"-"+i]);};
 const dirty=(v,login,gateway,pid,tag)=>{assert.equal(v.login,login);assert.equal(v.role,gateway);assert.equal(v.pid,pid);for(let i=0;i<settings.length;i++)assert.equal(v["g"+i],tag+"-"+i);};
 const waitExit=async pid=>{for(let i=0;i<100;i++){if(sql("SELECT count(*) FROM pg_stat_activity WHERE pid="+pid)==="0")return;await new Promise(r=>setTimeout(r,25));}assert.equal(sql("SELECT count(*) FROM pg_stat_activity WHERE pid="+pid),"0");};
 for(const [lane,stem] of Object.entries(roles)){
  const login="bfit_customer_"+stem+"_login",gateway="bfit_customer_"+stem+"_gateway";
  const db=connectRealFixtureLane(lane),peer=connectRealFixtureLane(lane);
  let pid,otherPid;
  try{
   const initial=await read(db),independent=await read(peer);pid=initial.pid;otherPid=independent.pid;
   assert(Number.isSafeInteger(pid)&&Number.isSafeInteger(otherPid)&&pid!==otherPid);
   clean(initial,login,pid);clean(independent,login,otherPid);
   for(const [end,tag] of [["COMMIT","first"],["ROLLBACK","second"],["COMMIT","third"]]){
    await db.query("BEGIN");clean(await read(db),login,pid);
    await db.query("SET LOCAL ROLE "+gateway);await put(db,tag);
    dirty(await read(db),login,gateway,pid,tag);
    // Independent physical connection must not inherit active context.
    await peer.query("BEGIN");clean(await read(peer),login,otherPid);
    await peer.query("SET LOCAL ROLE "+gateway);await put(peer,"peer");
    dirty(await read(peer),login,gateway,otherPid,"peer");
    dirty(await read(db),login,gateway,pid,tag);
    await peer.query("ROLLBACK");clean(await read(peer),login,otherPid);
    // Intentionally omit explicit RESET ROLE/GUC clearing to verify the
    // database's transaction-local behavior, not normal adapter cleanup.
    await db.query(end);clean(await read(db),login,pid);
   }
  }finally{
   await Promise.all([db.close(),peer.close()]);
   if(pid)await waitExit(pid);
   if(otherPid)await waitExit(otherPid);
  }
 }
 console.log("PASS five restricted login lanes restore transaction-local role and all eleven request settings after commit and rollback across repeated physical connection reuse");
 console.log("PASS concurrent independent restricted connections retain isolated contexts and backend exit verified after disposal");
 }


 {
 // Disposable feasibility experiment, NOT an admission implementation.
 // Advisory locks are cooperative, and require an already-open connection.
 // Never count this as a pre-connect budget or an authorization boundary.
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 const slots=17492061,subjects=17492062;
 const lockCount=()=>Number(sql("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND classid IN ("+slots+","+subjects+") AND objsubid=2"));
 assert.equal(lockCount(),0);
 const connections=[];
 const open=async lane=>{const db=connectRealFixtureLane(lane);connections.push(db);const v=(await db.query("SELECT pg_backend_pid() AS pid"))[0];assert(Number.isSafeInteger(v.pid));return {db,pid:v.pid};};
 const tryLock=async(db,ns,key)=>(await db.query("SELECT pg_try_advisory_xact_lock($1::integer,$2::integer) AS ok",[ns,key]))[0].ok===true;
 const admit=async(client,lane,subjectKey)=>{
  const db=client.db;
  await db.query("BEGIN");
  let accepted=false;
  try{
   const protectedLane=lane==="state"||lane==="control";
   if(!protectedLane&&!await tryLock(db,subjects,subjectKey))return false;
   for(const slot of protectedLane?[lane==="state"?3:4]:[1,2]){
    if(await tryLock(db,slots,slot)){accepted=true;return true;}
   }
   return false;
  }finally{if(!accepted)await db.query("ROLLBACK");}
 };
 const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,25));}assert(predicate());};
 try{
  const a=await open("history"),b=await open("writer"),c=await open("receipt"),d=await open("history"),state=await open("state"),control=await open("control");
  assert.equal(new Set([a,b,c,d,state,control].map(v=>v.pid)).size,6);
  assert.equal(await admit(a,"history",1),true);
  // Same subject rejected even with one data slot still available.
  assert.equal(await admit(d,"history",1),false);
  assert.equal(await admit(b,"writer",2),true);
  const held=await Promise.all([admit(c,"receipt",3),admit(d,"history",4)]);
  assert.deepEqual(held,[false,false]);assert.equal(lockCount(),4);
  assert.equal(await admit(state,"state",0),true);assert.equal(await admit(control,"control",0),true);assert.equal(lockCount(),6);
  console.log("PASS cooperative cross-connection transaction lock experiment bounds data work and preserves protected state/control slots");
  await a.db.query("COMMIT");assert.equal(lockCount(),4);
  assert.equal(await admit(c,"receipt",1),true);assert.equal(lockCount(),6);
  await b.db.query("ROLLBACK");assert.equal(lockCount(),4);
  // Failed admission of subject 4 must not retain its subject lock.
  assert.equal(await admit(d,"history",4),true);assert.equal(lockCount(),6);
  await state.db.query("ROLLBACK");await control.db.query("COMMIT");assert.equal(lockCount(),4);
  console.log("PASS transaction commit rollback and rejected admission release cooperative slot and subject locks");
  // Close a still-open transaction; only verified backend exit counts as release.
  await c.db.close();await waitFor(()=>sql("SELECT count(*) FROM pg_stat_activity WHERE pid="+c.pid)==="0");
  await waitFor(()=>lockCount()===2);
  assert.equal(await admit(a,"history",1),true);assert.equal(lockCount(),4);
  await a.db.query("ROLLBACK");await d.db.query("COMMIT");assert.equal(lockCount(),0);
  console.log("PASS abrupt disposable backend exit releases transaction locks and permits verified fresh work");
 }finally{
  for(const db of connections)try{await db.close();}catch{}
  await waitFor(()=>lockCount()===0);
 }
 }


 {
 // Step 4: actual scoped-table deletion rehearsal, disposable transaction only.
 // A fixture-only owner is not a deployable worker or execution authorization.
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 for(const id of [account,subject,otherSubject])assert(/^[a-f0-9-]{36}$/.test(id));
 assert.notEqual(subject,otherSubject);
 const role="bfit_fixture_scoped_eraser";
 const tables=["scoped_event","scoped_initial","scoped_consent"];
 assert.equal(sql("SELECT count(*) FROM pg_roles WHERE rolname='"+role+"'"),"0");
 const policyFor=table=>"account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id="+table+".account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review')";
 const grants=tables.map(t=>"GRANT SELECT(account_id),DELETE ON bfit_training_candidate."+t+" TO "+role+"; CREATE POLICY fixture_erase_read ON bfit_training_candidate."+t+" FOR SELECT TO "+role+" USING ("+policyFor(t)+"); CREATE POLICY fixture_erase_delete ON bfit_training_candidate."+t+" FOR DELETE TO "+role+" USING ("+policyFor(t)+");").join("\n");
 const ctx=(acct,sub)=>"SELECT set_config('bfit.training_account',"+acct+",true); SELECT set_config('bfit.training_subject',"+sub+",true);";
 const target="'"+account+"'",sub="'"+subject+"'",other="'"+otherSubject+"'";
 const deny=`DO $check$ DECLARE n bigint; BEGIN
 ${tables.map(t=>"DELETE FROM bfit_training_candidate."+t+"; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'unbound erasure'; END IF;").join("\n")}
 END $check$;`;
 const erase=`DO $check$ DECLARE n bigint; BEGIN
 ${tables.map(t=>"DELETE FROM bfit_training_candidate."+t+" WHERE account_id="+target+"::uuid; GET DIAGNOSTICS n=ROW_COUNT; IF n<>2 THEN RAISE EXCEPTION 'unexpected erasure count'; END IF;").join("\n")}
 END $check$;`;
 const counts=(targetCount,foreignCount)=>`DO $check$ BEGIN
 ${tables.map(t=>"IF (SELECT count(*) FROM bfit_training_candidate."+t+" WHERE account_id="+target+"::uuid)<>"+targetCount+" OR (SELECT count(*) FROM bfit_training_candidate."+t+" WHERE account_id=(SELECT account_id FROM bfit_account.identity WHERE auth_subject="+other+"::uuid))<>"+foreignCount+" THEN RAISE EXCEPTION 'scoped counts mismatch'; END IF;").join("\n")}
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity WHERE account_id=${target}::uuid AND lifecycle='deletion-review') THEN RAISE EXCEPTION 'identity lost'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.bfit_account_sync_training_snapshot WHERE user_id=${other}::uuid) THEN RAISE EXCEPTION 'foreign legacy record lost'; END IF;
 END $check$;`;
 const output=sql(`BEGIN;
 CREATE ROLE ${role} NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
 INSERT INTO bfit_account.identity(auth_subject,lifecycle) VALUES(${other}::uuid,'active') ON CONFLICT(auth_subject) DO NOTHING;
 UPDATE bfit_account.identity SET lifecycle='active' WHERE auth_subject=${other}::uuid;
 UPDATE bfit_account.identity SET lifecycle='deletion-review' WHERE account_id=${target}::uuid AND auth_subject=${sub}::uuid;
 INSERT INTO bfit_training_candidate.scoped_consent(account_id,domain,revision,epoch,enabled)
 SELECT i.account_id,d,2,2,false FROM bfit_account.identity i CROSS JOIN (VALUES('training'),('nutrition')) domains(d) WHERE i.auth_subject IN (${sub}::uuid,${other}::uuid);
 INSERT INTO bfit_training_candidate.scoped_initial(account_id,domain,request,source_digest,checkpoint_digest,digest,raw)
 SELECT account_id,domain,gen_random_uuid(),repeat('a',64),repeat('b',64),repeat('c',64),'[]' FROM bfit_training_candidate.scoped_consent WHERE account_id IN (SELECT account_id FROM bfit_account.identity WHERE auth_subject IN (${sub}::uuid,${other}::uuid));
 INSERT INTO bfit_training_candidate.scoped_event(account_id,domain,revision,request,source_digest,base_digest,digest,raw)
 SELECT account_id,domain,2,gen_random_uuid(),repeat('d',64),repeat('c',64),repeat('e',64),'[]' FROM bfit_training_candidate.scoped_initial WHERE account_id IN (SELECT account_id FROM bfit_account.identity WHERE auth_subject IN (${sub}::uuid,${other}::uuid));
 GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO ${role};
 GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO ${role};
 CREATE POLICY fixture_erase_identity ON bfit_account.identity FOR SELECT TO ${role} USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND lifecycle='deletion-review');
 ${grants}
 ${counts(2,2)}
 SET LOCAL ROLE ${role};
 ${ctx("''","''")} ${deny}
 ${ctx(target,other)} ${deny}
 ${ctx("'"+account+"'",sub)}
 DO $check$ BEGIN
  BEGIN DELETE FROM bfit_training_candidate.scoped_consent WHERE account_id=${target}::uuid; RAISE EXCEPTION 'parent-first delete unexpectedly succeeded'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id=${target}::uuid; RAISE EXCEPTION 'identity write unexpectedly permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END $check$;
 RESET ROLE;
 ${counts(2,2)}
 SAVEPOINT erase_attempt;
 SET LOCAL ROLE ${role};
 ${ctx(target,sub)} ${erase}
 RESET ROLE;
 ${counts(0,2)}
 ROLLBACK TO SAVEPOINT erase_attempt;
 ${counts(2,2)}
 -- Bind the rehearsal to a durable review job and current counts.
 ${ctx("''","''")}
 GRANT SELECT(job_id,account_id,subject,identity_revision) ON bfit_account.deletion_review_job TO ${role};
 CREATE POLICY fixture_erase_job ON bfit_account.deletion_review_job FOR SELECT TO ${role} USING(job_id=NULLIF(current_setting('bfit.deletion_worker_job',true),'')::uuid);
 GRANT EXECUTE ON FUNCTION bfit_account.inspect_deletion_review_job(uuid,text),bfit_account.inspect_deletion_review_inventory(uuid,text) TO ${role};
 CREATE FUNCTION bfit_account.fixture_erase_scoped(p_job uuid,p_approval text,p_count bigint) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
 DECLARE j record; c jsonb; i jsonb; n bigint;
 BEGIN
  IF session_user::text<>'bfit_deletion_review_worker' OR p_job IS NULL OR p_count IS DISTINCT FROM 2 OR p_approval IS NULL OR coalesce(current_setting('bfit.deletion_worker_job',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' THEN RETURN 'held'; END IF;
  c:=bfit_account.inspect_deletion_review_job(p_job,p_approval);
  IF c->>'status' IS DISTINCT FROM 'deletion-review-checkpoint' OR c->'sessionClearAtObservation' IS DISTINCT FROM 'true'::jsonb THEN RETURN 'held'; END IF;
  i:=bfit_account.inspect_deletion_review_inventory(p_job,p_approval);
  IF i->>'status' IS DISTINCT FROM 'post-logout-inventory-reviewed' OR i->>'jobId' IS DISTINCT FROM p_job::text OR i->>'identityRevision' IS DISTINCT FROM c->>'identityRevision' THEN RETURN 'held'; END IF;
  -- Exact synthetic inventory only: no external retention authorization.
  IF i->'scoped' IS DISTINCT FROM '{"training":{"consent":1,"initial":1,"events":1},"nutrition":{"consent":1,"initial":1,"events":1}}'::jsonb THEN RETURN 'held'; END IF;
  PERFORM set_config('bfit.deletion_worker_job',p_job::text,true);
  SELECT account_id,subject,identity_revision INTO j FROM bfit_account.deletion_review_job WHERE job_id=p_job;
  IF NOT FOUND OR j.identity_revision::text IS DISTINCT FROM c->>'identityRevision' THEN RAISE EXCEPTION 'job binding changed'; END IF;
  PERFORM set_config('bfit.deletion_worker_job','',true);
  PERFORM set_config('bfit.training_account',j.account_id::text,true);
  PERFORM set_config('bfit.training_subject',j.subject::text,true);
  ${tables.map(t=>"DELETE FROM bfit_training_candidate."+t+" WHERE account_id=j.account_id; GET DIAGNOSTICS n=ROW_COUNT; IF n<>p_count THEN RAISE EXCEPTION 'inventory changed'; END IF;").join("\n")}
  PERFORM set_config('bfit.training_account','',true); PERFORM set_config('bfit.training_subject','',true);
  c:=bfit_account.inspect_deletion_review_job(p_job,p_approval);
  i:=bfit_account.inspect_deletion_review_inventory(p_job,p_approval);
  IF c->'sessionClearAtObservation' IS DISTINCT FROM 'true'::jsonb OR c->>'identityRevision' IS DISTINCT FROM j.identity_revision::text OR i->>'status' IS DISTINCT FROM 'post-logout-inventory-reviewed' OR i->'scoped' IS DISTINCT FROM '{"training":{"consent":0,"initial":0,"events":0},"nutrition":{"consent":0,"initial":0,"events":0}}'::jsonb THEN RAISE EXCEPTION 'post-erasure verification held'; END IF;
  RETURN 'fixture-erased';
 END $fn$;
 ALTER FUNCTION bfit_account.fixture_erase_scoped(uuid,text,bigint) OWNER TO ${role};
 REVOKE ALL ON FUNCTION bfit_account.fixture_erase_scoped(uuid,text,bigint) FROM PUBLIC,anon,authenticated,service_role,bfit_customer_control_gateway;
 GRANT EXECUTE ON FUNCTION bfit_account.fixture_erase_scoped(uuid,text,bigint) TO bfit_deletion_review_worker;
 SET LOCAL SESSION AUTHORIZATION bfit_deletion_review_worker;
 DO $check$ BEGIN
  IF bfit_account.fixture_erase_scoped('${deletion.jobId}'::uuid,repeat('b',64),2)<>'held' OR bfit_account.fixture_erase_scoped('22222222-2222-4222-8222-222222222222'::uuid,'${digest}',2)<>'held' OR bfit_account.fixture_erase_scoped('${deletion.jobId}'::uuid,'${digest}',1)<>'held' THEN RAISE EXCEPTION 'invalid worker evidence accepted'; END IF;
  BEGIN DELETE FROM bfit_training_candidate.scoped_event; RAISE EXCEPTION 'direct deletion unexpectedly permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END $check$;
 RESET SESSION AUTHORIZATION;
 ${counts(2,2)}
 SET LOCAL SESSION AUTHORIZATION bfit_deletion_review_worker;
 DO $check$ BEGIN
  IF bfit_account.fixture_erase_scoped('${deletion.jobId}'::uuid,'${digest}',2)<>'fixture-erased' THEN RAISE EXCEPTION 'fixture worker held'; END IF;
  IF bfit_account.fixture_erase_scoped('${deletion.jobId}'::uuid,'${digest}',2)<>'held' THEN RAISE EXCEPTION 'replay unexpectedly accepted'; END IF;
 END $check$;
 RESET SESSION AUTHORIZATION;
 ${counts(0,2)}
 SELECT 'PASS_SCOPED_ERASE';
 ROLLBACK;`);
 assert(output.includes("PASS_SCOPED_ERASE"));
 assert.equal(sql("SELECT count(*) FROM pg_roles WHERE rolname='"+role+"'"),"0");
 assert.equal(sql("SELECT lifecycle FROM bfit_account.identity WHERE account_id='"+account+"'::uuid"),"active");
 assert.equal(sql("SELECT count(*) FROM bfit_training_candidate.scoped_consent WHERE account_id='"+account+"'::uuid"),"0");
 console.log("PASS actual scoped consent initial and event erasure uses child-first order and restricted account-subject lifecycle isolation");
 console.log("PASS scoped erasure rehearsal rolls back atomically then repeats without foreign or identity deletion and leaves fixture unchanged");
 console.log("PASS disposable worker function binds erasure to exact durable job and current session-clear inventory, rejects wrong approval/count/replay and denies direct worker deletion");
 }


 {
 // Disposable provider FK/retention dependency rehearsal, under postgres
 // solely to inspect the pinned GoTrue schema. NOT a provider admin adapter.
 // No retained audit/job policy is decided here: the job removal below is
 // hypothetical and rolled back. Do not apply this SQL to a managed project.
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 for(const id of [account,subject,otherSubject])assert.match(id,/^[a-f0-9-]{36}$/);
 const aid="'"+account+"'::uuid",sid="'"+subject+"'::uuid",other="'"+otherSubject+"'::uuid";
 const counts=id=>"jsonb_build_object('users',(SELECT count(*) FROM auth.users WHERE id="+id+"),'identities',(SELECT count(*) FROM auth.identities WHERE user_id="+id+"),'sessions',(SELECT count(*) FROM auth.sessions WHERE user_id="+id+"),'refresh',(SELECT count(*) FROM auth.refresh_tokens WHERE user_id::text="+id+"::text),'legacy',(SELECT count(*) FROM public.bfit_account_sync_training_snapshot WHERE user_id="+id+"))";
 const accountCounts="jsonb_build_object('identity',(SELECT count(*) FROM bfit_account.identity WHERE account_id="+aid+"),'consent',(SELECT count(*) FROM bfit_training_candidate.consent WHERE account_id="+aid+"),'jobs',(SELECT count(*) FROM bfit_account.deletion_review_job WHERE account_id="+aid+"),'credentials',(SELECT count(*) FROM bfit_customer_state.credential WHERE account="+aid+"))";
 const before=JSON.parse(sql("SELECT jsonb_build_object('target',"+counts(sid)+",'other',"+counts(other)+",'account',"+accountCounts+")"));
 assert.equal(before.target.users,1);assert.equal(before.target.sessions,0);assert.equal(before.other.users,1);assert.equal(before.other.legacy,1);assert(before.account.jobs>=1);
 const output=sql(`BEGIN;
 UPDATE bfit_account.identity SET lifecycle='deletion-review' WHERE account_id=${aid};
 DO $check$ BEGIN
  BEGIN DELETE FROM auth.users WHERE id=${sid}; RAISE EXCEPTION 'provider identity deleted before BFIT dependencies'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN DELETE FROM bfit_account.identity WHERE account_id=${aid}; RAISE EXCEPTION 'account identity deleted before consent/job dependencies'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 END $check$;
 SAVEPOINT provider_attempt;
 -- Hypothetical release of the FK dependencies ONLY. Retention policy
 -- and receipt minimization must be settled before a deployable worker.
 DELETE FROM bfit_account.deletion_review_job WHERE account_id=${aid};
 DELETE FROM bfit_training_candidate.consent WHERE account_id=${aid};
 DELETE FROM bfit_account.identity WHERE account_id=${aid};
 DELETE FROM auth.users WHERE id=${sid};
 SELECT 'PROVIDER_AFTER';
 SELECT jsonb_build_object('target',${counts(sid)},'other',${counts(other)},'account',${accountCounts});
 ROLLBACK TO SAVEPOINT provider_attempt;
 SELECT 'PROVIDER_RESTORED';
 SELECT jsonb_build_object('target',${counts(sid)},'other',${counts(other)},'account',${accountCounts});
 ROLLBACK;`);
 const afterLine=output.split("\n");
 const after=JSON.parse(afterLine[afterLine.indexOf("PROVIDER_AFTER")+1]),restored=JSON.parse(afterLine[afterLine.indexOf("PROVIDER_RESTORED")+1]);
 assert.equal(after.target.users,0);assert.equal(after.target.identities,0);assert.equal(after.target.sessions,0);
 assert.deepEqual(after.other,before.other);
 assert.equal(after.account.identity,0);assert.equal(after.account.consent,0);assert.equal(after.account.jobs,0);
 // Residual provider tokens and retired BFIT credentials are independent
 // categories; report observed counts, never claim all traces were erased.
 assert.equal(after.account.credentials,before.account.credentials);
 assert.deepEqual(restored,before);
 assert.deepEqual(JSON.parse(sql("SELECT jsonb_build_object('target',"+counts(sid)+",'other',"+counts(other)+",'account',"+accountCounts+")")),before);
 console.log("PASS disposable provider identity FK ordering and isolated removal of real Auth user/identity with full rollback; residual refresh tokens="+after.target.refresh+" retired credential rows="+after.account.credentials);
 }


 {
 // Real committed disposable DB state across independent connections.
 // Approval issuance and independent provider verification remain injected.
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 execFileSync("psql",["-X","-U","postgres","-v","ON_ERROR_STOP=1","-f","/tmp/bfit-connected-personal/provider-erasure-attempt.candidate.sql"],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 const ns="bfit_provider_erasure_candidate",worker="bfit_provider_attempt_worker",verifier="bfit_provider_attempt_verifier";
 const jobs=["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222","33333333-3333-4333-8333-333333333333"],attempts=["44444444-4444-4444-8444-444444444444","55555555-5555-4555-8555-555555555555","66666666-6666-4666-8666-666666666666"];
 const as=(role,q)=>sql("SET SESSION AUTHORIZATION "+role+"; "+q);
 const claim=j=>"SELECT "+ns+".claim_attempt('"+j+"'::uuid)";
 const read=(j,a)=>"SELECT "+ns+".read_claim('"+j+"'::uuid,'"+a+"'::uuid)";
 const pending=(j,a)=>"SELECT "+ns+".read_pending('"+j+"'::uuid,'"+a+"'::uuid)";
 const receipt=(j,a)=>"SELECT "+ns+".read_receipt('"+j+"'::uuid,'"+a+"'::uuid)";
 const record=(v,proof="d".repeat(64))=>"SELECT "+ns+".record_verified_observation('"+JSON.stringify(v).replaceAll("'","''")+"'::jsonb,'"+proof+"')";
 const parse=v=>v?JSON.parse(v):null;
 const seed=(j,a,s,expired=false)=>sql("INSERT INTO "+ns+".permit(job_id,subject,attempt_id,retention_digest,dependency_digest,sign_in_fence_digest,valid_until) VALUES('"+j+"','"+s+"','"+a+"',repeat('a',64),repeat('b',64),repeat('c',64),floor(extract(epoch FROM clock_timestamp()))::bigint"+(expired?"-10":"+300")+")");
 const concurrent=q=>new Promise((resolve,reject)=>execFile("psql",["-X","-U","postgres","-Atq","-v","ON_ERROR_STOP=1","-c","SET SESSION AUTHORIZATION "+worker+"; "+q],{encoding:"utf8",timeout:10000},(err,out)=>err?reject(Error("disposable claim failed")):resolve(out.trim())));
 try{
  seed(jobs[0],attempts[0],subject);seed(jobs[1],attempts[1],otherSubject);seed(jobs[2],attempts[2],subject,true);
  assert.equal(as(worker,claim(jobs[2])),"");
  assert.equal(as(worker,read(jobs[0],attempts[0])),"");
  assert.equal(sql("SELECT has_function_privilege('"+worker+"','"+ns+".record_verified_observation(jsonb,text)','EXECUTE')"),"f");
  assert.equal(sql("SELECT has_function_privilege('"+verifier+"','"+ns+".claim_attempt(uuid)','EXECUTE')"),"f");
  assert.equal(sql("SELECT has_table_privilege('"+worker+"','"+ns+".permit','SELECT')"),"f");
  assert.equal(sql("SELECT has_table_privilege('"+verifier+"','"+ns+".receipt','INSERT')"),"f");
  const racers=await Promise.all([concurrent(claim(jobs[0])),concurrent(claim(jobs[0]))]);
  assert.equal(racers.filter(Boolean).length,1);
  const winner=JSON.parse(racers.find(Boolean));assert.equal(winner.jobId,jobs[0]);assert.equal(winner.subject,subject);assert.equal(winner.attemptId,attempts[0]);assert.equal(winner.releaseAdmission,false);
  assert.deepEqual(JSON.parse(as(worker,read(jobs[0],attempts[0]))),winner);
  assert.equal(as(worker,read(jobs[0],attempts[1])),"");
  assert.equal(as(worker,claim(jobs[0])),"");
  console.log("PASS real committed provider permit claimed exactly once across competing independent database connections with role separation and expiration");
  // Lost acknowledgement stays claimed; a fresh worker process cannot replay.
  assert.equal(as(worker,claim(jobs[0])),"");
  assert.deepEqual(parse(as(verifier,pending(jobs[0],attempts[0]))),winner);
  assert.equal(as(verifier,pending(jobs[0],attempts[1])),"");
  assert.equal(as(verifier,pending(jobs[1],attempts[1])),"");
  assert.equal(as(verifier,record({...winner,dependencyDigest:"e".repeat(64)})),"f");
  assert.equal(as(verifier,record({...winner,attemptId:attempts[1]})),"f");
  // Expired execution window cannot authorize another delete, but independent
  // absence reconciliation can still close the original attempt.
  sql("UPDATE "+ns+".permit SET valid_until=1 WHERE job_id='"+jobs[0]+"'");
  assert.equal(as(worker,read(jobs[0],attempts[0])),"");
  const expired=parse(as(verifier,pending(jobs[0],attempts[0])));assert.equal(expired.validUntil,1);
  assert.equal(as(verifier,record(winner)),"f");
  const args={jobId:jobs[0],attemptId:attempts[0],explicit:true};
  let writes=0,lookups=0,absent=false;
  const reconcile=createProviderErasureVerifier({enabled:true,
   admin:{getUserById:async id=>{assert.equal(id,subject);lookups++;return {data:{user:null},error:{status:404,code:"user_not_found"}};}},
   readPending:async(j,a)=>parse(as(verifier,pending(j,a))),
   readProviderCounts:async(subject,jobId)=>({subject,jobId,users:absent?0:1,identities:0,sessions:0,refreshTokens:0}),
   recordObservation:async({permit,verificationDigest})=>{writes++;assert.equal(as(verifier,record(permit,verificationDigest)),"t");throw Error("fixture lost committed receipt acknowledgement");},
   readReceipt:async(j,a)=>parse(as(verifier,receipt(j,a)))
  });
  assert.equal((await reconcile(args)).status,"provider-erasure-review-required");assert.equal(writes,0);assert.equal(lookups,0);
  absent=true;
  const observed=await reconcile(args);assert.equal(observed.status,"provider-erasure-observation-verified");assert.equal(observed.acknowledged,false);assert.equal(observed.accountDeletionComplete,false);assert.equal(writes,1);
  assert.deepEqual(parse(as(verifier,receipt(jobs[0],attempts[0]))),{jobId:jobs[0],attemptId:attempts[0],verificationDigest:observed.verificationDigest});
  assert.equal((await reconcile(args)).status,"provider-erasure-review-required");assert.equal(writes,1);
  assert.equal(as(worker,read(jobs[0],attempts[0])),"");
  assert.equal(as(verifier,record(expired)),"f");
  assert.equal(sql("SELECT count(*) FROM "+ns+".receipt WHERE job_id='"+jobs[0]+"' AND attempt_id='"+attempts[0]+"'"),"1");
  assert.equal(sql("SELECT count(*) FROM "+ns+".permit WHERE job_id='"+jobs[0]+"'"),"0");
  assert.equal(sql("SELECT count(*) FROM "+ns+".permit WHERE job_id='"+jobs[1]+"' AND NOT claimed"),"1");
  console.log("PASS actual durable expired-claim reconciliation checks injected provider absence, recovers lost committed receipt acknowledgement without retry and rejects changed permit");
  // Even erroneous reissuance of a previously observed job cannot execute.
  seed(jobs[0],attempts[0],subject);assert.equal(as(worker,claim(jobs[0])),"");
  assert.equal(sql("SELECT count(*) FROM information_schema.columns WHERE table_schema='"+ns+"' AND table_name='receipt' AND column_name IN ('subject','account_id','credential','raw')"),"0");
  console.log("PASS independent verifier atomically removes sensitive permit and records minimized observation, holds replay and preserves unrelated job");
 }finally{
  sql("DROP SCHEMA "+ns+" CASCADE; DROP ROLE "+worker+","+verifier+",bfit_provider_attempt_owner");
 }
 }

 // Test-only restore synthetic baseline after independently verified state changes.
 sql("UPDATE bfit_account.identity SET revision=1 WHERE account_id='"+account+"'::uuid; UPDATE bfit_training_candidate.consent SET revision=0,epoch=1 WHERE account_id='"+account+"'::uuid");
}
