import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {composeHistoricalAuthority,syntheticBilling} from "./unified-candidate.mjs";
import {withImportedSections} from "../personal-experience/plus-imported-sections.mjs";
import {renderComprehensivePdf} from "../personal-experience/plus-report-pdf.mjs";
import {renderComprehensiveXlsx} from "../personal-experience/plus-report-xlsx.mjs";
import {createReportDelivery} from "../personal-experience/plus-report-delivery.mjs";
import {beginHistoricalImport,previewHistoricalImportAction,confirmHistoricalImportAction} from "../workout-import/history-import-workflow.mjs";
import {emptyHistoricalLedger} from "../workout-import/history-ledger-candidate.mjs";
import {previewLedgerBackedDuplicateReview,confirmLedgerBackedDuplicateReview} from "../workout-import/history-integration-candidate.mjs";
export async function exerciseComposition(base,args){
 const catalog={schema_version:"1.1",entries:[{id:"BFIT-00026",name:"Dumbbell Bench Press",aliases:["DB Bench Press"],readiness:"Beginner"}]};
 const text="12/2/2026\nDB Bench Press\n2 sets of 10 at 50 lb";
 let state=beginHistoricalImport(text,catalog);
 function apply(type,args){
  const action=previewHistoricalImportAction(state,{type,args,expectedRevision:state.revision},{});
  state=confirmHistoricalImportAction(state,action,{},{confirmed:true});
 }
 apply("begin-mapping");
 apply("mapping",{groupKey:state.mapping.groups[0].key,exerciseId:"BFIT-00026",scope:"remaining"});
 apply("build-draft",{approvedLines:[3],dateByLine:{1:"2026-12-02"},loadBasisByLine:{3:"per-implement"}});
 const draft=state;
 const empty=emptyHistoricalLedger();
 state=confirmLedgerBackedDuplicateReview(state,previewLedgerBackedDuplicateReview(state,empty),empty,{confirmed:true});
 let now=10;
 const clock=()=>now;
 const billing=syntheticBilling({clock,bindings:[{ownerId:"a",customer:"test-c",subscription:"test-s"}],
  verifyAndReconcile:(raw,sig)=>{assert.equal(sig,"test-only");return JSON.parse(new TextDecoder().decode(raw));}});
 const event=(revision,status="active",changes={},sig="test-only")=>billing.receive(new TextEncoder().encode(JSON.stringify({
  mode:"synthetic",customer:"test-c",subscription:"test-s",product:"personal-plus",cents:499,currency:"USD",until:100,
  id:"fixture-"+revision,revision,state:status,...changes})),sig);
 await assert.rejects(event(1,"active",{},"invalid"));
 await assert.rejects(event(1,"active",{customer:"other"}));
 assert.equal(await event(1),"recorded");assert.equal(await event(1),"duplicate");
 await assert.rejects(event(1,"failed"));
 assert.equal(billing.checkout().status,"provider-disabled");assert.equal(billing.portal().status,"provider-disabled");
 const identity={status:"verified",ownerId:"a",sessionBinding:"s",epoch:1};
 const row={...identity,trainingConsent:true,lifecycle:"active",quarantined:false,revision:7,nativeComparisonComplete:true,nativeComparableCount:0,
  native:[],nutrition:["retained"]};
 const get=()=>({...row,grant:billing.grant("a","s","historical-import")});
 let race=()=>{};
 // Simulate an atomic host decision without opening a second history database.
 const authority={read:get,transact:async(binding,revision,decide)=>{
  race();assert.equal(revision,row.revision);
  const patch=decide(get());assert.equal(patch.family,"imported-history-v1");
  row.history=patch.value;return {committed:true,revision:++row.revision};
 }};
 const ports={authority,session:()=>identity,catalog,clock};
 await assert.rejects(composeHistoricalAuthority(ports).records());
 await assert.rejects(composeHistoricalAuthority({...ports,enabled:true}).comparison());
 const api=composeHistoricalAuthority({...ports,enabled:true,fixtureMode:true});
 row.nativeComparableCount=1;await assert.rejects(api.preview(state,{batchId:"hold"}));row.nativeComparableCount=0;
 row.native=[{id:"native-1",date:"2026-12-02",entries:[{exerciseId:"BFIT-00026",reps:10,role:"unknown",sideBasis:null,sideReps:null,repSegments:null,load:{amount:50,unit:"lb",basis:"per-implement"},height:null}]}];
 row.nativeComparableCount=1;
 const ctx=await api.comparison();
 const duplicate=previewHistoricalImportAction(draft,{type:"begin-duplicates",args:{historyRevision:0},expectedRevision:draft.revision},ctx);
 const compared=confirmHistoricalImportAction(draft,duplicate,ctx,{confirmed:true});
 assert.equal(compared.duplicates.groups.length,1);
 await assert.rejects(api.preview(state,{batchId:"import-native-01"}));
 const choice=previewHistoricalImportAction(compared,{type:"duplicate",args:{sourceDateLine:1,choice:"keep-both",scope:"one"},expectedRevision:compared.revision},ctx);
 const both=confirmHistoricalImportAction(compared,choice,ctx,{confirmed:true});
 const nativeTicket=await api.preview(both,{batchId:"import-native-01"});
 row.native[0].entries[0].reps=9;
 await assert.rejects(api.save(both,nativeTicket,{confirmed:true}));
 await assert.rejects(api.preview(both,{batchId:"import-native-01"}));
 row.native=[];row.nativeComparableCount=0;
 const ticket=await api.preview(state,{batchId:"import-unified-01"});
 const save=()=>api.save(state,ticket,{confirmed:true});
 await assert.rejects(api.save(state,ticket,{confirmed:false}));
 identity.ownerId="b";await assert.rejects(save());identity.ownerId="a";
 race=()=>{row.trainingConsent=false};await assert.rejects(save());row.trainingConsent=true;race=()=>{};
 assert.equal(row.history,undefined);
 const results=await Promise.allSettled([save(),save()]);
 assert.equal(results.filter(r=>r.value?.status==="saved").length,1);
 await assert.rejects(save());assert.equal(row.revision,8);assert.deepEqual(row.native,[]);assert.deepEqual(row.nutrition,["retained"]);
 const family=await api.records();
 const source={ownerId:"a",sessionBinding:"s",catalog,importedHistory:family,observed:args.observed};
 const report=withImportedSections(base,source);
 assert.equal(report.tables.length,22);assert.equal(base.tables.length,15);
 assert.deepEqual(report.highlights,base.highlights);
 assert.equal((await api.progress(base.period)).results,2);
 assert.throws(()=>withImportedSections(base,{...source,ownerId:"b"}));
 assert.throws(()=>renderComprehensiveXlsx({...report,tables:report.tables.slice(1)}));
 for(const render of [renderComprehensivePdf,renderComprehensiveXlsx]){
  const bytes=render(report),content=new TextDecoder().decode(bytes);
  writeFileSync("artifacts/plus-report-candidate/imported."+(render===renderComprehensivePdf?"pdf":"xlsx"),bytes);
  assert(content.includes("Imported history summary"));assert(!content.includes("2 sets of 10 at 50 lb"));
 }
 const opts={enabled:true,fixtureMode:true,now:clock,readEpoch:()=>1,readAuthorizedGrant:()=>billing.grant("a","s","personal-reports"),
  readOwnedRecords:()=>({ownerId:"a",sessionBinding:"s",records:{status:"ready",revision:8}}),
  readPerformanceSource:()=>source,deriveProgress:args.derive};
 const request={format:"pdf",scope:"comprehensive",endDay:args.endDay};
 assert.equal((await createReportDelivery({...opts,fixtureMode:false}).prepare(request)).status,"unavailable");
 assert.equal((await createReportDelivery(opts).prepare(request)).status,"prepared");
 let reads=0;
 const stale=createReportDelivery({...opts,readPerformanceSource:()=>++reads===1?source:{...source,importedHistory:{...family,ledger:empty}}});
 assert.equal((await stale.prepare(request)).status,"unavailable");
 await event(2,"failed");assert.equal((await createReportDelivery(opts).prepare(request)).status,"unavailable");
 await event(3,"renewed");await event(4,"cancel-at-end");
 assert(billing.grant("a","s","historical-import"));now=100;assert.equal(billing.grant("a","s","historical-import"),null);
 await event(5,"cancelled");await assert.rejects(event(2,"renewed",{id:"older"}));
 assert.deepEqual((await api.records()).ledger,family.ledger);
 await assert.rejects(api.preview(state,{batchId:"second"}));
 // Even after cancellation the owner may export and verify existing records.
 const oldLocation=globalThis.location;
 try{
  globalThis.location={origin:"https://synthetic.example"};
  const passphrase="Synthetic closed beta export only";
  await assert.rejects(api.backup({passphrase}));
  const created=await api.backup({explicit:true,passphrase});
  const fileText=JSON.stringify(created.envelope);
  assert(!fileText.includes("DB Bench Press"));
  const verify=()=>api.backup({explicit:true,passphrase,fileText});
  assert.equal((await verify()).status,"backup-verified");
  await assert.rejects(api.backup({explicit:true,passphrase:"Another invalid test password",fileText}));
  identity.ownerId=row.ownerId="other";await assert.rejects(verify());
  identity.ownerId=row.ownerId="a";row.revision++;await assert.rejects(verify());
  console.log("PASS historical encrypted export after cancellation, wrong passphrase, owner and revision rejection");
 }finally{if(oldLocation===undefined)delete globalThis.location;else globalThis.location=oldLocation;}
 row.lifecycle="deleted";await assert.rejects(api.records());
 console.log("PASS unified review: atomic host contract, replay, isolation, consent race, billing transitions, imported PDF/XLSX, stale report denial");
}
