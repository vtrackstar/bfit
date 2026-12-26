// Disposable PostgreSQL 17 role-limit experiment. No hosted role mutations.
// Fixed partitioned login budgets, separate psql processes. PostgreSQL
// connection limits are approximate under races, not a distributed rate limiter.
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
import {connectRealFixtureLane} from "./state-psql-driver.mjs";
const lanes={state:["bfit_customer_state_login",1],control:["bfit_customer_control_login",1],history:["bfit_customer_history_login",2],writer:["bfit_customer_native_write_login",1],receipt:["bfit_customer_receipt_login",1]};
export async function qualifyPartitionedLoginLimits(sql){
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 const entries=Object.values(lanes),quoted=entries.map(([r])=>"'"+r+"'").join(",");
 const original=JSON.parse(sql("SELECT json_object_agg(rolname,rolconnlimit) FROM pg_roles WHERE rolname IN ("+quoted+")"));
 assert.equal(Object.keys(original).length,5);
 assert(entries.every(([r])=>Number.isInteger(original[r])&&original[r]>=-1));
 const active=role=>Number(sql("SELECT count(*) FROM pg_stat_activity WHERE usename='"+role+"' AND backend_type='client backend'"));
 const waitFor=async(role,n)=>{for(let i=0;i<100;i++){if(active(role)===n)return;await delay(25);}assert.equal(active(role),n);};
 const leases=[];
 const open=async lane=>{
  const db=connectRealFixtureLane(lane);leases.push(db);
  const result=await db.query("SELECT current_user::text AS role,pg_backend_pid() AS pid");
  assert.equal(result[0].role,lanes[lane][0]);assert(Number.isInteger(result[0].pid));return {db,pid:result[0].pid};
 };
 const close=async lease=>lease.db.close();
 try{
  for(const [role] of entries)await waitFor(role,0);
  sql(entries.map(([role,limit])=>"ALTER ROLE "+role+" CONNECTION LIMIT "+limit).join(";"));
  assert.deepEqual(JSON.parse(sql("SELECT json_object_agg(rolname,rolconnlimit) FROM pg_roles WHERE rolname IN ("+quoted+")")),Object.fromEntries(entries));
  const a=await open("history"),b=await open("history");assert.notEqual(a.pid,b.pid);await waitFor(lanes.history[0],2);
  const burst=await Promise.allSettled(Array.from({length:6},()=>open("history")));
  assert(burst.every(x=>x.status==="rejected"));assert.equal(active(lanes.history[0]),2);
  console.log("PASS database history login partition rejects six extra independent clients at established capacity");
  const w=await open("writer"),r=await open("receipt"),c=await open("control"),s=await open("state");
  assert.equal(new Set([a,b,w,r,c,s].map(v=>v.pid)).size,6);
  for(const lane of ["writer","receipt","control","state"])await assert.rejects(()=>open(lane));
  assert(entries.every(([role,limit])=>active(role)===limit));
  assert.equal((await c.db.query("SELECT 1 AS ok"))[0].ok,1);
  assert.equal((await s.db.query("SELECT 1 AS ok"))[0].ok,1);
  console.log("PASS fixed database login partitions preserve state and control access under saturated data lanes");
  await close(a);await waitFor(lanes.history[0],1);
  const replacement=await open("history");assert.notEqual(replacement.pid,a.pid);assert.equal(active(lanes.history[0]),2);
  assert.equal((await b.db.query("SELECT 1 AS ok"))[0].ok,1);
  await close(replacement);await close(b);await close(w);await close(r);await close(c);await close(s);
  for(const [role] of entries)await waitFor(role,0);
  console.log("PASS database login capacity returns after verified backend exit without affecting other leases");
 }finally{
  for(const db of leases)try{await db.close();}catch{}
  sql(entries.map(([role])=>"ALTER ROLE "+role+" CONNECTION LIMIT "+original[role]).join(";"));
 }
 assert.deepEqual(JSON.parse(sql("SELECT json_object_agg(rolname,rolconnlimit) FROM pg_roles WHERE rolname IN ("+quoted+")")),original);
}
