// Contract qualification for the actual QA endpoint connector. No network,
// credentials or hosted mutations; all fetch responses are fictional.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildFictionalExport} from "../provider-sandbox/attended-qa-fictional-export.fixture.mjs";
import {createQaReviewProvider} from "./account-review-qa-provider.mjs";
const plan=JSON.parse(readFileSync("technical/provider-sandbox/attended-qa-fictional-plan.json","utf8"));
const {exportResponse,trusted}=await buildFictionalExport(plan);
const BASE="https://plymigufepnnlzgybpuh.supabase.co",now=1796990000000,session="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const binding={providerRef:"1".repeat(64),account:trusted.account,subject:trusted.subject,session,expiresAtMs:now+60000};
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const authorization="Bearer "+enc({alg:"ES256"})+"."+enc({iss:BASE+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub:binding.subject,session_id:session,iat:Math.floor(now/1000)-10,exp:Math.floor(now/1000)+600})+".fictional";
const original={authorization,account:binding.account,subject:binding.subject,session};
let entry=original,active=true,enabled=true,tamper=false,failLogout=false,requests=[],n=0;
const ok=v=>{assert(v);n++;};
const vault={async get(ref){return ref===binding.providerRef?entry:null;},async consume(ref){if(ref!==binding.providerRef)return null;const old=entry;entry=null;return old;}};
const json=x=>new Response(JSON.stringify(x),{headers:{"content-type":"application/json"}});
const inventory={account:binding.account,subject:binding.subject,session,identityRevision:1,consentRevision:2,consentEpoch:2,head:trusted.head,anchors:exportResponse.export.anchors,events:exportResponse.export.events,releaseAdmission:false};
async function fetcher(url,opts){
 assert.equal(opts.headers.authorization,authorization);assert.equal(opts.redirect,"error");
 assert(url.startsWith(BASE+"/"));const path=url.slice(BASE.length);requests.push(path);
 switch(path){
 case "/auth/v1/user":return json({id:binding.subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-12-01T00:00:00Z"});
 case "/rest/v1/rpc/bfit_qa_session_active":return json(active);
 case "/rest/v1/rpc/bfit_account_control":return json({status:"account-state",lifecycle:"active",identityRevision:1,consentRevision:2,epoch:2,enabled,uploadAuthorized:false,releaseAdmission:false});
 case "/rest/v1/rpc/bfit_fixture_mixed_inventory":return json({status:"qa-inventory",...inventory,...(tamper?{head:{...trusted.head,digest:"0".repeat(64)}}:{})});
 case "/rest/v1/rpc/bfit_fixture_mixed_export":return json({status:"qa-training-export",...inventory,completeAccountExport:false});
 case "/auth/v1/logout?scope=local":if(failLogout)return new Response(null,{status:503});active=false;return new Response(null,{status:204});
 default:throw Error("unexpected path");
 }
}
const provider=createQaReviewProvider({publishableKey:"sb_publishable_fixture_only",qaAccount:binding.account,qaSubject:binding.subject,vault,fetcher,clock:()=>now});
let c=await provider.resolveContext(binding);ok(c!==null);ok(c.head.digest===trusted.head.digest);ok(c.validUntilMs===now+30000);ok(!JSON.stringify(c).includes(authorization));
const packet=await provider.loadVerifiedExport(binding,c);ok(packet.export.head.digest===c.head.digest);
const count=requests.length;
ok(await provider.resolveContext({...binding,account:"dddddddd-dddd-4ddd-8ddd-dddddddddddd"})===null);
ok(await provider.resolveContext({...binding,expiresAtMs:now})===null);ok(requests.length===count);
entry={...original,session:"dddddddd-dddd-4ddd-8ddd-dddddddddddd"};ok(await provider.resolveContext(binding)===null);ok(requests.length===count);
entry=original;active=false;ok(await provider.resolveContext(binding)===null);active=true;
enabled=false;ok(await provider.resolveContext(binding)===null);enabled=true;
tamper=true;ok(await provider.resolveContext(binding)===null);tamper=false;
await assert.rejects(()=>provider.loadVerifiedExport(binding,{...c,head:{...c.head,digest:"0".repeat(64)}}));n++;
ok(await provider.revoke(binding));ok(!active&&entry===null);ok(await provider.resolveContext(binding)===null);
const after=requests.length;ok(!await provider.revoke(binding));ok(requests.length===after);
entry=original;active=true;failLogout=true;ok(!await provider.revoke(binding));ok(entry===null);ok(active);
ok(requests.filter(x=>x==="/auth/v1/logout?scope=local").length===2);
console.log("BFIT_QA_PROVIDER_CONNECTOR_PASS; assertions="+n+"; real_endpoint_contract=true; fictional_responses=true; hosted=false");
