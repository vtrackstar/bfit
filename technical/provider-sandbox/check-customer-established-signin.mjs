// Synthetic provider, actual encrypted SQLite vault. No real account creation.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createEstablishedSignIn} from "./customer-established-signin-candidate.mjs";
import {createCustomerCredentialVault} from "./customer-credential-vault-candidate.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
const db=new DatabaseSync(":memory:");
const storage={sql:{exec(s,...a){return {toArray:()=>db.prepare(s).all(...a)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
const now=1797010000000,t=now/1000,subject="11111111-1111-4111-8111-111111111111",session="22222222-2222-4222-8222-222222222222",account="33333333-3333-4333-8333-333333333333";
const claims={sub:subject,session_id:session,iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:t-1,exp:t+240};
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url"),access=enc({alg:"ES256"})+"."+enc(claims)+".fictional";
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),vault=createCustomerCredentialVault({storage,key,clock:()=>t});
let flow=true,found=account,live=true,calls=0;
const input={code:"44444444-4444-4444-8444-444444444444",flowRef:"a".repeat(64),browserProof:"b".repeat(64)};
const signin=createEstablishedSignIn({enabled:true,publishableKey:"sb_publishable_fixture-only",vault,clock:()=>now,accountForSubject:async c=>{assert.deepEqual(c,claims);return found;},verifyLive:async(b,c)=>{assert.equal(b.account,account);assert.deepEqual(c,claims);return live;},consumeFlow:async(f,b)=>{if(!flow||f!==input.flowRef||b!==input.browserProof)return null;flow=false;return {kind:"established-sign-in",verifier:"v".repeat(64),expiresAtMs:now+60000};},fetcher:async(url,o)=>{
 calls++;
 if(url.endsWith("?grant_type=pkce")){assert.equal(o.method,"POST");assert.deepEqual(JSON.parse(o.body),{auth_code:input.code,code_verifier:"v".repeat(64)});return new Response(JSON.stringify({access_token:access,refresh_token:"fictional-refresh-token-only",token_type:"bearer",user:{id:subject}}),{headers:{"content-type":"application/json"}});}
 assert.equal(url,claims.iss+"/user");assert.equal(o.headers.authorization,"Bearer "+access);
 return new Response(JSON.stringify({id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
}});
try{
 assert.equal(await createEstablishedSignIn()(input),null);
 assert.equal(await signin({...input,account}),null);assert.equal(calls,0);
 assert.equal(await signin({...input,browserProof:"c".repeat(64)}),null);assert.equal(calls,0);
 found=null;assert.equal(await signin(input),null);assert.equal(calls,2);
 assert.equal(db.prepare("SELECT count(*) n FROM customer_credential").get().n,0);
 found=account;flow=true;live=false;assert.equal(await signin(input),null);
 flow=true;live=true;const r=await signin(input);assert(r);
 assert.deepEqual(Object.keys(r).sort(),["cookie","releaseAdmission"]);assert.equal(r.releaseAdmission,false);
 const token=r.cookie.split(";")[0].split("=")[1],ref=await sha(token);
 assert.match(r.cookie,/; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
 const saved=await vault.get(ref);assert.equal(saved.binding.account,account);assert.equal(saved.authorization,"Bearer "+access);
 const n=calls;assert.equal(await signin(input),null);assert.equal(calls,n);
 assert.equal(await vault.revoke(ref),true);assert.equal(await vault.get(ref),null);
 console.log("BFIT_CUSTOMER_ESTABLISHED_SIGNIN_PASS; provider=simulated; vault=sqlite; unknown_account_held=true; one_use_flow=simulated; hosted=false");
}finally{db.close();}
