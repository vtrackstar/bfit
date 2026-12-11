// Candidate for a pinned Postgres.js 4.x client. No default enabled path.
// Configuration must be exclusively server-owned. No browser input, pool
// reuse, automatic retry or connection string fallback. Pin/install the
// exact reviewed dependency before enabling any direct-driver qualification.
const LANES=Object.freeze(["control","receipt","history","writer"]);
const project="plymigufepnnlzgybpuh";
const names=Object.freeze({control:"bfit_customer_control_login",receipt:"bfit_customer_receipt_login",history:"bfit_customer_history_login",writer:"bfit_customer_native_write_login"});
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
function configOk(v,lane){
 return exact(v,["host","port","database","user","password","ca"])&&
 v.host==="aws-2-us-east-1.pooler.supabase.com"&&v.port===6543&&v.database==="postgres"&&
 v.user===names[lane]+"."+project&&typeof v.password==="string"&&v.password.length>=16&&v.password.length<=512&&!v.password.includes("\0")&&
 typeof v.ca==="string"&&v.ca.length<=16384&&v.ca.startsWith("-----BEGIN CERTIFICATE-----")&&v.ca.trimEnd().endsWith("-----END CERTIFICATE-----");
}
export function createCustomerDirectDriver({enabled=false,postgres,readLane}={}){
 if(enabled!==true)return async()=>{throw Error("direct driver disabled");};
 if(typeof postgres!=="function"||typeof readLane!=="function")throw Error("private driver configuration");
 return async lane=>{
  if(!LANES.includes(lane))throw Error("private driver lane");
  const config=await readLane(lane);
  if(!configOk(config,lane))throw Error("private driver configuration");
  let pool,client,closed=false,failed=false,busy=false;
  try{
   // Explicit TLS certificate validation; never ssl:'require' without
   // hostname verification or rejectUnauthorized:false.
   pool=postgres({host:config.host,port:config.port,database:config.database,user:config.user,password:config.password,ssl:{ca:config.ca,rejectUnauthorized:true},max:1,prepare:false,connect_timeout:5,queue_timeout:5,query_timeout:8,cancel_timeout:2,idle_timeout:0,max_lifetime:60,max_pipeline:1,debug:false,onnotice:()=>{},onclose:()=>{failed=true;}});
   client=await pool.reserve();
   if(failed)throw Error("connection closed");
   return Object.freeze({
    async query(statement,params){
     if(closed||failed||busy||typeof statement!=="string"||!Array.isArray(params))throw Error("connection unavailable");
     busy=true;
     try{
      const r=await client.unsafe(statement,params);
      if(failed)throw Error("connection lost");
      return Array.from(r);
     }catch{
      // Any ambiguous or failed query retires the entire connection;
      // the outer layer must not dispatch another statement on it.
      failed=true;throw Error("private query held");
     }finally{busy=false;}
    },
    async close(){
     if(closed)return;closed=true;
     // No release into a shared pool. Force closure even after a failure.
     try{client.release();}catch{}
     try{await pool.end({timeout:1});}catch{}
    }
   });
  }catch{
   try{if(client)client.release();}catch{}
   try{if(pool)await pool.end({timeout:1});}catch{}
   throw Error("private connection held");
  }
 };
}
