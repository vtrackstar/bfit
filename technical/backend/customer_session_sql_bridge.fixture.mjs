// CI-only established account resolver -> encrypted vault -> live SQL fence.
// No provider network, credentials, public route or production IPC.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createInterface} from "node:readline";
import {createCustomerCredentialVault} from "../provider-sandbox/customer-credential-vault-candidate.mjs";
import {createCustomerSessionResolver} from "../provider-sandbox/customer-session-resolver-candidate.mjs";
assert.equal(process.env.BFIT_SESSION_BRIDGE_FIXTURE,"1");
const lines=createInterface({input:process.stdin,crlfDelay:Infinity})[Symbol.asyncIterator]();
const get=async()=>{const r=await lines.next();assert(!r.done&&r.value.length<=8192);return JSON.parse(r.value);};
const {binding,claims}=await get();
const now=claims.iat+1;
const db=new DatabaseSync(":memory:");
const storage={sql:{exec(q,...a){return {toArray:()=>db.prepare(q).all(...a)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const vault=createCustomerCredentialVault({storage,key,clock:()=>now});
const base="https://plymigufepnnlzgybpuh.supabase.co";
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const authorization="Bearer "+enc({alg:"ES256"})+"."+enc(claims)+".fictional";
assert(await vault.create({binding,authorization,refreshToken:"fixture-established-only-token"}));
let calls=0,checks=0;
const resolve=createCustomerSessionResolver({enabled:true,vault,publishableKey:"sb_publishable_fixture-only",clock:()=>now,verifyLive:async(b,c)=>{
 checks++;process.stdout.write(JSON.stringify({kind:"verify",binding:b,claims:c})+"\n");
 return (await get()).eligible===true;
},fetcher:async(url,o)=>{
 calls++;assert.equal(url,base+"/auth/v1/user");assert.equal(o.headers.authorization,authorization);
 return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
}});
const context=await resolve(binding.ref);
process.stdout.write(JSON.stringify({kind:"result",context,calls,checks})+"\n");
db.close();await lines.return();
