import {test} from "node:test";
import assert from "node:assert/strict";
import {providerAuth} from "./provider-auth-http.mjs";
const now=1700000000,sub="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const claims={iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub,session_id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",iat:now-1,exp:now+300};
const user={id:sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"2025-01-01T00:00:00Z"};
const key="sb_publishable_fictional_fixture";
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const token=(p=claims,h={alg:"ES256"})=>enc(h)+"."+enc(p)+".fixture";
const req=(t=token(),options={})=>new Request("https://fixture.invalid/auth",{method:"POST",headers:{authorization:"Bearer "+t},...options});
const response=(u=user)=>Response.json(u);
function fixture({upstream=()=>response(),clock=()=>now,publishableKey=key}={}){
 const calls=[];
 const run=providerAuth({publishableKey,clock,fetcher:async(url,opts)=>{calls.push([url,opts]);return upstream();}});
 return {run,calls};
}
async function check(r,status,ok=false){
 assert.equal(r.status,status);assert.equal(r.headers.get("cache-control"),"no-store");
 assert.deepEqual(await r.json(),{authenticationVerified:ok,sessionRevocationVerified:false,releaseAdmission:false,trainingWrites:false});
}
test("fixed provider destination and minimal verified result",async()=>{
 const f=fixture();await check(await f.run(req()),200,true);
 assert.equal(f.calls.length,1);const [url,o]=f.calls[0];
 assert.equal(url,claims.iss+"/user");assert.equal(o.method,"GET");assert.equal(o.redirect,"error");assert.equal(o.headers.apikey,key);assert.equal(o.headers.authorization,"Bearer "+token());
});
test("invalid claims and alternate issuer never contact provider",async()=>{
 const f=fixture();
 for(const p of [{...claims,iss:"https://evil.invalid"},{...claims,aud:"anon"},{...claims,role:"service_role"},{...claims,is_anonymous:true},{...claims,sub:"invalid"},{...claims,session_id:"invalid"},{...claims,iat:now-301},{...claims,iat:now+1},{...claims,exp:now},{...claims,exp:now+3600},{...claims,nbf:now}]){
 await check(await f.run(req(token(p))),401);}
 for(const h of [{alg:"none"},{alg:"HS256"},{alg:"ES256",jku:"https://evil.invalid"}])await check(await f.run(req(token(claims,h))),401);
 assert.equal(f.calls.length,0);
});
test("provider denial never treated as authentication",async()=>{
 for(const code of [401,403,429,500])await check(await fixture({upstream:()=>new Response(null,{status:code})}).run(req()),code<429?401:503);
});
test("provider identity mismatch and unverified user denied",async()=>{
 for(const u of [{...user,id:claims.session_id},{...user,is_anonymous:true},{...user,role:"anon"},{...user,email_confirmed_at:null}])await check(await fixture({upstream:()=>response(u)}).run(req()),401);
});
test("invalid key, method, body and cross-origin requests blocked",async()=>{
 const f=fixture();await check(await f.run(req(token(),{method:"GET"})),405);
 await check(await f.run(req(token(),{body:"{}"})),400);
 await check(await f.run(req(token(),{headers:{authorization:"Bearer "+token(),origin:"https://evil.invalid"}})),400);
 assert.equal(f.calls.length,0);
 await check(await fixture({publishableKey:"sb_secret_fixture"}).run(req()),503);
});
test("provider malformed, oversized, or failed response fails closed",async()=>{
 for(const upstream of [()=>new Response("not json"),()=>response({...user,oversized:"x".repeat(33000)}),()=>{throw Error("private fixture");}])await check(await fixture({upstream}).run(req()),503);
});
test("expiry during provider request denied",async()=>{
 let n=0;const f=fixture({clock:()=>n++===0?now:claims.exp});await check(await f.run(req()),401);
});

test("hosted empty stream accepted; declared or actual payload denied",async()=>{
 const f=fixture();
 await check(await f.run(req(token(),{body:""})),200,true); // Node normalizes an empty string to EOF
 const empty=new ReadableStream({start(c){c.close();}});
 await check(await f.run(req(token(),{body:empty,duplex:"half",headers:{authorization:"Bearer "+token(),"content-length":"0"}})),200,true);
 await check(await f.run(req(token(),{body:"x",headers:{authorization:"Bearer "+token(),"content-length":"0"}})),400);
 await check(await f.run(req(token(),{headers:{authorization:"Bearer "+token(),"content-length":"1"}})),400);
 assert.equal(f.calls.length,2);
});
