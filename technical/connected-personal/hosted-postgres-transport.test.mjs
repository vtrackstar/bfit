import assert from "node:assert/strict";
import {connectNativeRealFixtureLane} from "./fixtures/native-pg-transport.mjs";
import {createHostedPostgresTransport} from "./hosted-postgres-transport.mjs";
export async function qualifyNativeTransport(){
 assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
 const db=await connectNativeRealFixtureLane("control");
 try{
  const payload="x'; SELECT 1; --";
  assert.equal((await db.query("SELECT $1::text AS value",[payload]))[0].value,payload);
  assert.equal((await db.query("SELECT 123::bigint AS value"))[0].value,123);
  await assert.rejects(db.query("SELECT 1; SELECT 2"));
  await db.query("BEGIN");await db.query("SET LOCAL ROLE bfit_customer_control_gateway");
  assert.equal((await db.query("SELECT current_user::text AS role"))[0].role,"bfit_customer_control_gateway");
  await db.query("ROLLBACK");
  assert.equal((await db.query("SELECT current_user::text AS role"))[0].role,"bfit_customer_control_login");
 }finally{await db.close();}
 await assert.rejects(db.query("SELECT 1"));
 await assert.rejects(createHostedPostgresTransport({enabled:true,bindings:{BFIT_CONTROL_DB:{connectionString:"postgresql://postgres:fixture@127.0.0.1:5432/postgres"}}})("control"));
 console.log("PASS native PostgreSQL transport: bound parameters, multiple statement rejection, safe bigint, role restoration, closed lease and wrong login denial");
}
