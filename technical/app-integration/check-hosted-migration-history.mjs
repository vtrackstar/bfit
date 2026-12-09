import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewHostedHistory as review} from "./hosted-migration-history.mjs";
const m=JSON.parse(readFileSync(new URL("../provider-sandbox/hosted-history.json",import.meta.url),"utf8"));
const rows=m.applied.map(({version,name})=>({version,name}));
const ok=review(rows);
assert.equal(ok.status,"history-reconciled");assert.equal(ok.deploy,false);assert.equal(ok.remoteBytesVerified,false);
for(const v of [[],[rows[0]],rows.slice().reverse(),[...rows,rows[0]],[{...rows[0],version:"20261208000100"},rows[1]],[{...rows[0],name:"changed"},rows[1]],[{...rows[0],token:"not allowed"},rows[1]]])assert.equal(review(v).status,"blocked");
console.log("Hosted migration history checks passed; actual provider evidence must be supplied separately");
