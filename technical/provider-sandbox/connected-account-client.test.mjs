import assert from "node:assert/strict";
import {createConnectedAccountClient} from "./connected-account-client.mjs";
const calls=[];
const client=createConnectedAccountClient(async(url,opts)=>{
 calls.push({url,opts});
 if(url.endsWith("start"))return new Response(null,{status:202});
 if(url.endsWith("logout"))return new Response(null,{status:204});
 return new Response(JSON.stringify({status:"account-state",account:"12345678-1234-1234-1234-123456789abc",lifecycle:"active",enabled:false,releaseAdmission:false}),{headers:{"content-type":"application/json"}});
});
assert.equal((await client.start("owner@example.com",true)).status,"check-email");
assert.equal(JSON.parse(calls[0].opts.body).kind,"first-enrollment");
assert.equal((await client.status()).status,"account-state");
assert.equal((await client.logout()).status,"signed-out");
assert(calls.every(x=>x.opts.credentials==="same-origin"&&x.opts.cache==="no-store"&&!x.opts.headers?.authorization));
const unavailable=createConnectedAccountClient(async()=>new Response(null,{status:503}));
assert.equal((await unavailable.status()).status,"unavailable");
assert.equal((await unavailable.logout()).status,"logout-unconfirmed");
console.log("Account transport contract passed; simulated responses only.");

const before={status:"account-state",account:"12345678-1234-1234-1234-123456789abc",lifecycle:"active",enabled:false,identityRevision:1,consentRevision:0,epoch:1,releaseAdmission:false};
const after={...before,enabled:true,identityRevision:2,consentRevision:1,epoch:2};
const seen=[];
const consentClient=createConnectedAccountClient(async(url,opts)=>{
 seen.push(url);
 const response=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json"}});
 if(url.endsWith("confirm-control")){assert.deepEqual(JSON.parse(opts.body),{operation:"enable-sync",account:before.account,identityRevision:1,consentRevision:0,epoch:1,explicit:true});return response({status:"confirmation-ready",confirmation:"a".repeat(64),releaseAdmission:false});}
 if(url.endsWith("customer-service")){assert.equal(JSON.parse(opts.body).confirmation,"a".repeat(64));return response({...after,status:"control-applied"});}
 assert(url.endsWith("status"));return response(after);
});
assert.equal((await consentClient.change("enable-sync",before,false)).status,"unavailable");
assert.equal(seen.length,0);
assert.deepEqual(await consentClient.change("enable-sync",before,true),after);
assert.equal(seen.length,3);
assert.equal((await unavailable.change("enable-sync",before,true)).status,"unavailable");
console.log("Explicit consent and server readback contract passed; simulated responses only.");
