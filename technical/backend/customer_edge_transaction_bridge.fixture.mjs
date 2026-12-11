// CI-only JS transaction parity harness. No network or driver dependencies.
// The Python fixture connects to its own isolated PG17 service and forwards
// only this process's fixed, parameterized SQL. Not a production bridge.
import assert from "node:assert/strict";
import {createInterface} from "node:readline";
import {createCustomerEdgeTransactions} from "../provider-sandbox/customer-edge-transaction-candidate.mjs";
assert.equal(process.env.BFIT_EDGE_TRANSACTION_FIXTURE,"1");
const lines=createInterface({input:process.stdin,crlfDelay:Infinity})[Symbol.asyncIterator]();
async function receive(){const p=await lines.next();assert(!p.done&&p.value.length<20000000);return JSON.parse(p.value);}
const send=v=>process.stdout.write(JSON.stringify(v)+"\n");
const {lane,command,review}=await receive();
assert(["control","receipt","history","writer"].includes(lane));
let closed=0;
const service=createCustomerEdgeTransactions({enabled:true,connectLane:async name=>{
 assert.equal(name,lane);
 return {async query(sql,params){send({kind:"query",sql,params});const r=await receive();if(r.ok!==true)throw Error("fixture SQL denied");return r.rows;},async close(){closed++;}};
}});
const result=await service[lane](command,evidence=>review===evidence);
send({kind:"result",result,closed});
await lines.return();
