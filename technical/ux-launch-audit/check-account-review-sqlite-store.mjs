// Real file-backed SQLite qualification; not a deployed Cloudflare object.
// The adapter implements the documented SQL cursor and synchronous transaction
// contract using the Node 22 builtin SQLite API. No third-party dependencies.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createSqliteAccountReviewStore} from "./account-review-sqlite-store.mjs";
import {createAccountReviewSession} from "./account-review-session-candidate.mjs";
const directory=mkdtempSync(join(tmpdir(),"bfit-session-store-")),file=join(directory,"fixture.sqlite");
let now=1796990000000,db;
const binding={providerRef:"1".repeat(64),account:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",subject:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",session:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",expiresAtMs:now+60000};
const key="a".repeat(64),other="b".repeat(64),third="c".repeat(64);
const distinct={...binding,providerRef:"2".repeat(64),session:"dddddddd-dddd-4ddd-8ddd-dddddddddddd"},thirdBinding={...binding,providerRef:"3".repeat(64),session:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"};
let n=0;const ok=v=>{assert(v);n++;};
function adapter(database){
 return {sql:{exec(q,...args){const s=database.prepare(q);return {toArray:()=>s.all(...args)};}},transactionSync(f){database.exec("BEGIN IMMEDIATE");try{const result=f();database.exec("COMMIT");return result;}catch(e){database.exec("ROLLBACK");throw e;}}};
}
function open(){
 db=new DatabaseSync(file);return createSqliteAccountReviewStore({storage:adapter(db),clock:()=>now,capacity:2});
}
try{
 let store=open();
 ok(await store.create(key,binding));
 ok(!await store.create(key,{...binding,providerRef:"2".repeat(64)}));
 ok((await store.get(key)).providerRef===binding.providerRef);
 ok(!await store.create("invalid",binding));
 ok(!await store.create(other,{...binding,credential:"never persist"}));
 ok(!await store.create(other,{...binding,expiresAtMs:now+300001}));
 db.close();store=open(); // survive a real process-storage reopen
 ok(JSON.stringify(await store.get(key))===JSON.stringify(binding));
 ok(!await store.create(other,binding));
 ok(!await store.create(other,{...distinct,providerRef:binding.providerRef}));
 ok(!await store.create(other,{...distinct,session:binding.session}));
 ok(await store.create(other,distinct));
 ok(!await store.create(third,thirdBinding));
 const result=await Promise.all([store.consume(key),store.consume(key),store.consume(key)]);
 ok(result.filter(Boolean).length===1);ok(await store.get(key)===null);
 ok(await store.create(third,thirdBinding));
 now+=60001;
 ok(await store.get(other)===null);ok(await store.consume(other)===null);
 ok(await store.prune()===1);ok(await store.prune()===0);
 ok(!await store.create(key,binding));
 const fresh={...binding,expiresAtMs:now+60000};
 let revoked=0;
 const provider={async resolveContext(b){return {account:b.account,subject:b.subject,session:b.session,head:null,checkedAtMs:now,validUntilMs:b.expiresAtMs,releaseAdmission:false};},async loadVerifiedExport(){throw Error("unused");},async revoke(){revoked++;return true;}};
 const flow={async start(){},async signIn(){}};
 let service=createAccountReviewSession({store,provider,flow,clock:()=>now});
 const request=cookie=>new Request("https://review.example/bfit/account/context",{headers:cookie?{cookie}:{}});
 const set=await service.issue(request(),fresh);
 ok(typeof set==="string"&&set.includes("HttpOnly")&&set.includes("Secure"));
 const cookie=set.split(";")[0],raw=cookie.split("=")[1];
 ok(db.prepare("SELECT count(*) n FROM review_binding WHERE handle_digest=?").get(raw).n===0);
 db.close();store=open();service=createAccountReviewSession({store,provider,flow,clock:()=>now});
 ok((await service.session.resolveContext(request(cookie))).account===fresh.account);
 const logouts=await Promise.all([service.session.signOut(request(cookie)),service.session.signOut(request(cookie))]);
 ok(logouts.filter(r=>r.status===200).length===1);ok(revoked===1);
 ok(await service.session.resolveContext(request(cookie))===null);
 ok(db.prepare("SELECT count(*) n FROM review_binding").get().n===0);
 console.log("BFIT_PERSISTENT_REVIEW_BINDINGS_PASS; assertions="+n+"; real_sqlite=true; reopen=true; provider_fixture=true; hosted=false");
}finally{try{db?.close();}catch{}rmSync(directory,{recursive:true,force:true});}
