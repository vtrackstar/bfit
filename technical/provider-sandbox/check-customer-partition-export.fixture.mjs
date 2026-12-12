// Fictional disposable SQL readback; no live customer data or delivery.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewCurrentPartitionExport} from "./customer-partition-export-review.mjs";
import {reconstructStableNativeDiary} from "./customer-partitioned-diary.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const {subject,account,trustedHead,head,pages,context}=JSON.parse(readFileSync(0,"utf8"));
const readCurrent=async ordinal=>structuredClone(ordinal===-1?head:pages[ordinal]);
const args={subject,account,trustedHead,expectedContext:context,readCurrent,readContext:async()=>structuredClone(context)};
const r=await reviewCurrentPartitionExport(args);
assert.equal(r.status,"current-partition-export-reviewed");
const native=JSON.parse(await reconstructStableNativeDiary({subject,manifestRaw:head.manifestRaw, trustedManifestDigest:trustedHead.manifestDigest,pages:pages.map(p=>[p.digest,p.raw])}));
assert.deepEqual(r.archive.nutrition,native.nutrition);
assert.deepEqual(r.archive.habits,native.habits);
assert.deepEqual(r.archive.workouts,JSON.parse(head.rootRaw).workouts.map(([key,raw])=>({key,state:JSON.parse(raw)})));
assert.equal(r.historyComplete,false);assert.equal(r.deliveryAuthorized,false);assert.equal(r.restoreAuthorized,false);
const held=async overrides=>{const result=await reviewCurrentPartitionExport({...args,...overrides});assert.equal(result.status,"review-required");assert.equal(Object.hasOwn(result,"archive"),false);};
await held({account:"11111111-1111-4111-8111-111111111111"});
await held({trustedHead:{...trustedHead,digest:"0".repeat(64)}});
await held({trustedHead:{...trustedHead,manifestDigest:"0".repeat(64)}});
await held({readCurrent:async i=>i===0?null:readCurrent(i)});
await held({readCurrent:async i=>i===0?{...pages[0],raw:"{}"}:readCurrent(i)});
await held({readCurrent:async i=>i===0?{...pages[0],ordinal:1}:readCurrent(i)});
await held({readContext:async()=>({...context,lifecycle:"deletion-pending"})});
let n=0;await held({readContext:async()=>({...context,epoch:context.epoch+(n++?1:0)})});
let roots=0;await held({readCurrent:async i=>i===-1&&roots++?{status:"review-required"}:readCurrent(i)});
let sessions=0;await held({readContext:async()=>({...context,session:sessions++?"11111111-1111-4111-8111-111111111111":context.session})});
const paused={...context,lifecycle:"paused"};
assert.equal((await reviewCurrentPartitionExport({...args,expectedContext:paused,readContext:async()=>paused})).status,"current-partition-export-reviewed");
console.log("BFIT_PARTITION_EXPORT_REVIEW_PASS; exact current SQL readback; ten denials; paused context; no delivery or restore");

const {createPrivatePartitionExportDelivery}=await import("./customer-partition-export-delivery-candidate.mjs");
const {sha}=await import("./customer-edge-native-replay.mjs");
const sessionRef="fixture-export-session",session={subject,account,session:context.session};
const request={operation:"current-training-export",account,explicit:true,confirmation:"fixture-one-use"};
const binding={sessionRef,...session,operation:request.operation,requestDigest:await sha(JSON.stringify({operation:request.operation,account,explicit:true}))};
const packet={status:"partition-export-context-ready",context,trustedHead,releaseAdmission:false};
function setup(overrides={}){
 let used=false;
 const deps={enabled:true,resolveSession:async ref=>ref===sessionRef?session:null,
 consumeConfirmation:async(ticket,b)=>{if(used||ticket!==request.confirmation||JSON.stringify(b)!==JSON.stringify(binding))return false;used=true;return true;},
 discoverContext:async()=>structuredClone(packet),readCurrent:async(s,h,i)=>readCurrent(i),...overrides};
 return createPrivatePartitionExportDelivery(deps);
}
const deliver=setup(),delivered=await deliver(sessionRef,request);
assert.equal(delivered.status,"current-export-delivery-ready");
assert.deepEqual(JSON.parse(delivered.body),r.archive);
assert.equal(delivered.archiveDigest,await sha(delivered.body));
assert.equal(delivered.cacheControl,"no-store, private");
assert.equal(delivered.restoreAuthorized,false);
const denial=async result=>{assert.equal(result.status,"review-required");assert.equal(Object.hasOwn(result,"body"),false);};
await denial(await deliver(sessionRef,request));
await denial(await setup({enabled:false})(sessionRef,request));
await denial(await setup()("invalid-session",request));
await denial(await setup()(sessionRef,{...request,explicit:false}));
await denial(await setup()(sessionRef,{...request,account:"11111111-1111-4111-8111-111111111111"}));
await denial(await setup()(sessionRef,{...request,confirmation:"wrong"}));
await denial(await setup()(sessionRef,{...request,extra:true}));
await denial(await setup({readCurrent:async(s,h,i)=>i===0?null:readCurrent(i)})(sessionRef,request));
let calls=0;
await denial(await setup({discoverContext:async()=>++calls>=5?{status:"review-required"}:structuredClone(packet)})(sessionRef,request));
let checks=0;
await denial(await setup({resolveSession:async()=>++checks>=5?null:session})(sessionRef,request));
console.log("BFIT_PARTITION_EXPORT_DELIVERY_PASS; exact bytes; ten denials including replay and final context; simulated transport only");

const {createPrivatePartitionExportService}=await import("./customer-partition-export-service-candidate.mjs");
const {createCustomerEdgeTransactions}=await import("./customer-edge-transaction-candidate.mjs");
const fixtureClaims={sub:subject,session_id:context.session,iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:100,exp:200};
const identity={account,claims:fixtureClaims};
function serviceSetup(overrides={}){
 let consumed=false,opened=0;
 const deps={enabled:true,resolveSession:async ref=>ref===sessionRef?structuredClone(identity):null,
 consumeConfirmation:async(ticket,b)=>{if(consumed||ticket!==request.confirmation||JSON.stringify(b)!==JSON.stringify(binding))return false;consumed=true;return true;},
 transactions:{
  partitionExportContext:async cmd=>{opened++;assert.deepEqual(cmd,{claims:fixtureClaims,account});return structuredClone(packet);},
  partitionExportRead:async cmd=>{opened++;assert.deepEqual(cmd.claims,fixtureClaims);assert.equal(cmd.account,account);assert.deepEqual(cmd.trustedHead,trustedHead);return readCurrent(cmd.ordinal);}
 },...overrides};
 return {service:createPrivatePartitionExportService(deps),opened:()=>opened};
}
const svc=serviceSetup(),svcResult=await svc.service(sessionRef,request);
assert.equal(svcResult.status,"current-export-delivery-ready");assert.equal(svcResult.body,delivered.body);
assert(svc.opened()>pages.length);
await denial(await svc.service(sessionRef,request));
const disabledService=serviceSetup({enabled:false});await denial(await disabledService.service(sessionRef,request));assert.equal(disabledService.opened(),0);
await denial(await serviceSetup().service(sessionRef,{...request,claims:fixtureClaims}));
await denial(await serviceSetup({resolveSession:async()=>({...identity,account:"11111111-1111-4111-8111-111111111111"})}).service(sessionRef,request));
let serviceResolutions=0;
await denial(await serviceSetup({resolveSession:async()=>++serviceResolutions>5?{...identity,claims:{...fixtureClaims,session_id:"11111111-1111-4111-8111-111111111111"}}:identity}).service(sessionRef,request));
let connections=0;
const disabledTransactions=createCustomerEdgeTransactions({enabled:true,connectLane:async()=>{connections++;throw Error("unexpected connection");}});
await denial(await serviceSetup({transactions:disabledTransactions}).service(sessionRef,request));assert.equal(connections,0);
const guardedTransactions=createCustomerEdgeTransactions({enabled:true,partitionExportEnabled:true,connectLane:async()=>{connections++;throw Error("fixture connection held");}});
await denial(await guardedTransactions.partitionExportContext({claims:fixtureClaims,account,extra:true}));
await denial(await guardedTransactions.partitionExportRead({claims:fixtureClaims,account,trustedHead,ordinal:4096}));
assert.equal(connections,0);
await denial(await serviceSetup({transactions:guardedTransactions}).service(sessionRef,request));assert.equal(connections,1);
console.log("BFIT_PARTITION_EXPORT_SERVICE_PASS; exact composed delivery; replay, forged claims, session change, disabled lanes and invalid commands held; simulated database driver");
