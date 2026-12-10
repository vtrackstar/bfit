// Node bridge for isolated SQLite shared-authority rehearsal. No HTTP.
import {createHash} from "node:crypto";
import {reviewAdvancedAppend} from "./advanced-shared-admission.fixture.mjs";
const parts=[];let size=0;
for await(const c of process.stdin){size+=c.length;if(size>16*1024*1024)throw Error("input bound");parts.push(c);}
const {request,observed}=JSON.parse(Buffer.concat(parts).toString("utf8"));
const result=reviewAdvancedAppend(request,observed,{fictional:true,digest:s=>createHash("sha256").update(s,"utf8").digest("hex")});
process.stdout.write(JSON.stringify(result));
