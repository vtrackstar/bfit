import assert from "node:assert/strict";
import {createReportDelivery} from "./plus-report-delivery.mjs";
const period={startDay:"2026-12-01",endDay:"2027-01-01"},stamp="2026-12-05T11:00:00.000Z";
const grant={status:"authorized",feature:"personal-reports",ownerId:"a",sessionBinding:"s1",entitlementRevision:3,formats:["xlsx","print","pdf"],checkedAtMs:0,validUntilMs:1000};
const record={ownerId:"a",sessionBinding:"s1",records:{status:"ready",revision:9,attempts:[{id:"fixture",status:"completed",startedAt:"2026-12-05T10:00:00.000Z",completedAt:stamp,entries:[]}]}};
let epoch=0,time=10,grantCalls=0,readCalls=0;
const adapters={readAuthorizedGrant:async()=>{grantCalls++;return grant;},readOwnedRecords:async()=>{readCalls++;return record;},readEpoch:()=>epoch,now:()=>time};
const disabled=createReportDelivery(adapters);assert.equal((await disabled.prepare({format:"xlsx",period})).status,"unavailable");assert.equal(grantCalls,0);assert.equal(readCalls,0);
const good=createReportDelivery({...adapters,enabled:true});
const result=await good.prepare({format:"xlsx",period});assert.equal(result.status,"prepared");assert(result.filename.endsWith(".xlsx"));assert.equal(new DataView(result.bytes.buffer).getUint32(0,true),0x04034b50);assert.equal(grantCalls,2);assert.equal(readCalls,2);
const print=await good.prepare({format:"print",period});assert.equal(print.status,"prepared");assert.match(new TextDecoder().decode(print.bytes),/Recorded training review/);
const pdf=await good.prepare({format:"pdf",period});assert.equal(pdf.status,"prepared");assert.equal(pdf.mime,"application/pdf");assert(pdf.filename.endsWith(".pdf"));assert.match(new TextDecoder().decode(pdf.bytes),/^%PDF-1.4/);
for(const invalid of [{...grant,status:"pending"},{...grant,ownerId:""},{...grant,validUntilMs:10},{...grant,formats:["print"]},{...grant,feature:"other"}]){
 const h=createReportDelivery({...adapters,enabled:true,readAuthorizedGrant:async()=>invalid});const r=await h.prepare({format:"xlsx",period});assert.equal(r.status,"unavailable");assert(!Object.hasOwn(r,"bytes"));
}
for(const changed of [{...grant,ownerId:"b"},{...grant,sessionBinding:"s2"},{...grant,entitlementRevision:4},{...grant,status:"expired"}]){
 let calls=0;const h=createReportDelivery({...adapters,enabled:true,readAuthorizedGrant:async()=>++calls===1?grant:changed});assert.equal((await h.prepare({format:"xlsx",period})).status,"unavailable");
}
for(const changed of [{...record,ownerId:"b"},{...record,sessionBinding:"s2"},{...record,records:{...record.records,revision:10}}]){
 let calls=0;const h=createReportDelivery({...adapters,enabled:true,readOwnedRecords:async()=>++calls===1?record:changed});assert.equal((await h.prepare({format:"xlsx",period})).status,"unavailable");
}
let resolve;const pending=createReportDelivery({...adapters,enabled:true,readAuthorizedGrant:()=>new Promise(r=>resolve=r)});
const task=pending.prepare({format:"xlsx",period});pending.cancel();resolve(grant);assert.equal((await task).status,"unavailable");
const stale=createReportDelivery({...adapters,enabled:true,readOwnedRecords:async()=>{epoch++;return record;}});assert.equal((await stale.prepare({format:"xlsx",period})).status,"unavailable");
const expiry=createReportDelivery({...adapters,enabled:true,readOwnedRecords:async()=>{time=1001;return record;}});assert.equal((await expiry.prepare({format:"xlsx",period})).status,"unavailable");
good.dispose();assert.equal((await good.prepare({format:"xlsx",period})).status,"unavailable");
console.log("Plus report delivery: disabled default, owner/session binding, repeat authorization and revision, expiry, cancellation and byte privacy passed");

import {demoPerformanceSource} from "./plus-comprehensive-demo.mjs";
const sample=demoPerformanceSource(record.records);
const approved={...grant,feature:"advanced-insights",formats:["insights"],synthetic:true};
const request={scope:"comprehensive",format:"insights",endDay:"2026-12-31"};
const run=(options={})=>createReportDelivery({...adapters,enabled:true,fixtureMode:true,now:()=>12,
 readAuthorizedGrant:({feature})=>feature==="advanced-insights"?approved:null,
 readPerformanceSource:()=>({...sample,ownerId:"a",sessionBinding:"s1"}),deriveProgress:sample.derive,...options}).prepare(request);
const prepared=await run();
assert.equal(prepared.status,"prepared");
assert.equal(prepared.view.trends.nutrition.rows[0].current,15);
assert.equal(prepared.view.trends.nutrition.rows[0].prior,10);
assert.equal(prepared.view.trends.training.rows[0].current,1);
assert.equal(prepared.view.muscles.rows[0].sets,3);
assert(!("bytes" in prepared));
let calls=0;
for(const opts of [{enabled:false},{fixtureMode:false},{readAuthorizedGrant:()=>grant},
 {readAuthorizedGrant:()=>++calls===1?approved:null},{readPerformanceSource:()=>({...sample,ownerId:"other",sessionBinding:"s1"})},
 {readOwnedRecords:()=>({...record,sessionBinding:"old"})}]){
 const denied=await run(opts);
 assert.equal(denied.status,"unavailable");assert(!("view" in denied));
}
console.log("PASS dedicated Insights authorization and same-revision training and nutrition comparisons");
