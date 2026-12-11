// Local synthetic credential only; real SQLite and WebCrypto, no network.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createQaCredentialVault} from "./account-review-qa-vault.mjs";
import {createQaReviewProvider} from "./account-review-qa-provider.mjs";
import {buildFictionalExport} from "../provider-sandbox/attended-qa-fictional-export.fixture.mjs";
const root=mkdtempSync(join(tmpdir(),"bfit-qa-vault-")),file=join(root,"fixture.sqlite");
let db,now=1796990000000,n=0;
const ok=v=>{assert(v);n++;};
const account="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",subject="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",session="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const authorization="Bearer "+enc({alg:"ES256"})+"."+enc({iss:BASE+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub:subject,session_id:session,iat:Math.floor(now/1000)-10,exp:Math.floor(now/1000)+600})+".fictional";
const b={authorization,account,subject,session,expiresAtMs:now+60000},ref="1".repeat(64),rival="2".repeat(64);
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),wrong=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
function open(k=key){
 db=new DatabaseSync(file);
 const storage={sql:{exec(q,...args){const s=db.prepare(q);return {toArray:()=>s.all(...args)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const out=fn();db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}}};
 return createQaCredentialVault({storage,key:k,qaAccount:account,qaSubject:subject,clock:()=>now,capacity:2});
}
try{
 let v=open();ok(await v.create(ref,b));
 ok(!await v.create(ref,b));ok(!await v.create(rival,b));
 ok(!await v.create(rival,{...b,subject:account}));ok(!await v.create(rival,{...b,refreshToken:"fictional"}));
 const row=db.prepare("SELECT nonce,ciphertext FROM qa_review_credential").get();
 ok(row.nonce.length===12&&row.ciphertext.length>authorization.length);ok(!Buffer.from(row.ciphertext).includes(Buffer.from(authorization)));
 db.close();ok(!readFileSync(file).includes(Buffer.from(authorization)));v=open();
 ok((await v.get(ref)).authorization===authorization);db.close();v=open(wrong);
 ok(await v.get(ref)===null);db.close();v=open();
 db.prepare("UPDATE qa_review_credential SET expiresAtMs=expiresAtMs+1").run();ok(await v.get(ref)===null);
 db.prepare("UPDATE qa_review_credential SET expiresAtMs=expiresAtMs-1").run();
 ok((await v.get(ref)).authorization===authorization);
 const consumed=await Promise.all([v.consume(ref),v.consume(ref)]);ok(consumed.filter(Boolean).length===1);ok(await v.get(ref)===null);
 ok(await v.create(ref,b));const changed=Uint8Array.from(row.ciphertext);changed[0]^=1;
 db.prepare("UPDATE qa_review_credential SET ciphertext=? WHERE ref=?").run(changed,ref);ok(await v.get(ref)===null);ok(await v.consume(ref)===null);
 ok(await v.create(ref,b));now=b.expiresAtMs;ok(await v.get(ref)===null);ok(await v.prune()===1);ok(await v.prune()===0);
 // Exercise the existing QA provider connector with persistent ciphertext,
 // verified mixed inventory and fictional provider responses.
 now-=60000;ok(await v.create(ref,b));
 const plan=JSON.parse(readFileSync("technical/provider-sandbox/attended-qa-fictional-plan.json","utf8"));
 const {exportResponse,trusted}=await buildFictionalExport(plan);
 let active=true;
 const json=x=>new Response(JSON.stringify(x),{headers:{"content-type":"application/json"}});
 const inv={account,subject,session,identityRevision:1,consentRevision:2,consentEpoch:2,head:trusted.head,anchors:exportResponse.export.anchors,events:exportResponse.export.events,releaseAdmission:false};
 const fetcher=async(url,opt)=>{
  assert.equal(opt.headers.authorization,authorization);assert.equal(opt.redirect,"error");
  switch(url){
   case BASE+"/auth/v1/user":return json({id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-12-01T00:00:00Z"});
   case BASE+"/rest/v1/rpc/bfit_qa_session_active":return json(active);
   case BASE+"/rest/v1/rpc/bfit_account_control":return json({status:"account-state",lifecycle:"active",identityRevision:1,consentRevision:2,epoch:2,enabled:true,uploadAuthorized:false,releaseAdmission:false});
   case BASE+"/rest/v1/rpc/bfit_fixture_mixed_inventory":return json({status:"qa-inventory",...inv});
   case BASE+"/rest/v1/rpc/bfit_fixture_mixed_export":return json({status:"qa-training-export",...inv,completeAccountExport:false});
   case BASE+"/auth/v1/logout?scope=local":active=false;return new Response(null,{status:204});
   default:throw Error("unexpected endpoint");
  }
 };
 const provider=createQaReviewProvider({publishableKey:"sb_publishable_fixture_only",qaAccount:account,qaSubject:subject,vault:v,fetcher,clock:()=>now});
 const binding={providerRef:ref,account,subject,session,expiresAtMs:b.expiresAtMs};
 const c=await provider.resolveContext(binding);ok(c?.head.digest===trusted.head.digest);
 ok((await provider.loadVerifiedExport(binding,c)).export.head.digest===trusted.head.digest);
 ok(await provider.revoke(binding));ok(!active&&await v.get(ref)===null);ok(await provider.resolveContext(binding)===null);
 console.log("BFIT_QA_ENCRYPTED_VAULT_PASS; assertions="+n+"; real_sqlite=true; real_webcrypto=true; provider_fixture=true; hosted=false");
}finally{try{db?.close();}catch{}rmSync(root,{recursive:true,force:true});}
