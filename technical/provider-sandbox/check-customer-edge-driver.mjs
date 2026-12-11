// Offline mock driver contract, no credentials or network.
import assert from "node:assert/strict";
import {createCustomerDirectDriver} from "./customer-edge-driver-candidate.mjs";
const config={host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:"bfit_customer_control_login.plymigufepnnlzgybpuh",password:"fictional-only-password",ca:"-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----"};
let opens=0,ends=0,queries=0,releases=0,options,fail=false;
const postgres=o=>{opens++;options=o;return {reserve:async()=>({unsafe:async(q,a)=>{queries++;if(fail)throw Error("fictional failure");return [{ok:true}];},release(){releases++;}}),async end(){ends++;}}};
const readLane=async()=>config;
await assert.rejects(()=>createCustomerDirectDriver()("control"));assert.equal(opens,0);
const connect=createCustomerDirectDriver({enabled:true,postgres,readLane});
await assert.rejects(()=>connect("foreign"));await assert.rejects(()=>connect("writer"));
assert.equal(opens,0);
const c=await connect("control");
assert.equal(options.ssl.rejectUnauthorized,true);assert.equal(options.max,1);assert.equal(options.prepare,false);
assert.deepEqual(await c.query("SELECT 1",[]),[{ok:true}]);
fail=true;await assert.rejects(()=>c.query("SELECT 1",[]));fail=false;
await assert.rejects(()=>c.query("COMMIT",[]));assert.equal(queries,2);
await c.close();await c.close();assert.equal(ends,1);assert.equal(releases,1);
const d=await connect("control");options.onclose();await assert.rejects(()=>d.query("SELECT 1",[]));await d.close();
assert.equal(opens,2);assert.equal(ends,2);
for(const bad of [{...config,port:5432},{...config,user:"postgres"},{...config,host:"example.invalid"},{...config,ca:""},{...config,password:"short"}]){
 await assert.rejects(()=>createCustomerDirectDriver({enabled:true,postgres,readLane:()=>bad})("control"));
}
assert.equal(opens,2);
console.log("BFIT_CUSTOMER_EDGE_DRIVER_CONTRACT_PASS; mock_driver=true; strict_tls_config=true; retire_on_error=true; hosted=false");
