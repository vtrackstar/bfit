// Existing project secrets are consumed only in the server-side runtime.
import {Client} from "jsr:@db/postgres@0.19.5";
import {createCustomerDenoDriver} from "./customer-deno-driver-candidate.mjs";
import {createHostedAccountCore} from "./hosted-account-core.mjs";
import {createConnectedAccountRoute} from "./connected-account-route.mjs";
import {createConnectedEdgeReceiver} from "./connected-edge-receiver.mjs";
const project="plymigufepnnlzgybpuh",issuer="https://"+project+".supabase.co/auth/v1";
const lanes={control:["bfit_customer_control_login","bfit_customer_control_gateway"],receipt:["bfit_customer_receipt_login","bfit_customer_receipt_gateway"],history:["bfit_customer_history_login","bfit_customer_history_gateway"],writer:["bfit_customer_native_write_login","bfit_customer_native_write_gateway"],state:["bfit_customer_state_login","bfit_customer_state_gateway"]};
const env=n=>Deno.env.get(n)??"";
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const bytes=s=>Uint8Array.from(s.match(/../g)??[],v=>parseInt(v,16));
const reply=(status,value={status:"unavailable"})=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json","cache-control":"private, no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
function normalize(v){if(typeof v==="bigint"){const n=Number(v);if(!Number.isSafeInteger(n))throw Error("database integer held");return n;}if(Array.isArray(v))return v.map(normalize);if(v&&typeof v==="object"&&Object.getPrototypeOf(v)===Object.prototype)return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,normalize(x)]));return v;}
let instance;
async function initialize(){
 const secret=env("BFIT_PROXY_SECRET"),vault=env("BFIT_CUSTOMER_VAULT_KEY"),flow=env("BFIT_CUSTOMER_FLOW_KEY"),ca=env("BFIT_CUSTOMER_DB_CA"),publishableKey=env("BFIT_CUSTOMER_PUBLISHABLE_KEY");
 if(![secret,vault,flow].every(hex)||new Set([secret,vault,flow]).size!==3)throw Error("private host held");
 const key=await crypto.subtle.importKey("raw",bytes(vault),{name:"AES-GCM"},false,["encrypt","decrypt"]),flowKey=await crypto.subtle.importKey("raw",bytes(flow),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const driver=createCustomerDenoDriver({enabled:true,Client,readLane:lane=>({host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:lanes[lane][0]+"."+project,password:env("BFIT_CUSTOMER_DB_"+lane.toUpperCase()),ca})});
 const connectLane=async lane=>{const db=await driver(lane);return {query:async(q,args=[])=>normalize(await db.query(q,args)),close:db.close};};
 async function inspectLane(lane,gate=false){
  const db=await connectLane(lane),[login,role]=lanes[lane];
  try{
   await db.query("BEGIN READ ONLY");await db.query("SET LOCAL statement_timeout='5s'");
   const [r]=await db.query("SELECT current_user=session_user AND current_user::text=$1 AND rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user",[login]);
   const members=await db.query("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");
   if(r?.restricted!==true||members.length!==1||members[0].role!==role)throw Error("restricted connection held");
   await db.query("SET LOCAL ROLE "+role);
   const [v]=await db.query("SELECT current_user::text AS role");if(v?.role!==role)throw Error("restricted role held");
   let open=false;
   if(gate){const rows=await db.query("SELECT bfit_account.customer_public_release_enabled() AS enabled");if(rows.length!==1||Object.keys(rows[0]??{}).length!==1||typeof rows[0]?.enabled!=="boolean")throw Error("gate observation held");open=rows[0].enabled;}
   await db.query("ROLLBACK");return open;
  }finally{await db.close();}
 }
 const admit=async()=>{try{return await inspectLane("control",true);}catch{return false;}};
 // Process-local backstop; the public gate stays closed until upstream
 // request limits and actual hosted acceptance are verified.
 const limits=new Map();
 async function limited(kind,value,seconds,max){
  if(typeof value!=="string"||value.length>254)return false;
  const digest=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",flowKey,new TextEncoder().encode(kind+":"+value.toLowerCase()))),x=>x.toString(16).padStart(2,"0")).join("");
  const now=Date.now(),bucket=Math.floor(now/(seconds*1000)),k=kind+":"+digest;
  for(const [id,row] of limits)if(row.until<=now)limits.delete(id);
  const row=limits.get(k);
  if(!row&&limits.size>=1000)return false;
  if(row?.bucket===bucket&&row.count>=max)return false;
  limits.set(k,{bucket,count:row?.bucket===bucket?row.count+1:1,until:(bucket+1)*seconds*1000});return true;
 }
 const cache=new Map();
 const resolveRuntime=async origin=>{
  if(!cache.has(origin)){
   const core=createHostedAccountCore({enabled:true,origin,issuer,publishableKey,admissionMode:"public",enrollmentEnabled:true,connectLane,key,flowKey,admit,allowStart:({email})=>limited("mail",email,300,2),allowRenew:({browserToken})=>limited("renew",browserToken,60,10)});
   const account=createConnectedAccountRoute({enabled:true,origin,resolveIdentity:async req=>{const s=await core.resolveSession(req);return s?.status==="guest"?s:s?.identity;},canEnroll:admit});
   cache.set(origin,req=>new URL(req.url).pathname==="/bfit/api/connected-account"?account(req):core.auth(req));
  }return cache.get(origin);
 };
 const readiness=async()=>{try{let publicAdmission;for(const lane of ["receipt","history","writer","state","control"]){const observed=await inspectLane(lane,lane==="control");if(lane==="control")publicAdmission=observed;}if(publicAdmission!==false)return reply(503);return reply(200,{status:"hosted-connections-verified",protocol:2,lanes:5,publicAdmission,billingMounted:false,syncMounted:false});}catch{return reply(503);}};
 return createConnectedEdgeReceiver({secret,resolveRuntime,readiness});
}
Deno.serve(async req=>{
 try{instance??=initialize();return await (await instance)(req);}catch{instance=undefined;return reply(503);}
});
