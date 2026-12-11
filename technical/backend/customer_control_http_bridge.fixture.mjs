// Rollback-only test bridge, not a server or production IPC interface.
// One fictional bearer request; the Python fixture executes actual PostgreSQL
// through the private executor, then returns its result for HTTP validation.
import assert from "node:assert/strict";
import {createInterface} from "node:readline";
import {createCustomerControlHttp} from "../provider-sandbox/customer-control-http-candidate.mjs";
assert.equal(process.env.BFIT_CONTROL_BRIDGE_FIXTURE,"1");
const lines=createInterface({input:process.stdin,crlfDelay:Infinity})[Symbol.asyncIterator]();
const get=async()=>{const r=await lines.next();assert(!r.done&&r.value.length<=8192);return JSON.parse(r.value);};
const initial=await get();
const {claims,payload,now}=initial;
assert.equal(claims.iss,"https://plymigufepnnlzgybpuh.supabase.co/auth/v1");
const encode=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const authorization="Bearer "+encode({alg:"ES256"})+"."+encode(claims)+".fictional";
let invoked=0;
const h=createCustomerControlHttp({enabled:true,publishableKey:"sb_publishable_fixture-only",clock:()=>now,
 fetcher:async(u,o)=>{
  assert.equal(u,claims.iss+"/user");assert.equal(o.headers.authorization,authorization);
  return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fictional"}),{headers:{"content-type":"application/json"}});
 },
 execute:async c=>{
  assert.equal(++invoked,1);
  process.stdout.write(JSON.stringify({kind:"execute",command:c})+"\n");
  return await get();
 }
});
const r=await h(new Request("https://fixture.invalid/private/customer-control",{method:"POST",headers:{"content-type":"application/json",authorization},body:JSON.stringify(payload)}));
process.stdout.write(JSON.stringify({kind:"response",status:r.status,body:await r.json(),invoked,cache:r.headers.get("cache-control")})+"\n");
await lines.return();
