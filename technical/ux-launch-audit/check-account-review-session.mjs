// Local-only qualification of opaque session boundary with synthetic provider.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildFictionalExport} from "../provider-sandbox/attended-qa-fictional-export.fixture.mjs";
import {createAccountReviewSession} from "./account-review-session-candidate.mjs";
import {createAccountServiceHttp} from "./account-service-http-candidate.mjs";
const plan=JSON.parse(readFileSync("technical/provider-sandbox/attended-qa-fictional-plan.json","utf8"));
const {exportResponse,trusted}=await buildFictionalExport(plan);
const origin="https://bfit-review.example",path="/bfit/account/";
let now=Date.now(),revoked=false,unknown=false,change=false,lookups=0,reads=0,revokes=0;
const binding={providerRef:"1".repeat(64),account:trusted.account,subject:trusted.subject,session:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",expiresAtMs:now+60000};
const rows=new Map(),store={async create(k,v){if(rows.has(k))return false;rows.set(k,structuredClone(v));return true;},async get(k){return structuredClone(rows.get(k)??null);},async consume(k){const v=rows.get(k)??null;rows.delete(k);return structuredClone(v);}};
const provider={
 async resolveContext(b){lookups++;if(revoked||b.providerRef!==binding.providerRef)return null;return {...trusted,session:b.session,checkedAtMs:now,validUntilMs:Math.min(now+30000,b.expiresAtMs),releaseAdmission:false};},
 async loadVerifiedExport(){reads++;if(change)rows.clear();return exportResponse;},
 async revoke(){revokes++;if(unknown)return false;revoked=true;return true;}
};
const flow={async start(){return new Response(null,{status:409});},async signIn(){return new Response(null,{status:409});}};
const boundary=createAccountReviewSession({store,provider,flow,clock:()=>now});
const handler=createAccountServiceHttp({origin,session:boundary.session,clock:()=>now});
const req=(route,body={},cookie="")=>new Request(origin+path+route,{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",...(cookie?{cookie}:{})},body:JSON.stringify(body)});
let n=0;const ok=v=>{assert(v);n++;};
const issue=async()=>{const c=await boundary.issue(req("context"),binding);ok(typeof c==="string"&&c.includes("; Secure; HttpOnly; SameSite=Strict")&&c.includes("; Path=/")&&!c.includes(binding.providerRef));return c.split(";")[0];};
let cookie=await issue();ok(rows.size===1);ok(![...rows.keys()].includes(cookie.split("=")[1]));
ok(await boundary.issue(req("context",{},cookie),binding)===null);
for(const ambiguous of [cookie+"; "+cookie,"__Host-bfit-review=invalid","__Host-bfit-review","x="+"z".repeat(8193)])ok(await boundary.issue(req("context",{},ambiguous),binding)===null);
ok(rows.size===1);
let r=await handler(req("context",{},cookie));ok(r.status===200);ok((await r.json()).context.account===binding.account);
const before=lookups;
for(const bad of ["",cookie+"; "+cookie,"__Host-bfit-review="+"0".repeat(64),"__Host-bfit-review=invalid"]){r=await handler(req("context",{},bad));ok((await r.json()).status==="account-unavailable");}
ok(lookups===before);
r=await handler(req("training-review",{explicit:true},cookie));ok(r.status===200);ok((await r.json()).export.head.digest===trusted.head.digest);ok(reads===1);
change=true;r=await handler(req("training-review",{explicit:true},cookie));ok(r.status===409);ok(rows.size===0);change=false;
cookie=await issue();unknown=true;r=await handler(req("sign-out",{explicit:true},cookie));ok(r.status===409);ok(r.headers.get("set-cookie").includes("Max-Age=0"));ok(rows.size===0);ok(revokes===1);
r=await handler(req("context",{},cookie));ok((await r.json()).status==="account-unavailable");
r=await handler(req("sign-out",{explicit:true},cookie));ok(r.status===409);ok(revokes===1);
cookie=await issue();unknown=false;r=await handler(req("sign-out",{explicit:true},cookie));ok(r.status===200);ok((await r.json()).status==="signed-out");ok(rows.size===0);ok(revokes===2);
revoked=false;cookie=await issue();now=binding.expiresAtMs+1;
r=await handler(req("context",{},cookie));ok((await r.json()).status==="account-unavailable");ok(await boundary.issue(req("context"),binding)===null);
console.log("BFIT_ACCOUNT_SESSION_BOUNDARY_PASS; assertions="+n+"; synthetic_provider=true; durable_store=false; hosted=false");
