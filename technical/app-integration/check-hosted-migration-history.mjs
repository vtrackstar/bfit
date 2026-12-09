import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewHostedHistory as review} from "./hosted-migration-history.mjs";
const m=JSON.parse(readFileSync(new URL("../provider-sandbox/hosted-history.json",import.meta.url),"utf8"));
const rows=m.applied.map(({version,name})=>({version,name}));
const ok=review(rows);
assert.equal(ok.status,"history-reconciled");assert.equal(ok.count,3);assert.equal(ok.deploy,false);assert.equal(ok.remoteBytesVerified,false);
for(const v of [[],rows.slice(0,-1),rows.slice().reverse(),[...rows,rows[0]],rows.map((r,i)=>i===0?{...r,version:"20261208000100"}:r),rows.map((r,i)=>i===2?{...r,name:"changed"}:r),rows.map((r,i)=>i===0?{...r,token:"not allowed"}:r)])assert.equal(review(v).status,"blocked");
console.log("Hosted migration history checks passed; actual provider evidence must be supplied separately");
