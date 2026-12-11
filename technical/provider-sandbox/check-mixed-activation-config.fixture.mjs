// No real environment access, no network, no provider credentials. Deno fixture.
import {createControlledMixedRuntime} from "./hosted-mixed-activation-candidate.mjs";
const check=(x,label)=>{if(!x)throw Error(label);};
const prefix="BFIT_MIXED_QA_",time=1796950000000;
const valid={MODE:"qa-write",PUBLISHABLE_KEY:"sb_publishable_synthetic_fixture",ACCOUNT:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",SUBJECT:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",WRITE_FROM_MS:String(time),WRITE_UNTIL_MS:String(time+60000),APPEND_KID:"fixture-append",TRANSITION_KID:"fixture-transition",APPEND_KEY_HEX:"12".repeat(32),TRANSITION_KEY_HEX:"34".repeat(32)};
let now=time,calls=0,reads=[];
const handler=async patch=>createControlledMixedRuntime({readEnv:k=>{reads.push(k);check(k.startsWith(prefix),"env namespace");return {...valid,...patch}[k.slice(prefix.length)];},clock:()=>now,fetcher:async()=>{calls++;return new Response("",{status:401});}});
const b64=v=>btoa(JSON.stringify(v)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const bearer=()=>`Bearer ${b64({alg:"ES256"})}.${b64({iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub:valid.SUBJECT,session_id:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",iat:Math.floor(now/1000),exp:Math.floor(now/1000)+300})}.syntheticsignature`;
const req=(body={operation:"append",batchId:"fixture-provider-test",baseRevision:1,baseDigest:"0".repeat(64),commands:[{}],explicit:true},auth=true)=>new Request("https://fixture.invalid",{method:"POST",headers:{"content-type":"application/json",...(auth?{authorization:auth===true?bearer():auth}:{})},body:JSON.stringify(body)});
for(const mode of [undefined,"","disabled","true","write"]){reads=[];const h=await handler({MODE:mode});check((await h(req())).status===503,"disabled");check(reads.length===1,"no key load");}
for(const patch of [{PUBLISHABLE_KEY:"service-role-secret"},{ACCOUNT:"invalid"},{SUBJECT:"invalid"},{APPEND_KID:"bad"},{TRANSITION_KID:valid.APPEND_KID},{TRANSITION_KEY_HEX:valid.APPEND_KEY_HEX},{APPEND_KEY_HEX:"0".repeat(64)},{APPEND_KEY_HEX:"short"},{WRITE_FROM_MS:String(time+1)},{WRITE_UNTIL_MS:String(time)},{WRITE_UNTIL_MS:String(time+900001)}]){
 const h=await handler(patch);check((await h(req())).status===503,"invalid config");
}
reads=[];const ro=await handler({MODE:"read-only"});check(!reads.some(k=>/KEY_HEX|KID|WRITE_/.test(k)),"read-only no signer");check((await ro(req())).status===409,"read-only append");
check((await ro(req({...JSON.parse(await req().text()),operation:"transition"}))).status===409,"read-only transition");
check((await ro(req({operation:"restore-review",review:{operation:"preview",revision:2,digest:"0".repeat(64),device:valid.SUBJECT,observationDigest:"0".repeat(64),handle:null,explicit:false}}))).status===409,"read-only restore metadata denied");
check(calls===0,"no network on denied requests");
const h=await handler({});check((await h(req({},false))).status===401,"requires bearer");
check((await h(req(undefined,"Bearer a.b.c"))).status===409,"malformed claims held");check(calls===0,"malformed claims rejected");
check((await h(req())).status===409,"provider denies synthetic bearer");check(calls===1,"valid startup reaches provider");
check((await ro(req({operation:"training-export",explicit:true}))).status===409,"read-only export reaches provider and is denied");check(calls===2,"privacy route preserved");
now=time+60000;check((await h(req())).status===409,"expired");
check((await h(req({operation:"restore-review",review:{operation:"preview",revision:2,digest:"0".repeat(64),device:valid.SUBJECT,observationDigest:"0".repeat(64),handle:null,explicit:false}}))).status===409,"expired restore metadata denied");
now=time+1;check((await h(req())).status===409,"expiry latch");
now=time;const backwards=await handler({});now=time-1;check((await backwards(req())).status===409,"clock rollback");now=time+1;check((await backwards(req())).status===409,"rollback latch");
check(calls===2,"expiry and rollback write denials network-free");
// Independent privacy mode does not read signer material, and still requires
// an authenticated provider session and separate SQL permission.
now=time;reads=[];const privacy=await handler({MODE:"read-only",PRIVACY_REVIEW:"enabled"});
check(!reads.some(k=>/KEY_HEX|KID|WRITE_/.test(k)),"privacy mode no signer");
const review={operation:"restore-review",review:{operation:"preview",revision:2,digest:"0".repeat(64),device:valid.SUBJECT,observationDigest:"0".repeat(64),handle:null,explicit:false}};
check((await privacy(req())).status===409,"privacy append held");
check((await privacy(req(review))).status===409,"privacy denied by provider");
check(calls===3,"privacy reaches provider");
const separate=await handler({PRIVACY_REVIEW:"enabled"});
now=time+60000;check((await separate(req())).status===409,"write expiry independent of privacy");
check((await separate(req(review))).status===409,"privacy retained after expiry, provider denial");
check(calls===4,"privacy transport survives write shutdown");
const invalid=await handler({MODE:"read-only",PRIVACY_REVIEW:"true"});
check((await invalid(req())).status===503,"invalid privacy config held");
// Runtime probe: compare commitments, never return them or key material.
now=time;let proofCalls=0;let proofSubject=valid.SUBJECT;let active=true;
const mock=async(url,o)=>{
 proofCalls++;
 check(o.headers.authorization===bearer(),"same QA bearer");
 if(url.endsWith("/auth/v1/user"))return new Response(JSON.stringify({id:proofSubject,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
 check(url.endsWith("/bfit_qa_session_active"),"read-only session RPC");
 return new Response(JSON.stringify(active),{headers:{"content-type":"application/json"}});
};
const runtime=patch=>createControlledMixedRuntime({readEnv:k=>({...valid,...patch})[k.slice(prefix.length)],clock:()=>now,fetcher:mock});
const commitment=async hex=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",Uint8Array.from(hex.match(/../g),x=>parseInt(x,16)))),x=>x.toString(16).padStart(2,"0")).join("");
const expected={account:valid.ACCOUNT,mode:"qa-write",privacyReview:false,appendKid:valid.APPEND_KID,transitionKid:valid.TRANSITION_KID,writeFromMs:time,writeUntilMs:time+60000,appendCommitment:await commitment(valid.APPEND_KEY_HEX),transitionCommitment:await commitment(valid.TRANSITION_KEY_HEX)};
const probe=(handler,expected,auth=true)=>handler(req({operation:"qa-runtime-status",expected},auth));
const w=await runtime({});
let response=await probe(w,expected);check(response.status===200,"matching runtime commitments");
const body=await response.json();check(JSON.stringify(body)===JSON.stringify({status:"qa-runtime-verified",releaseAdmission:false,trainingWrites:false}),"no sensitive proof response");
check(proofCalls===4,"fresh session verified twice");
for(const patch of [{account:valid.SUBJECT},{appendCommitment:"0".repeat(64)},{transitionKid:"fixture-wrong"},{writeUntilMs:time+60001},{privacyReview:true},{extra:true}]){
 check((await probe(w,{...expected,...patch})).status===409,"mismatched config held");
}
check(proofCalls===4,"mismatched probes do not fetch");
active=false;check((await probe(w,expected)).status===409,"revoked session held");active=true;
proofSubject=valid.ACCOUNT;check((await probe(w,expected)).status===409,"wrong authenticated subject held");proofSubject=valid.SUBJECT;
const r=await runtime({MODE:"read-only"});
check((await probe(r,{account:valid.ACCOUNT,mode:"read-only"})).status===200,"export-only mode");
check((await probe(r,expected)).status===409,"read-only cannot attest write");
const pr=await runtime({MODE:"read-only",PRIVACY_REVIEW:"enabled"});
check((await probe(pr,{account:valid.ACCOUNT,mode:"read-only-review"})).status===200,"restore review mode");
check((await probe(pr,{account:valid.ACCOUNT,mode:"read-only"})).status===409,"privacy mismatch");
now=time+60000;check((await probe(w,expected)).status===409,"expired runtime probe");
check((await probe(await runtime({MODE:"disabled"}),expected)).status===503,"disabled runtime");
console.log("MIXED_RUNTIME_READINESS_PROBE_PASS; synthetic_only=true; secret_bytes_returned=false; writes=false");
console.log("MIXED_ACTIVATION_CONFIG_PASS; synthetic_only=true; deployed=false; release_admission=false");
