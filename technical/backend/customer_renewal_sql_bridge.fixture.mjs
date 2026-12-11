// CI-only renewal -> durable encrypted vault -> actual SQL eligibility bridge.
// No provider network, real credentials, or production IPC.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createInterface} from "node:readline";
import {createCustomerCredentialVault} from "../provider-sandbox/customer-credential-vault-candidate.mjs";
import {createCustomerRenewal} from "../provider-sandbox/customer-session-renewal-candidate.mjs";
assert.equal(process.env.BFIT_RENEWAL_BRIDGE_FIXTURE,"1");
const lines=createInterface({input:process.stdin,crlfDelay:Infinity})[Symbol.asyncIterator]();
const get=async()=>{const r=await lines.next();assert(!r.done&&r.value.length<=8192);return JSON.parse(r.value);};
const {binding,claims}=await get();
let now=binding.issuedAt;
const db=new DatabaseSync(":memory:");
const storage={sql:{exec(q,...a){return {toArray:()=>db.prepare(q).all(...a)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const vault=createCustomerCredentialVault({storage,key,clock:()=>now});
const base="https://plymigufepnnlzgybpuh.supabase.co";
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const token=p=>enc({alg:"ES256"})+"."+enc(p)+".fictional";
const old="fixture-renewal-old-token",fresh="fixture-renewal-new-token";
assert(await vault.create({binding,authorization:"Bearer "+token({...claims,iat:binding.issuedAt,exp:binding.expiresAt}),refreshToken:old}));
now=claims.iat;
let calls=0,checks=0;
const renew=createCustomerRenewal({enabled:true,publishableKey:"sb_publishable_fixture-only",vault,clock:()=>now,verifyLive:async(b,p)=>{
 checks++;process.stdout.write(JSON.stringify({kind:"verify",binding:b,claims:p})+"\n");
 return (await get()).eligible===true;
},fetcher:async(url,o)=>{
 if(url===base+"/auth/v1/token?grant_type=refresh_token"){
  calls++;assert.deepEqual(JSON.parse(o.body),{refresh_token:old});
  return new Response(JSON.stringify({access_token:token(claims),refresh_token:fresh,token_type:"bearer",user:{id:claims.sub,email:"fixture@example.invalid"}}),{headers:{"content-type":"application/json"}});
 }
 assert.equal(url,base+"/auth/v1/user");
 return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
}});
const result=await renew(binding,{foreground:true,online:true});
const row=db.prepare("SELECT state,generation FROM customer_credential").get();
process.stdout.write(JSON.stringify({kind:"result",result,calls,checks,state:row.state,generation:row.generation})+"\n");
db.close();await lines.return();
