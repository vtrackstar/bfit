// Disposable real Auth + actual restricted state and control connections.
// No synthetic BFIT account, no browser-facing route, no live driver or secrets.
import assert from "node:assert/strict";
import {qualifyInitialHistoryInventory} from "./real-initial-history-inventory.test.mjs";
import {qualifyConsentTransaction} from "./real-consent-transaction.test.mjs";
import {execFileSync} from "node:child_process";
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
export async function qualifyRealConnected({account,subject,otherSubject,issuer,publishableKey,fetcher,beginEmail,revokeProvider}){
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
 // Test-only restore synthetic baseline after independently verified state changes.
 sql("UPDATE bfit_account.identity SET revision=1 WHERE account_id='"+account+"'::uuid; UPDATE bfit_training_candidate.consent SET revision=0,epoch=1 WHERE account_id='"+account+"'::uuid");
}
