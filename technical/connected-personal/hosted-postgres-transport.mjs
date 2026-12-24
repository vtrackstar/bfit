// Actual node-postgres transport shared by Cloudflare Hyperdrive and the
// disposable real Auth qualification. No SQL interpolation, shared clients,
// admin credentials, request-supplied connection strings or query logging.
import pg from "pg";
const {Client,types}=pg;
export const HOSTED_LANES=Object.freeze({
 state:{binding:"BFIT_STATE_DB",login:"bfit_customer_state_login"},
 control:{binding:"BFIT_CONTROL_DB",login:"bfit_customer_control_login"},
 history:{binding:"BFIT_HISTORY_DB",login:"bfit_customer_history_login"},
 writer:{binding:"BFIT_WRITER_DB",login:"bfit_customer_native_write_login"},
 receipt:{binding:"BFIT_RECEIPT_DB",login:"bfit_customer_receipt_login"}
});
const safeInt=v=>{const n=Number(v);if(!Number.isSafeInteger(n))throw Error("unsafe database integer");return n;};
const parsers={getTypeParser:(oid,format="text")=>oid===20&&format==="text"?safeInt:types.getTypeParser(oid,format)};
const fail=()=>Error("database transport unavailable");
export function createHostedPostgresTransport({enabled=false,bindings,maxActive=3}={}){
 if(enabled!==true)return async()=>{throw fail();};
 if(!bindings||!Number.isInteger(maxActive)||maxActive<1||maxActive>5)throw fail();
 // Instantiate per request/operation. Global capacity is constrained at
 // the provider pool; this protects a single operation from fan-out.
 let active=0;
 return async lane=>{
  const spec=Object.hasOwn(HOSTED_LANES,lane)?HOSTED_LANES[lane]:null;
  if(!spec||active>=maxActive)throw fail();
  let connectionString;
  try{
   connectionString=bindings[spec.binding]?.connectionString;
   const u=new URL(connectionString);
   if(!["postgres:","postgresql:"].includes(u.protocol)||decodeURIComponent(u.username)!==spec.login||!u.password||!u.hostname||u.pathname!=="/postgres"||u.hash)throw fail();
  }catch{throw fail();}
  active++;
  const client=new Client({connectionString,connectionTimeoutMillis:3500,query_timeout:6500,types:parsers});
  let closed=false,failed=false,pending=false;
  client.on("error",()=>{failed=true;});
  async function close(){
   if(closed)return;
   closed=true;try{await client.end();}catch{}finally{active--;}
  }
  try{
   await client.connect();
   const x=await client.query({text:"SELECT session_user::text AS login,current_user::text AS role",values:[],queryMode:"extended"});
   if(x.rows.length!==1||x.rows[0].login!==spec.login||x.rows[0].role!==spec.login)throw fail();
   return Object.freeze({
    async query(statement,args=[]){
     if(closed||failed||pending||typeof statement!=="string"||!statement||statement.length>100000||statement.includes("\u0000")||!Array.isArray(args)||args.length>64)throw fail();
     pending=true;
     try{
      // Extended protocol prevents multiple SQL statements. Always bind
      // values as parameters, never substitute strings into statements.
      const result=await client.query({text:statement,values:args,queryMode:"extended"});
      if(!Array.isArray(result.rows))throw fail();
      return result.rows;
     }catch{throw fail();}finally{pending=false;}
    },close
   });
  }catch{await close();throw fail();}
 };
}
