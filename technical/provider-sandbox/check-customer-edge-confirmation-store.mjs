// Actual SQLite storage contract, synthetic inputs only.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createEdgeConfirmationStore} from "./customer-edge-confirmation-store.mjs";
const dir=mkdtempSync(join(tmpdir(),"bfit-edge-confirmation-")),file=join(dir,"fixture.sqlite"),dbs=[];
let now=1000;
function open(capacity=3){
 const db=new DatabaseSync(file);dbs.push(db);
 const storage={sql:{exec(s,...a){return {toArray:()=>db.prepare(s).all(...a)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
 return {db,store:createEdgeConfirmationStore({storage,clock:()=>now,capacity})};
}
const b={sessionRef:"a".repeat(64),subject:"11111111-1111-4111-8111-111111111111",session:"22222222-2222-4222-8222-222222222222",account:"33333333-3333-4333-8333-333333333333",operation:"initial-link",requestDigest:"b".repeat(64)};
try{
 const a=open(),c=open();
 assert.equal(await a.store.issue(b),null);
 let ticket=await a.store.issue(b,{explicit:true});assert(ticket);
 assert(!readFileSync(file).includes(Buffer.from(ticket)));
 const restart=open();assert(await restart.store.consume(ticket,b));assert(!await a.store.consume(ticket,b));
 ticket=await a.store.issue(b,{explicit:true});
 assert(!await c.store.consume(ticket,{...b,requestDigest:"c".repeat(64)}));assert(!await a.store.consume(ticket,b));
 ticket=await a.store.issue(b,{explicit:true,ttl:1});now++;assert(!await c.store.consume(ticket,b));
 ticket=await a.store.issue(b,{explicit:true});assert(await c.store.revokeSession(b.sessionRef));assert(!await a.store.consume(ticket,b));
 ticket=await a.store.issue(b,{explicit:true});
 assert.deepEqual((await Promise.all([a.store.consume(ticket,b),c.store.consume(ticket,b)])).sort(),[false,true]);
 const all=[];for(let i=0;i<3;i++)all.push(await a.store.issue(b,{explicit:true,ttl:2}));
 assert(all.every(Boolean));assert.equal(await c.store.issue(b,{explicit:true}),null);now+=2;
 const fresh=await c.store.issue(b,{explicit:true});assert(fresh);assert(await a.store.consume(fresh,b));
 assert.equal(a.db.prepare("SELECT count(*) n FROM edge_confirmation_v1").get().n,0);
 console.log("BFIT_CUSTOMER_EDGE_CONFIRMATION_PASS; sqlite=true; reopened=true; competing_consumers=true; expiry=true; revoked=true; capacity=true; hosted=false");
}finally{for(const db of dbs)db.close();rmSync(dir,{recursive:true,force:true});}
