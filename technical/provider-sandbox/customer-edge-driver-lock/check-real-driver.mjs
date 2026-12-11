// Actual pinned driver and isolated TLS PostgreSQL, no provider access.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import postgres from "postgres";
import {createCustomerDirectDriver} from "../customer-edge-driver-candidate.mjs";
assert.equal(process.env.CI,"true");
assert.equal(process.env.BFIT_LOCAL_TLS_FIXTURE,"1");
const ca=readFileSync(process.env.RUNNER_TEMP+"/bfit-tls/server.crt","utf8");
const admin=postgres({host:"127.0.0.1",port:5432,database:"bfit_synthetic",user:"bfit_fixture",password:"local_fixture_only",ssl:{ca,rejectUnauthorized:true},max:1,connect_timeout:5,prepare:false});
const config={host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:"bfit_customer_control_login.plymigufepnnlzgybpuh",password:"fictional-only-password",ca};
const fixtureFactory=(overrides={})=>options=>postgres({...options,host:"127.0.0.1",port:5432,database:"bfit_synthetic",user:"bfit_tls_fixture_login",...overrides});
const make=(factory=fixtureFactory())=>createCustomerDirectDriver({enabled:true,postgres:factory,readLane:()=>config});
let conn;
try{
 await admin.unsafe("CREATE ROLE bfit_tls_fixture_login LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD 'fictional-only-password'");
 await admin.unsafe("CREATE TABLE public.bfit_tls_fixture_marker(id integer PRIMARY KEY)");
 await admin.unsafe("GRANT SELECT,INSERT ON public.bfit_tls_fixture_marker TO bfit_tls_fixture_login");
 conn=await make()("control");
 const [identity]=await conn.query("SELECT current_user::text AS role, pg_backend_pid() AS pid, (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls",[]);
 assert.equal(identity.role,"bfit_tls_fixture_login");assert.equal(identity.tls,true);
 await conn.query("BEGIN",[]);
 await conn.query("INSERT INTO public.bfit_tls_fixture_marker VALUES($1)",[1]);
 assert.equal((await admin.unsafe("SELECT count(*)::int AS n FROM public.bfit_tls_fixture_marker"))[0].n,0);
 await conn.query("COMMIT",[]);
 await conn.close();conn=null;
 assert.equal((await admin.unsafe("SELECT count(*)::int AS n FROM public.bfit_tls_fixture_marker"))[0].n,1);
 // Kill the reserved backend after an uncommitted insert. Neither an
 // ambiguous follow-up commit nor a subsequent write may reconnect.
 conn=await make()("control");
 await conn.query("BEGIN",[]);
 const [{pid}]=await conn.query("SELECT pg_backend_pid() AS pid",[]);
 await conn.query("INSERT INTO public.bfit_tls_fixture_marker VALUES($1)",[2]);
 const [terminated]=await admin.unsafe("SELECT pg_terminate_backend($1::int,5000) AS ok",[pid]);
 assert.equal(terminated.ok,true);
 await assert.rejects(()=>conn.query("COMMIT",[]));
 await assert.rejects(()=>conn.query("INSERT INTO public.bfit_tls_fixture_marker VALUES($1)",[3]));
 await conn.close();conn=null;
 assert.deepEqual(Array.from(await admin.unsafe("SELECT id FROM public.bfit_tls_fixture_marker ORDER BY id")), [{id:1}]);
 // TLS must reject a certificate that is not trusted and a hostname that
 // does not match the certificate. No permissive fallback.
 await assert.rejects(async()=>{const c=await make(fixtureFactory({ssl:{ca:readFileSync(process.env.RUNNER_TEMP+"/bfit-tls/other.crt","utf8"),rejectUnauthorized:true}}))("control");try{await c.query("SELECT 1",[]);}finally{await c.close();}});
 await assert.rejects(async()=>{const c=await make(fixtureFactory({host:"localhost"}))("control");try{await c.query("SELECT 1",[]);}finally{await c.close();}});
 console.log("BFIT_CUSTOMER_EDGE_REAL_DRIVER_PASS; postgres17=true; tls_verified=true; wrong_ca_denied=true; wrong_hostname_denied=true; terminated_transaction_not_committed=true; hosted=false");
}finally{if(conn)await conn.close();await admin.end({timeout:1});}
