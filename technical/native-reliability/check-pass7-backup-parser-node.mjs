// Browser-independent backup decoder/structural gate. A deliberately unavailable
// database proves invalid files fail before attempting authority inspection.
// This does not qualify IndexedDB, restore, or the browser integration.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {reviewBackup} from "./local-record-backup.fixture.mjs";
Object.defineProperty(globalThis,"location",{value:{origin:"http://127.0.0.1:8765",hostname:"127.0.0.1",protocol:"http:"},configurable:true});
let opens=0,checks=0;
const unavailable={open(){opens++;throw Error("Fixture storage unavailable");}};
const id="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
const receipt=(id,revision,action)=>["bfit-fixture-receipt:"+id,JSON.stringify({id,revision,action:JSON.stringify(action)})];
const snapshot={schema:1,revision:2,quarantined:true,rows:[receipt(id,1,{method:"create",profile:{note:"Café �"}}),receipt(other,2,{method:"snapshot-draft",guide:"first-push-up"})]};
const payload={kind:"bfit-local-fixture-evidence",version:1,trainingAuthorized:false,restoreAuthorized:false,snapshot};
const encode=p=>JSON.stringify({payload:p,sha256:createHash("sha256").update(JSON.stringify(p)).digest("hex")});
const valid=encode(payload),asBlob=x=>new Blob([x]);
async function accept(label,p){
 const before=opens,r=await reviewBackup(unavailable,asBlob(encode(p)));
 assert.equal(opens,before+1,label);assert.equal(r.status,"destination-needs-review",label);assert(!r.restoreAuthorized&&!r.trainingAuthorized&&!r.completeHistoryProven&&!r.nativeValidationVerified,label);checks++;
}
async function reject(label,b){
 const before=opens;await assert.rejects(()=>reviewBackup(unavailable,b),undefined,label);assert.equal(opens,before,label+" rejected before database inspection");checks++;
}
await accept("canonical Unicode",payload);
await accept("empty historical rows",{...payload,snapshot:{schema:1,revision:0,quarantined:false,rows:[]}});
await reject("empty file",new Blob([]));
await reject("wrong input",valid);
await reject("BOM",new Blob([new Uint8Array([239,187,191]),valid]));
const bytes=new TextEncoder().encode(valid),i=bytes.findIndex((x,j)=>x===239&&bytes[j+1]===191&&bytes[j+2]===189);assert(i>=0);
await reject("invalid UTF8 that would decode to same replacement character",new Blob([bytes.slice(0,i),new Uint8Array([255]),bytes.slice(i+3)]));
await reject("trailing newline",asBlob(valid+"\n"));
await reject("changed checksum",asBlob(valid.replace("Café","Cafe")));
await reject("claim of restore authority",asBlob(encode({...payload,restoreAuthorized:true})));
await reject("claim of training authority",asBlob(encode({...payload,trainingAuthorized:true})));
await reject("unknown envelope property",asBlob(JSON.stringify({...JSON.parse(valid),extra:true})));
for(const [label,rows] of [
 ["duplicate revision",[snapshot.rows[0],receipt(other,1,{method:"start"})]],
 ["duplicate row", [snapshot.rows[0],snapshot.rows[0]]],
 ["future revision",[snapshot.rows[0],receipt(other,3,{method:"start"})]],
 ["invalid revision",[snapshot.rows[0],receipt(other,0,{method:"start"})]],
 ["coaching receipt",[snapshot.rows[0],receipt(other,2,{method:"coaching-transition"})]],
 ["video receipt",[snapshot.rows[0],receipt(other,2,{method:"video-transition"})]],
 ["private plan receipt",[snapshot.rows[0],receipt(other,2,{method:"activate"})]],
 ["unrecognized local method",[snapshot.rows[0],receipt(other,2,{method:"unknown"})]],
 ["wrong guide",[snapshot.rows[0],receipt(other,2,{method:"snapshot-draft",guide:"coaching"})]],
 ["private row",[snapshot.rows[0],["bfit-fixture-coaching-v1","{}"]]],
 ["additional receipt field",[snapshot.rows[0],["bfit-fixture-receipt:"+other,JSON.stringify({id:other,action:'{"method":"start"}',revision:2,extra:true})]]],
 ["noncanonical action",[snapshot.rows[0],["bfit-fixture-receipt:"+other,JSON.stringify({id:other,action:'{"method":"start","method":"start"}',revision:2})]]]
])await reject(label,asBlob(encode({...payload,snapshot:{...snapshot,rows}})));
console.log(JSON.stringify({checks,storageInspections:opens,scope:"real decoder/receipt screening with deliberately unavailable database; not IndexedDB or restore qualification",releaseAdmission:false}));
