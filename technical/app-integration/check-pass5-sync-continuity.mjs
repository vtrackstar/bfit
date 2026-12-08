// Fictional transport regression; no network, real account, or local writes.
import assert from "node:assert/strict";
import {createAccountSyncTransport} from "./account-sync-transport.fixture.mjs";
const key="bfit-first-pushup-v1",other="bfit-first-pullup-v1",hold="bfit-safety-v1:hold:a",attempt="bfit-fixture-5k-attempt",paid="bfit-workout-v1:private";
const row=(k,n)=>[k,JSON.stringify({history:[n]})],one=[row(key,1)],two=[row(key,1),row(other,2)];
function fixture(initial=[],rev=0){
 let rows=structuredClone(initial),revision=rev,status=null,lose=false;const calls=[];
 const transport=createAccountSyncTransport(async(path,opt)=>{
  calls.push({path,method:opt.method});const body=opt.body?JSON.parse(opt.body):null;
  let data;
  if(path.endsWith("/context"))data={subject:"fixture-owner",csrf:"a".repeat(64),scope:"b".repeat(64),snapshotAvailable:true};
  else if(path.endsWith("/control"))data={state:"not-paused",revision:0,pending:null,deleted:false,localRecordsChanged:false};
  else if(path.endsWith("/receipt"))data={status:body.operation==="reserve"?"reserved":"already-committed"};
  else if(body){revision++;rows=body.rows;if(lose)throw Error("response lost");data={status:"fictional_snapshot_committed",revision};}
  else data=status?{status,revision,payload:rows}:revision?{status:"fictional_snapshot",revision,payload:rows}:{status:"no_snapshot"};
  return {ok:true,json:async()=>({...data,environment:"synthetic",production_enabled:false})};
 });
 return {transport,calls,replace(next,v){rows=structuredClone(next);revision=v},setStatus(v){status=v},lose(){lose=true},get rows(){return rows}};
}
let checks=0;const t=async(name,f)=>{await f();checks++;console.log(name)};
const connect=async f=>assert.equal((await f.transport.connect()).status,"connected-fixture");
const save=async(f,rows,intent)=>{const p=await f.transport.prepare(rows,intent);assert.equal(p.status,"consent-preview");return f.transport.confirm({...p,explicit:true})};
const held=async(f,rows,intent="fixture-held")=>{const before=f.calls.filter(x=>x.method==="POST").length,original=structuredClone(f.rows);assert.equal((await f.transport.prepare(rows,intent)).status,"review-required");assert.equal(f.calls.filter(x=>x.method==="POST").length,before);assert.deepEqual(f.rows,original)};
await t("existing remote record without trusted baseline held",async()=>{const f=fixture(one,1);await connect(f);await held(f,two)});
await t("matching remote bytes no-op independent of enumeration order",async()=>{const f=fixture(two,1);await connect(f);assert.equal((await f.transport.prepare([...two].reverse(),"fixture-same")).status,"unchanged");assert.equal(f.calls.filter(x=>x.method==="POST").length,0)});
await t("first consented save then disjoint addition",async()=>{const f=fixture();await connect(f);assert.equal((await save(f,one,"fixture-one")).status,"fictional-synchronized");assert.equal((await save(f,two,"fixture-two")).status,"fictional-synchronized")});
await t("missing confirmed record held",async()=>{const f=fixture();await connect(f);await save(f,two,"fixture-one");await held(f,one)});
await t("changed remote revision held",async()=>{const f=fixture();await connect(f);await save(f,one,"fixture-one");f.replace(two,2);await held(f,[row(key,3)])});
await t("changed remote bytes with same revision held",async()=>{const f=fixture();await connect(f);await save(f,one,"fixture-one");f.replace([row(key,9)],1);await held(f,two)});
await t("remote reset not inferred as fresh",async()=>{const f=fixture();await connect(f);await save(f,one,"fixture-one");f.replace([],0);await held(f,two)});
await t("ambiguous server status held",async()=>{const f=fixture(one,1);await connect(f);f.setStatus("unexpected");await held(f,two)});
await t("safety divergence held before any POST",async()=>{const f=fixture();await connect(f);await held(f,[...one,row(hold,1)])});
await t("active attempt divergence held before any POST",async()=>{const f=fixture();await connect(f);await held(f,[...one,row(attempt,1)])});
await t("private paid key outside free sync scope",async()=>{const f=fixture();await connect(f);await held(f,[...one,row(paid,1)])});
await t("lost response recovery never creates a new baseline",async()=>{const f=fixture();await connect(f);f.lose();assert.equal((await save(f,one,"fixture-one")).status,"review-required");assert.equal((await f.transport.recover()).status,"already-committed");await held(f,two)});
await t("reconnect cannot silently trust previously seen snapshot",async()=>{const f=fixture();await connect(f);await save(f,one,"fixture-one");assert.equal(f.transport.reset(),true);await connect(f);await held(f,two)});
console.log(JSON.stringify({checks,scope:"fictional free record transport; no private plan storage or automatic merge",releaseAdmission:false}));
