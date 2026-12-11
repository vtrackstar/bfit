// CI-only subprocess harness. No network or real credentials.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {encodeCandidate as portableEncode} from "./portable-mixed-codec-candidate.mjs";
import {createHostedMixedWorkoutReview} from "./hosted-mixed-workout-review-candidate.mjs";
assert.equal(process.env.CI,"true");assert.equal(process.env.BFIT_ADVANCED_PG17,"1");
const snapshot=JSON.parse(readFileSync(0,"utf8")),state=JSON.parse(snapshot.stateRaw);
const A="11111111-1111-4111-8111-111111111111",X="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",S="44444444-4444-4444-8444-444444444444",BASE="https://plymigufepnnlzgybpuh.supabase.co",KEY="sb_publishable_fixture_123456789";
assert.equal(snapshot.account,X);assert.equal(snapshot.subject,A);
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const auth="Bearer "+enc({alg:"ES256"})+"."+enc({iss:BASE+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub:A,session_id:S,iat:1000,exp:1300})+".fixture";
const response=x=>new Response(JSON.stringify(x),{headers:{"content-type":"application/json"}});
let enabled=true;
const fetcher=async(url,o)=>{
 assert.equal(o.headers.authorization,auth);
 if(url===BASE+"/auth/v1/user")return response({id:A,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
 if(url.endsWith("/bfit_qa_session_active"))return response(true);
 assert.equal(url,BASE+"/rest/v1/rpc/bfit_account_control");assert.equal(JSON.parse(o.body).p_account,X);
 return response({status:"account-state",lifecycle:"active",identityRevision:1,consentRevision:1,epoch:1,enabled,uploadAuthorized:false,releaseAdmission:false});
};
const loadVerifiedHead=async b=>{
 assert.deepEqual(b,{account:X,subject:A,session:S,identityRevision:1,consentRevision:1,consentEpoch:1});
 return structuredClone(snapshot);
};
const pythonEncode=async input=>JSON.parse(execFileSync("python",["-c","import sys,json; from technical.backend.advanced_shared_provider_head_loader_fixture import candidate_bytes; v=json.load(sys.stdin); print(json.dumps(candidate_bytes(v['stateRaw'],v['commandsRaw'])))"],{input:JSON.stringify(input),encoding:"utf8",timeout:15000}));
const encodeCandidate=async input=>{const result=await portableEncode(input);assert.deepEqual(result,await pythonEncode(input));return result;};
const review=createHostedMixedWorkoutReview({publishableKey:KEY,fetcher,clock:()=>1001000,qaAccount:X,qaSubject:A,loadVerifiedHead,encodeCandidate});
const command={id:"fixture-post-storage-check",epoch:1,expectedVersion:state.advanced.length,type:"recovery",date:"2027-09-01",values:{sleep:7.25,fatigue:2,soreness:3}};
const request={batchId:"fixture-provider-next-batch",baseRevision:snapshot.revision,baseDigest:snapshot.digest,commands:[command]};
const result=await review(auth,request);
assert.equal(result.status,"qa-workout-reviewed");
assert.equal(result.writeAuthorized,false);assert.equal(result.releaseAdmission,false);
const encoded=await encodeCandidate({stateRaw:snapshot.stateRaw,commandsRaw:JSON.stringify([command])});
assert.equal(result.candidateDigest,encoded.digest);
assert.equal(createHash("sha256").update(encoded.stateRaw).digest("hex"),encoded.digest);
enabled=false;assert.equal((await review(auth,request)).status,"review-required");
process.stdout.write(JSON.stringify({review:result,commandsRaw:JSON.stringify(request.commands)}));
