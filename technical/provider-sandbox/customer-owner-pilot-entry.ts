// Separate owner-only authentication pilot. Never replace the verified
// operator runtime. No public enrollment, sync consent or record upload.
import {Client} from "jsr:@db/postgres@0.19.5";
import {createCustomerDenoDriver} from "./customer-deno-driver-candidate.mjs";
import {createCustomerRuntime} from "./customer-runtime-composition.mjs";
import {createCustomerProxyReceiver} from "./customer-proxy-receiver.mjs";
import {createOwnerReadinessProbe} from "./owner-readiness-probe.mjs";
const project="plymigufepnnlzgybpuh";
const names={control:"bfit_customer_control_login",receipt:"bfit_customer_receipt_login",history:"bfit_customer_history_login",writer:"bfit_customer_native_write_login",state:"bfit_customer_state_login"} as const;
const env=(k:string)=>Deno.env.get(k)??"";
const hold=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:503,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"}});
const hex=(s:string)=>Uint8Array.from(s.match(/../g)??[],v=>parseInt(v,16));
const makeDriver=(ca:string)=>createCustomerDenoDriver({enabled:true,Client,readLane:(lane:keyof typeof names)=>({host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:names[lane]+"."+project,password:env("BFIT_CUSTOMER_DB_"+lane.toUpperCase()),ca})});
const readiness=createOwnerReadinessProbe({env,connectLane:(lane:keyof typeof names)=>makeDriver(env("BFIT_CUSTOMER_DB_CA"))(lane)});
let instance:((r:Request)=>Promise<Response>)|null=null;
let initializing:Promise<((r:Request)=>Promise<Response>)>|null=null;
async function initialize(){
 const owner=env("BFIT_OWNER_PILOT_SUBJECT"),email=env("BFIT_OWNER_PILOT_EMAIL"),secret=env("BFIT_PROXY_SECRET"),vault=env("BFIT_CUSTOMER_VAULT_KEY"),flow=env("BFIT_CUSTOMER_FLOW_KEY"),ca=env("BFIT_CUSTOMER_DB_CA");
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(owner)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||![secret,vault,flow].every(v=>/^[a-f0-9]{64}$/.test(v))||new Set([secret,vault,flow]).size!==3)throw Error("pilot not configured");
 const key=await crypto.subtle.importKey("raw",hex(vault),{name:"AES-GCM"},false,["encrypt","decrypt"]);
 const flowKey=await crypto.subtle.importKey("raw",hex(flow),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const connectLane=makeDriver(ca);
 const enrollment=env("BFIT_OWNER_PILOT_ENROLLMENT")==="enabled";
 const admit=async()=>env("BFIT_OWNER_PILOT_ENABLED")==="enabled"&&(env("BFIT_OWNER_PILOT_ENROLLMENT")==="enabled")===enrollment&&env("BFIT_OWNER_PILOT_SUBJECT")===owner&&env("BFIT_OWNER_PILOT_EMAIL")===email&&env("BFIT_PROXY_SECRET")===secret&&env("BFIT_CUSTOMER_VAULT_KEY")===vault&&env("BFIT_CUSTOMER_FLOW_KEY")===flow;
 const runtime=createCustomerRuntime({enabled:true,connectLane,key,flowKey,publishableKey:env("BFIT_CUSTOMER_PUBLISHABLE_KEY"),admit,admitSubject:async(sub:string)=>sub===owner&&await admit(),admitEmail:async(candidate:string,kind:string)=>(kind==="established-sign-in"||enrollment&&kind==="first-enrollment")&&candidate.toLowerCase()===email.toLowerCase()&&await admit(),allowFirstEnrollment:enrollment,allowProviderCreation:false,allowTrainingWrites:false,allowTrainingConfirmation:false,allowAccountExport:false,allowHistoryHead:false,allowReceiptRecovery:false,allowMixedInitialRecovery:false,allowMixedLink:false,reviewNative:async()=>({status:"review-required",releaseAdmission:false}),reviewTransition:async()=>({status:"review-required",releaseAdmission:false})});
 return createCustomerProxyReceiver({enabled:true,secret,runtime});
}
Deno.serve(async req=>{
 if(req.headers.get("x-bfit-request-path")==="/bfit/internal/owner-readiness")return readiness(req);
 // Custom proxy authentication is mandatory because the browser has no
 // provider JWT before sign-in. Missing settings never arm this service.
 if(env("BFIT_OWNER_PILOT_ENABLED")!=="enabled")return hold();
 try{
  if(!instance){
   initializing??=initialize();
   try{instance=await initializing;}finally{initializing=null;}
  }
  return await instance(req);
 }catch{return hold();}
});
