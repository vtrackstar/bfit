import assert from "node:assert/strict";
import {createAccountSyncTransport} from "./account-sync-transport.fixture.mjs";
const requests=[];let revision=0,rows=[],receipt="receipt-unknown",interrupt=false,wrongReadback=false;
const fetcher=async(path,opt)=>{
 requests.push({path,opt});const b=opt.body?JSON.parse(opt.body):null;
 let data;
 if(path.endsWith("/context"))data={subject:"fixture-owner",csrf:"a".repeat(64),scope:"b".repeat(64),snapshotAvailable:true};
 else if(path.endsWith("/control"))data={state:"not-paused",revision:0,pending:null,deleted:false,localRecordsChanged:false};
 else if(path.endsWith("/receipt")){if(b.operation==="reserve")receipt="reserved";if(b.operation==="abandon")receipt="abandoned";data={status:receipt};}
 else if(b){revision++;rows=b.rows;receipt="already-committed";if(interrupt)throw Error("Lost reply");data={status:"fictional_snapshot_committed",revision};}
 else data=revision?{status:"fictional_snapshot",revision,payload:wrongReadback?[["bfit-first-pushup-v1",'{"history":[999]}']]:rows}:{status:"no_snapshot"};
 return {ok:true,json:async()=>({...data,environment:"synthetic",production_enabled:false})};
};
const c=createAccountSyncTransport(fetcher),first=[["bfit-first-pushup-v1",'{"history":[1]}']];
assert.equal(requests.length,0);
assert.equal((await c.connect()).status,"connected-fixture");
let p=await c.prepare(first,"fixture-intent-a");assert.equal(p.status,"consent-preview");
assert.equal(requests.length,3);assert.equal((await c.confirm({...p,explicit:false})).status,"review-required");assert.equal(requests.length,3);
assert.equal((await c.confirm({...p,explicit:true})).status,"fictional-synchronized");assert.equal(revision,1);
assert.equal((await c.prepare(first,"fixture-intent-b")).status,"unchanged");assert.equal(revision,1);
p=await c.prepare([["bfit-first-pushup-v1",'{"history":[1,2]}']],"fixture-intent-c");interrupt=true;
assert.equal((await c.confirm({...p,explicit:true})).status,"review-required");
wrongReadback=true;
assert.equal((await c.recover()).status,"review-required");assert.equal(c.reset(),false);assert.equal(revision,2);
wrongReadback=false;
assert.equal((await c.recover()).status,"already-committed");assert.equal(revision,2);
assert.equal(requests.filter(r=>r.path.endsWith("/snapshot")&&r.opt.method==="POST").length,2);
c.reset();assert.equal((await c.prepare(first,"fixture-intent-d")).status,"review-required");
console.log(JSON.stringify({scope:"isolated transport with mock HTTP responses; no actual service",checks:16,releaseAdmission:false}));

let privacyCalls=[],serverState="not-paused",serverRevision=0,lost=true;
const privacyClient=createAccountSyncTransport(async(path,opt)=>{
 privacyCalls.push({path,method:opt.method});
 let data;
 if(path.endsWith("/context"))data={subject:"fixture-owner",csrf:"a".repeat(64),scope:"b".repeat(64),snapshotAvailable:true};
 else if(path.endsWith("/control")){
  if(opt.method==="POST"){serverState="paused";serverRevision++;if(lost){lost=false;throw Error("Lost reply");}}
  data={state:serverState,revision:serverRevision,pending:null,deleted:false,localRecordsChanged:false};
 }else throw Error("Unexpected request");
 return {ok:true,json:async()=>({...data,environment:"synthetic",production_enabled:false})};
});
assert.equal((await privacyClient.connect()).status,"connected-fixture");
assert.equal((await privacyClient.privacy("pause",true)).status,"review-required");
const before=privacyCalls.length;
assert.equal((await privacyClient.prepare(first,"fixture-intent-e")).status,"review-required");
assert.equal((await privacyClient.privacy("request-deletion",true)).status,"review-required");
assert.equal(privacyClient.reset(),false);
assert.equal(privacyCalls.length,before);
assert.equal((await privacyClient.reconcilePrivacy()).control,"paused");
assert.equal(privacyCalls.at(-1).method,"GET");
assert.equal((await privacyClient.prepare(first,"fixture-intent-f")).status,"review-required");
assert.equal(privacyClient.reset(),true);
console.log(JSON.stringify({checks:10,scope:"lost privacy response read-only reconciliation",releaseAdmission:false}));
