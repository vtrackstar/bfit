// Protected read-only operational probe. Never admits a user, creates a
// session, calls the email provider or changes any database state.
const hex=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const equal=(a,b)=>{if(!hex(a)||!hex(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
const hold=()=>new Response(null,{status:503,headers:{"cache-control":"private, no-store"}});
const lanes={control:"bfit_customer_control_login",receipt:"bfit_customer_receipt_login",history:"bfit_customer_history_login",writer:"bfit_customer_native_write_login",state:"bfit_customer_state_login"};
export function createOwnerReadinessProbe({env,connectLane}){
 return async req=>{
  try{
   if(req.method!=="POST"||req.body!==null||req.headers.get("x-bfit-request-path")!=="/bfit/internal/owner-readiness"||!equal(req.headers.get("x-bfit-proxy-secret"),env("BFIT_PROXY_SECRET")))return hold();
   if(env("BFIT_OWNER_PILOT_ENABLED")==="enabled"||env("BFIT_OWNER_PILOT_ENROLLMENT")==="enabled")return hold();
   const owner=env("BFIT_OWNER_PILOT_SUBJECT"),email=env("BFIT_OWNER_PILOT_EMAIL");
   if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(owner)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return hold();
   const keys=["BFIT_PROXY_SECRET","BFIT_CUSTOMER_VAULT_KEY","BFIT_CUSTOMER_FLOW_KEY"].map(env);
   if(!keys.every(hex)||new Set(keys).size!==3||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(env("BFIT_CUSTOMER_PUBLISHABLE_KEY")))return hold();
   for(const [lane,expected] of Object.entries(lanes)){
    let c;try{c=await connectLane(lane);const rows=await c.query("SELECT session_user::text AS login, current_user=session_user AS original, NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user",[]);
      if(rows.length!==1||rows[0].login!==expected||rows[0].original!==true||rows[0].restricted!==true)return hold();
    }finally{if(c)await c.close();}
   }
   return new Response(null,{status:204,headers:{"cache-control":"private, no-store"}});
  }catch{return hold();}
 };
}
