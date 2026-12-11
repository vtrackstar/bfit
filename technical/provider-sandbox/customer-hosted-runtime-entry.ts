// First hosted customer runtime deployment. Deliberately no customer route
// until the browser proxy, real sign-in and native transition policy qualify.
// Only an explicitly armed, verified disposable operator may test five fixed
// read-only connections. The database release gate stays OFF.
import {Client} from "jsr:@db/postgres@0.19.5";
import {createCustomerDenoDriver} from "./customer-deno-driver-candidate.mjs";
import {createHostedState} from "./customer-hosted-state-store.mjs";
import {createCustomerEdgeTransactions} from "./customer-edge-transaction-candidate.mjs";
import {providerAuth} from "./hosted-history-preflight/provider-auth-http.mjs";
const lanes={control:["bfit_customer_control_login","bfit_customer_control_gateway"],receipt:["bfit_customer_receipt_login","bfit_customer_receipt_gateway"],history:["bfit_customer_history_login","bfit_customer_history_gateway"],writer:["bfit_customer_native_write_login","bfit_customer_native_write_gateway"],state:["bfit_customer_state_login","bfit_customer_state_gateway"]} as const;
const project="plymigufepnnlzgybpuh",base="https://"+project+".supabase.co";
const hold={status:"review-required",releaseAdmission:false,trainingWrites:false};
const reply=(status:number,value:object=hold)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const hex=(v:string)=>Uint8Array.from(v.match(/../g)??[],x=>parseInt(x,16));
const env=(n:string)=>Deno.env.get(n)??"";
Deno.serve(async req=>{
 if(req.method!=="POST")return reply(405);
 if(env("BFIT_CUSTOMER_RUNTIME_PROBE")!=="enabled")return reply(503);
 try{
  if(req.headers.has("origin")||req.headers.has("cookie")||new URL(req.url).search||req.headers.get("content-type")!=="application/json"||req.headers.get("content-length")!=="34")return reply(400);
  const auth=req.headers.get("authorization")??"";
  const verify=providerAuth({publishableKey:env("BFIT_CUSTOMER_PUBLISHABLE_KEY")});
  const proof=await verify(new Request(base+"/functions/v1/bfit-auth-qualification",{method:"POST",headers:{authorization:auth}}));
  if(proof.status!==200)return reply(401);
  const c=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(auth.slice(7).split(".")[1].replace(/-/g,"+").replace(/_/g,"/")),x=>x.charCodeAt(0))));
  if(c.sub!==env("BFIT_CUSTOMER_PROBE_SUBJECT"))return reply(403);
  if(await req.text()!=='{"operation":"verify-connections"}')return reply(400);
  const ca=env("BFIT_CUSTOMER_DB_CA"),vaultRaw=env("BFIT_CUSTOMER_VAULT_KEY"),flowRaw=env("BFIT_CUSTOMER_FLOW_KEY");
  if(!/^[a-f0-9]{64}$/.test(vaultRaw)||!/^[a-f0-9]{64}$/.test(flowRaw)||vaultRaw===flowRaw)return reply(503);
  const key=await crypto.subtle.importKey("raw",hex(vaultRaw),{name:"AES-GCM"},false,["encrypt","decrypt"]);
  const flowKey=await crypto.subtle.importKey("raw",hex(flowRaw),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const connectLane=createCustomerDenoDriver({enabled:true,Client,readLane:(lane:keyof typeof lanes)=>({host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:lanes[lane][0]+"."+project,password:env("BFIT_CUSTOMER_DB_"+lane.toUpperCase()),ca})});
  for(const lane of Object.keys(lanes) as (keyof typeof lanes)[]){
   const [login,role]=lanes[lane];const db=await connectLane(lane);
   try{
    await db.query("BEGIN READ ONLY",[]);
    await db.query("SET LOCAL statement_timeout='5s'",[]);
    const [r]=await db.query("SELECT current_user=session_user AND current_user::text=$1 AND rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user",[login]);
    const members=await db.query("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname",[]);
    if(r?.restricted!==true||members.length!==1||members[0].role!==role)throw Error("connection held");
    await db.query("SET LOCAL ROLE "+role,[]);
    const [v]=await db.query("SELECT current_user::text AS role",[]);if(v?.role!==role)throw Error("connection held");
    await db.query("ROLLBACK",[]);
   }finally{await db.close();}
  }
  // Import and instantiate the real state and transaction code; no stored
  // row or user data is accessed or written by this qualification.
  createHostedState({connectLane,key,flowKey});
  createCustomerEdgeTransactions({enabled:true,connectLane});
  return reply(200,{status:"hosted-runtime-connections-verified",lanes:5,releaseAdmission:false,trainingWrites:false});
 }catch{return reply(503);}
});
