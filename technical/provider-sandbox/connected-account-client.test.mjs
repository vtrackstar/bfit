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
