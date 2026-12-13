// Private, default-off Deno entry for an explicitly approved disposable
// trial only. No real customer admission or automatic deployment.
import {Client} from "jsr:@db/postgres@0.19.5";
import {createCustomerDenoDriver} from "./technical/provider-sandbox/customer-deno-driver-candidate.mjs";
import {createRestrictedConnectedRuntime} from "./technical/provider-sandbox/customer-restricted-connected-runtime-candidate.mjs";
import {createRequestSnapshotReview} from "./server-review/native/review.mjs";
import {replayStrength} from "./server-review/replay/strength-replay.mjs";
import {validateNutritionRow} from "./server-review/guest/nutrition/nutrition-authority-bridge.mjs";
import {transition} from "./server-review/guest/nutrition/nutrition-local-adapter.mjs";
import {replayWorkspace} from "./technical/advanced-tracking/durable-workspace-replay.fixture.mjs";
const project="plymigufepnnlzgybpuh";
const names={control:"bfit_customer_control_login",receipt:"bfit_customer_receipt_login",history:"bfit_customer_history_login",writer:"bfit_customer_native_write_login",state:"bfit_customer_state_login"} as const;
const env=(k:string)=>Deno.env.get(k)??"";
const hold=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:503,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"}});
const hex=(s:string)=>Uint8Array.from(s.match(/../g)??[],v=>parseInt(v,16));
const required=["BFIT_RESTRICTED_TRIAL_SUBJECT","BFIT_RESTRICTED_TRIAL_ACCOUNT","BFIT_RESTRICTED_TRIAL_EMAIL","BFIT_RESTRICTED_TRIAL_EXPIRES_MS","BFIT_RESTRICTED_TRIAL_APPROVAL_SHA256","BFIT_PROXY_SECRET","BFIT_CUSTOMER_VAULT_KEY","BFIT_CUSTOMER_FLOW_KEY","BFIT_CUSTOMER_DB_CA","BFIT_CUSTOMER_PUBLISHABLE_KEY",...Object.keys(names).map(l=>"BFIT_CUSTOMER_DB_"+l.toUpperCase())];
async function initialize(){
 const saved=Object.fromEntries(required.map(k=>[k,env(k)]));
 const [secret,vault,flow]=[saved.BFIT_PROXY_SECRET,saved.BFIT_CUSTOMER_VAULT_KEY,saved.BFIT_CUSTOMER_FLOW_KEY];
 const expires=Number(saved.BFIT_RESTRICTED_TRIAL_EXPIRES_MS);
 if(!/^[a-f0-9]{64}$/.test(saved.BFIT_RESTRICTED_TRIAL_APPROVAL_SHA256)||![secret,vault,flow].every(v=>/^[a-f0-9]{64}$/.test(v))||new Set([secret,vault,flow]).size!==3||!Number.isSafeInteger(expires)||expires<=Date.now()||expires-Date.now()>86400000)throw Error("restricted trial not configured");
 const admitTrial=async()=>env("BFIT_RESTRICTED_TRIAL_ENABLED")==="enabled"&&env("BFIT_RESTRICTED_TRIAL_DISPOSABLE")==="confirmed"&&Date.now()<expires&&required.every(k=>env(k)===saved[k]);
 if(!await admitTrial())throw Error("restricted trial not admitted");
 const key=await crypto.subtle.importKey("raw",hex(vault),{name:"AES-GCM"},false,["encrypt","decrypt"]);
 const flowKey=await crypto.subtle.importKey("raw",hex(flow),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const driverOptions={enabled:true,Client,readLane:(lane:keyof typeof names)=>({host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:names[lane]+"."+project,password:saved["BFIT_CUSTOMER_DB_"+lane.toUpperCase()],ca:saved.BFIT_CUSTOMER_DB_CA})};
 const connectLane=createCustomerDenoDriver(driverOptions);
 const runtimeOptions={enabled:true,scope:{subject:saved.BFIT_RESTRICTED_TRIAL_SUBJECT,account:saved.BFIT_RESTRICTED_TRIAL_ACCOUNT,email:saved.BFIT_RESTRICTED_TRIAL_EMAIL,disposable:true},admitTrial,trialApprovalDigest:saved.BFIT_RESTRICTED_TRIAL_APPROVAL_SHA256,secret,connectLane,key,flowKey,publishableKey:saved.BFIT_CUSTOMER_PUBLISHABLE_KEY,createRequestSnapshotReview,validateNutritionRow,transition,replayStrength,replayWorkspace};
 return createRestrictedConnectedRuntime(runtimeOptions);
}
let instance:Awaited<ReturnType<typeof initialize>>|null=null;
let pending:ReturnType<typeof initialize>|null=null;
Deno.serve(async req=>{
 if(env("BFIT_RESTRICTED_TRIAL_ENABLED")!=="enabled"||env("BFIT_RESTRICTED_TRIAL_DISPOSABLE")!=="confirmed")return hold();
 try{
  if(!instance){pending??=initialize();try{instance=await pending;}finally{pending=null;}}
  return await instance(req);
 }catch{return hold();}
});
