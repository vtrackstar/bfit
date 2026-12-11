// Native Deno alternative qualification on the same disposable TLS server.
// No provider credentials/network; dependency resolution is separate from execution.
import {Client} from "jsr:@db/postgres@0.19.5";
import {createCustomerDenoDriver} from "./customer-deno-driver-candidate.mjs";
const need=v=>{if(!v)throw Error("native driver fixture held");};
need(Deno.env.get("CI")==="true"&&Deno.env.get("BFIT_LOCAL_TLS_FIXTURE")==="1");
const root=Deno.env.get("RUNNER_TEMP")+"/bfit-tls",ca=await Deno.readTextFile(root+"/native-root.crt"),badCa=await Deno.readTextFile(root+"/other.crt");
const admin=new Client({hostname:"bfit-db-fixture.test",port:5432,database:"bfit_synthetic",user:"bfit_fixture",password:"local_fixture_only",tls:{enabled:true,enforce:true,caCertificates:[ca]},connection:{attempts:0}});
const config={host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:"bfit_customer_control_login.plymigufepnnlzgybpuh",password:"fictional-only-password",ca};
const factory=overrides=>class extends Client{constructor(options){super({...options,hostname:"bfit-db-fixture.test",port:5432,database:"bfit_synthetic",user:"bfit_native_deno_fixture",...overrides});}};
const open=(Client=factory({}))=>createCustomerDenoDriver({enabled:true,Client,readLane:()=>config})("control");
const denied=async fn=>{let held=false;try{await fn();}catch{held=true;}need(held);};
let c;
try{
 await admin.connect();
 need((await admin.queryObject("SELECT 1 AS n")).rows[0].n===1);
 console.log("BFIT_NATIVE_DENO_TLS_HANDSHAKE_PASS");
 await admin.queryObject("CREATE ROLE bfit_native_deno_fixture LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD 'fictional-only-password'");
 await admin.queryObject("CREATE TABLE public.bfit_native_deno_marker(id integer PRIMARY KEY)");
 await admin.queryObject("GRANT SELECT,INSERT ON public.bfit_native_deno_marker TO bfit_native_deno_fixture");
 c=await open();
 const [identity]=await c.query("SELECT current_user::text AS role,(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls",[]);
 need(identity.role==="bfit_native_deno_fixture"&&identity.tls===true);
 await c.query("BEGIN",[]);
 await c.query("INSERT INTO public.bfit_native_deno_marker VALUES($1)",[1]);
 need((await admin.queryObject("SELECT count(*)::int AS n FROM public.bfit_native_deno_marker")).rows[0].n===0);
 await c.query("COMMIT",[]);await c.close();c=null;
 need((await admin.queryObject("SELECT count(*)::int AS n FROM public.bfit_native_deno_marker")).rows[0].n===1);
 c=await open();await c.query("BEGIN",[]);
 const [{pid}]=await c.query("SELECT pg_backend_pid() AS pid",[]);
 await c.query("INSERT INTO public.bfit_native_deno_marker VALUES($1)",[2]);
 need((await admin.queryObject({text:"SELECT pg_terminate_backend($1::int,5000) AS ok",args:[pid]})).rows[0].ok===true);
 await denied(()=>c.query("COMMIT",[]));await denied(()=>c.query("INSERT INTO public.bfit_native_deno_marker VALUES(3)",[]));
 await c.close();c=null;
 need((await admin.queryObject("SELECT count(*)::int AS n FROM public.bfit_native_deno_marker")).rows[0].n===1);
 await denied(async()=>{const x=await open(factory({tls:{enabled:true,enforce:true,caCertificates:[badCa]}}));try{await x.query("SELECT 1",[]);}finally{await x.close();}});
 await denied(async()=>{const x=await open(factory({hostname:"127.0.0.1"}));try{await x.query("SELECT 1",[]);}finally{await x.close();}});
 console.log("BFIT_NATIVE_DENO_DIRECT_DRIVER_PASS; actual_tls=true; wrong_ca_denied=true; wrong_hostname_denied=true; interrupted_transaction_denied=true; hosted=false");
}finally{if(c)await c.close();await admin.end();}
