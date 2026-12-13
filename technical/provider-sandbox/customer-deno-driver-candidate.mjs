// Native Deno driver alternative. The host supplies an exact locked Client
// constructor; no external imports, credentials, fallback or deployment here.
const names=Object.freeze({control:"bfit_customer_control_login",receipt:"bfit_customer_receipt_login",history:"bfit_customer_history_login",writer:"bfit_customer_native_write_login",state:"bfit_customer_state_login"});
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export function createCustomerDenoDriver({enabled=false,Client,readLane}={}){
 if(enabled!==true)return async()=>{throw Error("private driver disabled");};
 if(typeof Client!=="function"||typeof readLane!=="function")throw Error("private driver configuration");
 return async lane=>{
  if(!Object.hasOwn(names,lane))throw Error("private driver lane");
  const c=await readLane(lane);
  if(!exact(c,["host","port","database","user","password","ca"])||c.host!=="aws-2-us-east-1.pooler.supabase.com"||c.port!==6543||c.database!=="postgres"||c.user!==names[lane]+".plymigufepnnlzgybpuh"||typeof c.password!=="string"||c.password.length<16||c.password.length>512||c.password.includes("\0")||typeof c.ca!=="string"||c.ca.length>16384||!c.ca.startsWith("-----BEGIN CERTIFICATE-----")||!c.ca.trimEnd().endsWith("-----END CERTIFICATE-----"))throw Error("private driver configuration");
  let client,closed=false,busy=false,failed=false;
  try{
   client=new Client({hostname:c.host,port:c.port,database:c.database,user:c.user,password:c.password,tls:{enabled:true,enforce:true,caCertificates:[c.ca]},connection:{attempts:0}});
   await client.connect();
   return Object.freeze({
    postgresSettingsBatch:true,
    async query(text,args){
     if(closed||busy||failed||typeof text!=="string"||!Array.isArray(args))throw Error("connection unavailable");
     busy=true;
     try{
      const result=await client.queryObject({text,args});
      if(!Array.isArray(result.rows))throw Error("invalid result");
      return result.rows;
     }catch{failed=true;try{await client.end();}catch{}throw Error("private query held");}
     finally{busy=false;}
    },
    async close(){if(closed)return;closed=true;try{await client.end();}catch{}}
   });
  }catch{try{if(client)await client.end();}catch{}throw Error("private connection held");}
 };
}
