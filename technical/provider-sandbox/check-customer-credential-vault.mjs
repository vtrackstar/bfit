// Actual persistent SQLite + WebCrypto with fictional tokens, no network.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createCustomerCredentialVault} from "./customer-credential-vault-candidate.mjs";
import {createCustomerRenewal} from "./customer-session-renewal-candidate.mjs";
import {createCustomerSessionResolver} from "./customer-session-resolver-candidate.mjs";
const dir=mkdtempSync(join(tmpdir(),"bfit-customer-vault-")),file=join(dir,"fixture.sqlite"),dbs=[];
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const wrong=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const base="https://plymigufepnnlzgybpuh.supabase.co",start=1797010000;
let now=start,n=0;
const ok=v=>{assert(v);n++;};
function storage(){
 const db=new DatabaseSync(file);dbs.push(db);
 return {db,adapter:{sql:{exec(q,...a){return {toArray:()=>db.prepare(q).all(...a)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}}};
}
function open(k=key,capacity=12){
 const {db,adapter}=storage();
 return {db,v:createCustomerCredentialVault({storage:adapter,key:k,capacity,clock:()=>now})};
}
const id=i=>String(i).repeat(8)+"-"+String(i).repeat(4)+"-4"+String(i).repeat(3)+"-8"+String(i).repeat(3)+"-"+String(i).repeat(12);
const b={ref:"a".repeat(64),account:id(1),subject:id(2),session:id(3),generation:0,issuedAt:start,expiresAt:start+600,localUntil:start+1800};
const initial="fixture-refresh-initial-only",rotated="fixture-refresh-rotated-only";
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const bearer=(binding)=>"Bearer "+enc({alg:"ES256"})+"."+enc({sub:binding.subject,session_id:binding.session,iss:base+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:binding.issuedAt,exp:binding.expiresAt})+".fixture";
const entry=(binding,refreshToken=initial)=>({binding,authorization:bearer(binding),refreshToken});
const newBinding=(b,t=now)=>({...b,generation:b.generation+1,issuedAt:t,expiresAt:t+600});
try{
 const a=open(),c=open();
 ok(await a.v.create(entry(b)));ok(!await c.v.create(entry(b)));
 ok(!await c.v.create(entry({...b,ref:"b".repeat(64)})));
 ok((await c.v.get(b.ref)).authorization===bearer(b));
 const row=a.db.prepare("SELECT nonce,ciphertext FROM customer_credential").get();
 ok(row.nonce.length===12);ok(!Buffer.from(row.ciphertext).includes(Buffer.from(initial)));
 ok(!readFileSync(file).includes(Buffer.from(initial)));ok(!readFileSync(file).includes(Buffer.from(bearer(b))));
 const bad=open(wrong);ok(await bad.v.get(b.ref)===null);
 a.db.prepare("UPDATE customer_credential SET expiresAt=expiresAt+1").run();ok(await c.v.get(b.ref)===null);
 a.db.prepare("UPDATE customer_credential SET expiresAt=expiresAt-1").run();ok((await c.v.get(b.ref)).authorization===bearer(b));
 now=start+250;
 let exchanges=0,checks=0;
 const renewal=v=>createCustomerRenewal({enabled:true,publishableKey:"sb_publishable_fixture-only",vault:v,clock:()=>now,verifyLive:async(binding,p)=>{checks++;assert.equal(binding.subject,b.subject);assert.equal(p.session_id,b.session);return true;},fetcher:async(url,o)=>{
  if(url===base+"/auth/v1/token?grant_type=refresh_token"){exchanges++;assert.deepEqual(JSON.parse(o.body),{refresh_token:initial});return new Response(JSON.stringify({access_token:bearer(newBinding(b)).slice(7),refresh_token:rotated,token_type:"bearer",user:{id:b.subject,email:"fixture@example.invalid"}}),{headers:{"content-type":"application/json"}});}
  assert.equal(url,base+"/auth/v1/user");return new Response(JSON.stringify({id:b.subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
 }});
 const opts={foreground:true,online:true};
 const r=await Promise.all([renewal(a.v)(b,opts),renewal(c.v)(b,opts)]);
 ok(r.map(v=>v.status).sort().join(",")==="renewed,review-required");ok(exchanges===1&&checks===1);
 const next=newBinding(b);const saved=await c.v.get(b.ref);ok(saved.binding.generation===1&&saved.authorization===bearer(next));ok(!Object.hasOwn(saved,"refreshToken"));
 ok(await a.v.reserve(b)===null);ok(!await a.v.retire(b));
 // New adapter on same file sees committed generation; pending reservation
 // cannot be reused after opening another worker, even if old caller died.
 const restart=open();ok((await restart.v.get(b.ref)).binding.generation===1);
 // Direct resolver uses actual encrypted persistent vault, simulated provider,
 // and separate live session fence. Never returns bearer/refresh credentials.
 let live=true,providerCalls=0,liveCalls=0;
 const resolver=v=>createCustomerSessionResolver({enabled:true,vault:v,publishableKey:"sb_publishable_fixture-only",clock:()=>now,verifyLive:async(binding,claims)=>{liveCalls++;return live&&binding.account===b.account&&claims.sub===b.subject&&claims.session_id===b.session;},fetcher:async(url,o)=>{
  providerCalls++;assert.equal(url,base+"/auth/v1/user");assert.equal(o.headers.authorization,bearer(next));
  return new Response(JSON.stringify({id:b.subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
 }});
 ok(await createCustomerSessionResolver()(b.ref)===null);
 const resolve=resolver(restart.v),context=await resolve(b.ref);
 ok(context.account===b.account&&context.claims.sub===b.subject&&Object.keys(context).sort().join(",")==="account,claims");
 ok(Object.keys(context.claims).length===8&&!JSON.stringify(context).includes("fixture-refresh"));
 ok(await resolve("z".repeat(64))===null);
 live=false;ok(await resolve(b.ref)===null);live=true;
 ok(providerCalls===2&&liveCalls===2);
 // Changed binding at the second vault read is rejected, even after a
 // successful upstream check; no login or renewal is inferred.
 let reads=0;
 const unstable={get:async ref=>{const v=await restart.v.get(ref);if(++reads===2)v.binding.generation++;return v;}};
 ok(await resolver(unstable)(b.ref)===null);
 console.log("BFIT_CUSTOMER_SESSION_RESOLVER_PASS; encrypted_vault=true; provider=simulated; live_fence=simulated; hosted=false");
 const reserved=await restart.v.reserve(next);ok(reserved.refreshToken===rotated);
 const restarted=open();ok(await restarted.v.get(b.ref)===null);ok(await restarted.v.reserve(next)===null);
 ok(await restarted.v.revoke(b.ref));ok(!await restart.v.commit(next,entry(newBinding(next,now+1),"fixture-third-refresh-only")));ok(!await restarted.v.create(entry(b)));
 const retired=a.db.prepare("SELECT state,nonce,ciphertext FROM customer_credential WHERE ref=?").get(b.ref);ok(retired.state==="retired"&&retired.nonce===null&&retired.ciphertext===null);
 // Separate customer, explicit logout while a valid renewal is pending.
 const second={...b,ref:"c".repeat(64),account:id(4),subject:id(5),session:id(6),issuedAt:now,expiresAt:now+600};
 ok(await c.v.create(entry(second)));ok(await c.v.reserve(second));now++;
 ok(await a.v.revoke(second.ref));ok(!await c.v.commit(second,entry(newBinding(second),rotated)));ok(await c.v.get(second.ref)===null);
 // Capacity gate counts tombstones; no silent pruning or old ref reuse.
 const limited=open(key,2),third={...second,ref:"d".repeat(64),session:id(7),issuedAt:now,expiresAt:now+600};
 ok(!await limited.v.create(entry(third)));
 ok(await a.v.create(entry(third)));now=third.localUntil;ok(await c.v.get(third.ref)===null);ok(await c.v.reserve(third)===null);
 console.log("BFIT_CUSTOMER_CREDENTIAL_VAULT_PASS; assertions="+n+"; sqlite=true; aes_gcm=true; integrated_renewal=true; provider=simulated; hosted=false; releaseAdmission=false");
}finally{for(const db of dbs)db.close();rmSync(dir,{recursive:true,force:true});}
