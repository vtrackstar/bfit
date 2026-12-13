// Private Chromium fixture using real IndexedDB, isolated browser contexts,
// and synthetic receipt transport. No hosted endpoints or customer data.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium} from "playwright";
assert.equal(process.env.CI,"true");
const module=readFileSync(new URL("./customer-browser-receipt-outbox-candidate.mjs",import.meta.url));
let transportCalls=0;
const server=createServer(async(req,res)=>{
 if(req.url==="/module.mjs"){res.writeHead(200,{"content-type":"text/javascript"});res.end(module);}
 else if(req.url==="/"){res.writeHead(200,{"content-type":"text/html"});res.end("<!doctype html><title>Private recovery fixture</title>");}
 else if(req.url==="/bfit/api/customer-service"&&req.method==="POST"){
  let body="";for await(const chunk of req){body+=chunk;if(body.length>4096){res.writeHead(413);res.end();return;}}
  transportCalls++;
  const valid=body===JSON.stringify(intent)&&req.headers["content-type"]==="application/json";
  res.writeHead(valid?200:409,{"content-type":"application/json","cache-control":"no-store"});
  res.end(JSON.stringify(valid?receipt:{status:"review-required",releaseAdmission:false}));
 }
 else{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+server.address().port;
const evidence=process.env.BFIT_BROWSER_RECEIPT_EVIDENCE==="1"?
 JSON.parse(readFileSync(process.env.RUNNER_TEMP+"/bfit-browser-receipt-evidence.json","utf8")):null;
const scope=evidence?.scope??{subject:"11111111-1111-4111-8111-111111111111",account:"22222222-2222-4222-8222-222222222222"};
const intent=evidence?.intent??{operation:"increment-receipt",account:scope.account,request:"33333333-3333-4333-8333-333333333333",baseRevision:1,baseDigest:"a".repeat(64),nextDigest:"b".repeat(64),sourceDigest:"c".repeat(64)};
const receipt=evidence?.receipt??{status:"receipt-verified",revision:2,digest:intent.nextDigest,releaseAdmission:false};
const head=evidence?.head??{...scope,revision:2,digest:receipt.digest};
assert.deepEqual(head,{...scope,revision:receipt.revision,digest:receipt.digest});
let browser;
try{
 browser=await chromium.launch();
 const a=await browser.newContext(),b=await browser.newContext();
 let p=await a.newPage();await p.goto(url);const peer=await b.newPage();await peer.goto(url);
 const setup=async page=>page.evaluate(async scope=>{
  const m=await import("/module.mjs");globalThis.q=m.createCustomerReceiptOutbox(scope);globalThis.recover=m.recoverCustomerReceipt;globalThis.submit=m.submitCustomerConfirmedWrite;
 },scope);
 await setup(p);await setup(peer);
 // Scope discovery must be fresh and bounded before any account-bound
 // IndexedDB access. Synthetic responses exercise only the browser parser.
 const scopeCases=await p.evaluate(async scope=>{
  const {readCustomerReceiptScope}=await import("/module.mjs");
  const value={status:"receipt-scope-verified",scope,releaseAdmission:false};
  const headers={"content-type":"application/json","cache-control":"private, no-store"};
  const cases=[new Response(JSON.stringify(value),{headers}),new Response(JSON.stringify(value),{headers:{"content-type":"application/json","cache-control":"max-age=60"}}),new Response(JSON.stringify(value),{headers:{"content-type":"text/plain","cache-control":"no-store"}}),new Response(JSON.stringify({...value,releaseAdmission:true}),{headers}),new Response(JSON.stringify({...value,scope:{...scope,subject:scope.account}}),{headers}),new Response(JSON.stringify(value)+" ".repeat(2048),{headers}),new Response(new Uint8Array([0xff]),{headers}),new Response(null,{status:503})];
  const results=[];for(const response of cases)results.push(await readCustomerReceiptScope({fetcher:async(path,opts)=>{if(path!=="/bfit/api/customer-auth/receipt-scope"||opts.method!=="POST"||opts.cache!=="no-store"||opts.credentials!=="same-origin"||!opts.signal)throw Error("scope request");return response;}}));
  return results;
 },scope);
 assert.deepEqual(scopeCases,[scope,null,null,null,null,null,null,null]);
 // Independent export contract, before the longer live browser/database
 // fixture. This synthetic transport exercises only the browser verifier;
 // actual semantic replay and file delivery remain separate integration gates.
 const journalExport=await p.evaluate(async scope=>{
  const {createAccountJournalTransport}=await import("/module.mjs");
  const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)))),v=>v.toString(16).padStart(2,"0")).join("");
  const workspace={tenant:"fixture-bfit-personal",subject:"fixture-"+(await digest(["bfit-workspace-scope-v1",scope.account,0])).slice(0,48),epoch:1};
  const commands=[{id:"fixture-export-test",epoch:1,expectedVersion:0,type:"pause",date:"2027-09-01"}];
  const base={status:"journal-verified",account:scope.account,revision:5,digest:"a".repeat(64),identityRevision:2,consentRevision:1,epoch:2,version:1,journalDigest:await digest([workspace,commands]),commands,releaseAdmission:false};
  const headers={"content-type":"application/json","cache-control":"private, no-store"};
  const output=[];
  for(const mode of ["valid","no-consent","bad-digest","changed-head","changed-lifecycle","scope-switch","replay-denied"]){
   let reads=0;const operations=[];
   const fetcher=async(path,opts)=>{
    if(opts.method!=="POST"||opts.credentials!=="same-origin"||opts.cache!=="no-store")throw Error("unsafe request");
    if(path==="/bfit/api/customer-auth/receipt-scope"){
     if(opts.body!==undefined)throw Error("scope body");
     const current=mode==="scope-switch"&&reads===2?{...scope,account:"99999999-9999-4999-8999-999999999999"}:scope;
     return new Response(JSON.stringify({status:"receipt-scope-verified",scope:current,releaseAdmission:false}),{headers});
    }
    if(path!=="/bfit/api/customer-service")throw Error("unexpected endpoint");
    const request=JSON.parse(opts.body);operations.push(request.operation);
    if(JSON.stringify(request)!==JSON.stringify({operation:"journal-read",account:scope.account,explicitTraining:true}))throw Error("non-read request");
    reads++;
    const reply=structuredClone(base);
    if(mode==="bad-digest")reply.journalDigest="0".repeat(64);
    if(mode==="changed-head"&&reads===2){reply.revision++;reply.digest="b".repeat(64);}
    if(mode==="changed-lifecycle"&&reads===2)reply.consentRevision++;
    return new Response(JSON.stringify(reply),{headers});
   };
   const adapter=await createAccountJournalTransport({scope,explicitTraining:true,fetcher,replayWorkspace:input=>{
    if(JSON.stringify(input.scope)!==JSON.stringify(workspace)||JSON.stringify(input.history)!==JSON.stringify(commands)||mode==="replay-denied")return {status:"review"};
    return {status:"fixture-workspace-report",version:1,trainingAuthorized:false};
   }});
   try{
    const value=await adapter.exportJournal({explicit:mode!=="no-consent"});
    output.push({mode,ok:JSON.stringify(value)===JSON.stringify({schema:"bfit-account-journal-export-v1",version:1,scope:workspace,journalDigest:base.journalDigest,commands}),operations});
   }catch{output.push({mode,ok:false,operations});}
  }
  return output;
 },scope);
 assert.deepEqual(journalExport,[
  {mode:"valid",ok:true,operations:["journal-read","journal-read"]},
  {mode:"no-consent",ok:false,operations:[]},
  {mode:"bad-digest",ok:false,operations:["journal-read"]},
  {mode:"changed-head",ok:false,operations:["journal-read","journal-read"]},
  {mode:"changed-lifecycle",ok:false,operations:["journal-read","journal-read"]},
  {mode:"scope-switch",ok:false,operations:["journal-read","journal-read"]},
  {mode:"replay-denied",ok:false,operations:["journal-read"]}
 ]);
 console.log("BFIT_JOURNAL_EXPORT_CONTRACT_PASS; explicit consent, digest, stable head/lifecycle, live scope and replay required; synthetic read-only transport");

 // Independent combined-export browser boundary. Fictional rows and
 // synthetic replay deliberately do not stand in for native validation.
 const combinedExportCases=await p.evaluate(async scope=>{
  const {createAccountJournalTransport}=await import("/module.mjs");
  const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)))),v=>v.toString(16).padStart(2,"0")).join("");
  const workspace={tenant:"fixture-bfit-personal",subject:"fixture-"+(await digest(["bfit-workspace-scope-v1",scope.account,0])).slice(0,48),epoch:1};
  const commands=[{id:"fixture-combined-export",epoch:1,expectedVersion:0,type:"pause",date:"2027-09-01"}];
  const rows=[["bfit-first-pushup-v1","{}"],["bfit-nutrition-v1:"+scope.subject,"{}"]];
  const archive={schema:"bfit-current-mixed-journal-export-v1",mixedRevision:5,mixedDigest:await digest(rows),rows,journal:{scope:workspace,version:1,journalDigest:await digest([workspace,commands]),commands}};
  const base={status:"journal-verified",account:scope.account,revision:5,digest:archive.mixedDigest,identityRevision:2,consentRevision:1,epoch:2,version:1,journalDigest:archive.journal.journalDigest,commands,releaseAdmission:false};
  const request={operation:"mixed-journal-export",account:scope.account,explicitTraining:true,explicitNutrition:true};
  const grant={status:"mixed-journal-export-ready",archiveDigest:await digest(archive),identityRevision:2,consentRevision:1,epoch:2,confirmation:"c".repeat(64),releaseAdmission:false};
  const headers={"content-type":"application/json","cache-control":"private, no-store"};
  const modes=["valid","no-training","no-nutrition","replay-denied","grant-denied","bad-grant-fence","scope-switch","bad-filename","cached","tampered-row","tampered-journal","bad-archive-digest","changed-head","changed-lifecycle","changed-journal"];
  const output=[];
  for(const independent of [false,true])for(const mode of modes){
   let reads=0,granted=false;const operations=[];
   const sentGrant={...grant};
   if(mode==="bad-grant-fence")sentGrant.epoch++;
   if(mode==="bad-archive-digest")sentGrant.archiveDigest="0".repeat(64);
   const fetcher=async(path,opts)=>{
    if(opts.method!=="POST"||opts.credentials!=="same-origin"||opts.cache!=="no-store"||opts.redirect!=="error"||!opts.signal)throw Error("unsafe request");
    if(path==="/bfit/api/customer-auth/receipt-scope"){
     if(opts.body!==undefined)throw Error("unexpected scope body");
     const current=mode==="scope-switch"&&granted?{...scope,account:"99999999-9999-4999-8999-999999999999"}:scope;
     return new Response(JSON.stringify({status:"receipt-scope-verified",scope:current,releaseAdmission:false}),{headers});
    }
    if(path!=="/bfit/api/customer-service")throw Error("unexpected endpoint");
    const body=JSON.parse(opts.body);operations.push(body.operation);
    if(body.operation==="journal-read"||body.operation==="mixed-journal-export-preview"){
     if(JSON.stringify(body)!==JSON.stringify(independent?{operation:"mixed-journal-export-preview",account:scope.account,explicitTraining:true,explicitNutrition:true}:{operation:"journal-read",account:scope.account,explicitTraining:true}))throw Error("read");
     reads++;
     const state=structuredClone(base);
     if(reads===2&&mode==="changed-head"){state.revision++;state.digest="b".repeat(64);}
     if(reads===2&&mode==="changed-lifecycle")state.consentRevision++;
     if(reads===2&&mode==="changed-journal"){
      state.commands.push({id:"fixture-new-command",epoch:1,expectedVersion:1,type:"resume",date:"2027-09-01"});
      state.version++;state.journalDigest=await digest([workspace,state.commands]);
     }
     const {commands:ignored,...meta}=state;
     return new Response(JSON.stringify(independent?{...meta,status:"mixed-journal-export-preview-ready",archiveDigest:grant.archiveDigest}:state),{headers});
    }
    if(body.operation==="confirm-training"){
     if(JSON.stringify(body)!==JSON.stringify({operation:"confirm-training",payload:request}))throw Error("confirmation");
     if(mode==="grant-denied")return new Response(null,{status:409});
     granted=true;
     return new Response(JSON.stringify(sentGrant),{headers});
    }
    const expected={...request,archiveDigest:sentGrant.archiveDigest,identityRevision:sentGrant.identityRevision,consentRevision:sentGrant.consentRevision,epoch:sentGrant.epoch,confirmation:sentGrant.confirmation};
    if(body.operation!=="mixed-journal-export"||JSON.stringify(body)!==JSON.stringify(expected))throw Error("delivery");
    const value=structuredClone(archive);
    if(mode==="tampered-row")value.rows[0][1]="{\"changed\":true}";
    if(mode==="tampered-journal")value.journal.commands[0].type="resume";
    return new Response(JSON.stringify(value),{headers:{...headers,
     "cache-control":mode==="cached"?"max-age=60":"private, no-store",
     "content-disposition":mode==="bad-filename"?'attachment; filename="unexpected.json"':'attachment; filename="bfit-current-training-journal.json"'}});
   };
   const adapter=await createAccountJournalTransport({scope,explicitTraining:true,fetcher,replayWorkspace:input=>JSON.stringify(input.scope)===JSON.stringify(workspace)&&JSON.stringify(input.history)===JSON.stringify(commands)&&mode!=="replay-denied"?{status:"fixture-workspace-report",version:1,trainingAuthorized:false}:{status:"review"}});
   try{
    const value=await adapter.exportCombined({explicitTraining:mode!=="no-training",explicitNutrition:mode!=="no-nutrition",independent});
    output.push({independent,mode,ok:JSON.stringify(value)===JSON.stringify(archive),operations});
   }catch{output.push({independent,mode,ok:false,operations});}
  }
  return output;
 },scope);
 const readOnly=["journal-read"],issued=[...readOnly,"confirm-training"],delivered=[...issued,"mixed-journal-export"],verified=[...delivered,"journal-read"];
 assert.deepEqual(combinedExportCases.filter(v=>!v.independent).map(({independent,...v})=>v),[
  {mode:"valid",ok:true,operations:verified},
  ...["no-training","no-nutrition"].map(mode=>({mode,ok:false,operations:[]})),
  {mode:"replay-denied",ok:false,operations:readOnly},
  ...["grant-denied","bad-grant-fence","scope-switch"].map(mode=>({mode,ok:false,operations:issued})),
  ...["bad-filename","cached","tampered-row","tampered-journal","bad-archive-digest"].map(mode=>({mode,ok:false,operations:delivered})),
  ...["changed-head","changed-lifecycle","changed-journal"].map(mode=>({mode,ok:false,operations:verified}))
 ]);
 const previewOnly=["mixed-journal-export-preview"],previewIssued=[...previewOnly,"confirm-training"],previewDelivered=[...previewIssued,"mixed-journal-export"],previewVerified=[...previewDelivered,"mixed-journal-export-preview"];
 assert.deepEqual(combinedExportCases.filter(v=>v.independent).map(({independent,...v})=>v),[
  {mode:"valid",ok:true,operations:previewVerified},
  ...["no-training","no-nutrition"].map(mode=>({mode,ok:false,operations:[]})),
  {mode:"replay-denied",ok:false,operations:previewDelivered},
  ...["grant-denied","bad-grant-fence","scope-switch"].map(mode=>({mode,ok:false,operations:previewIssued})),
  ...["bad-filename","cached","tampered-row","tampered-journal"].map(mode=>({mode,ok:false,operations:previewDelivered})),
  {mode:"bad-archive-digest",ok:false,operations:previewIssued},
  ...["changed-head","changed-lifecycle","changed-journal"].map(mode=>({mode,ok:false,operations:previewVerified}))
 ]);
 console.log("BFIT_INDEPENDENT_EXPORT_BROWSER_CONTRACT_PASS; fifteen preview-only synthetic cases; no active journal read or mutation");
 console.log("BFIT_COMBINED_EXPORT_BROWSER_CONTRACT_PASS; fifteen synthetic cases, explicit dual consent, live scope and grant fence, exact download bytes and final unchanged history; no hosted claims");


 assert.deepEqual(await p.evaluate(r=>q.reserve(r),intent),{intent,receipt:null});
 assert.equal(await peer.evaluate(()=>q.read()),null);
 assert.equal(await p.evaluate(async r=>{try{await q.reserve({...r,sourceDigest:"d".repeat(64)});return false;}catch{return true;}},intent),true);
 // A disconnected page cannot verify a receipt. Close it and reopen the
 // same browser storage context after reconnect without reseeding the queue.
 await a.setOffline(true);
 const lost=await p.evaluate(s=>recover({outbox:q,scope:s,readScope:async()=>s}),scope);
 assert.equal(lost.status,"review-required");
 await p.close();await a.setOffline(false);p=await a.newPage();await p.goto(url);await setup(p);
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 // Race reservations from two same-origin tabs; neither can overwrite the
 // existing request. A distinct account cannot see its pending metadata.
 const tab=await a.newPage();await tab.goto(url);await setup(tab);
 const races=await Promise.all([p,tab].map(page=>page.evaluate(async r=>{try{await q.reserve({...r,request:crypto.randomUUID()});return false;}catch{return true;}},intent)));
 assert.deepEqual(races,[true,true]);
 assert.equal(await p.evaluate(async s=>{const m=await import("/module.mjs");return m.createCustomerReceiptOutbox({...s,account:crypto.randomUUID()}).read();},scope),null);
 // Explicitly synthetic server replies: mismatches and session changes
 // must retain the unresolved request. No mutation endpoint is called.
 for(const altered of [{...receipt,digest:"d".repeat(64)},{...receipt,revision:3},{...receipt,releaseAdmission:true},{...receipt,extra:true}]){
  const r=await p.evaluate(async ({s,r})=>recover({outbox:q,scope:s,readScope:async()=>s,fetcher:async()=>new Response(JSON.stringify(r),{status:200,headers:{"content-type":"application/json","cache-control":"no-store"}})}),{s:scope,r:altered});
  assert.equal(r.status,"review-required");assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 }
 // A structurally valid receipt is insufficient if the transport is cached,
 // malformed, oversized or not an exact JSON response. Preserve intent.
 const transportDenials=await p.evaluate(async ({s,r})=>{
  const good={"content-type":"application/json","cache-control":"private, no-store"};
  const responses=[new Response(JSON.stringify(r)),new Response(JSON.stringify(r),{headers:{...good,"cache-control":"max-age=60"}}),new Response(JSON.stringify(r),{headers:{...good,"content-type":"text/plain"}}),new Response(JSON.stringify(r)+" ".repeat(2048),{headers:good}),new Response(new Uint8Array([0xff]),{headers:good})];
  const outcomes=[];for(const response of responses)outcomes.push(await recover({outbox:q,scope:s,readScope:async()=>s,fetcher:async()=>response}));return outcomes;
 },{s:scope,r:receipt});
 assert(transportDenials.every(x=>x.status==="review-required"));
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 const foreign=await p.evaluate(async ({s,r})=>{const wrong={...s,subject:crypto.randomUUID()};let called=false;
  const result=await recover({outbox:q,scope:wrong,readScope:async()=>wrong,fetcher:async()=>{called=true;return new Response(JSON.stringify(r),{status:200,headers:{"content-type":"application/json","cache-control":"no-store"}});}});
  return {result,called};},{s:scope,r:receipt});
 assert.deepEqual(foreign,{result:{status:"review-required"},called:false});
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 const switched=await p.evaluate(async ({s,r})=>{let n=0;return recover({outbox:q,scope:s,readScope:async()=>++n===1?s:{...s,account:crypto.randomUUID()},fetcher:async()=>new Response(JSON.stringify(r),{status:200,headers:{"content-type":"application/json","cache-control":"no-store"}})});},{s:scope,r:receipt});
 assert.equal(switched.status,"review-required");assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 // Account switches during the asynchronous IndexedDB read must prevent
 // dispatch, even if the original scope was valid on entry.
 const duringRead=await p.evaluate(async s=>{let changed=false,calls=0;
  const wrapped={...q,read:async()=>{const pending=await q.read();changed=true;return pending;}};
  const result=await recover({outbox:wrapped,scope:s,readScope:async()=>changed?{...s,account:crypto.randomUUID()}:s,fetcher:async()=>{calls++;throw Error("unexpected request");}});
  return {result,calls};},scope);
 assert.deepEqual(duringRead,{result:{status:"review-required"},calls:0});
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 // The exact receipt and intent must be captured before IndexedDB yields.
 // Neither a caller mutating an invalid proof nor another tab can replace
 // that evidence with a valid receipt during transaction startup.
 const acceptRace=await p.evaluate(async ({i,r})=>{
  const altered={...r,digest:"d".repeat(64)};
  const promise=q.accept(i,altered);altered.digest=r.digest;
  try{await promise;return false;}catch{return true;}
 },{i:intent,r:receipt});
 assert.equal(acceptRace,true);
 assert.deepEqual(await tab.evaluate(()=>q.read()),{intent,receipt:null});
 const intentRace=await p.evaluate(async ({i,r})=>{
  const altered={...i,request:crypto.randomUUID()};
  const promise=q.accept(altered,r);altered.request=i.request;
  try{await promise;return false;}catch{return true;}
 },{i:intent,r:receipt});
 assert.equal(intentRace,true);
 assert.deepEqual(await tab.evaluate(()=>q.read()),{intent,receipt:null});
 // A switch after the response but during the IndexedDB commit must not
 // report success to the next account. Preserve the verified receipt.
 const duringAccept=await p.evaluate(async ({s,r})=>{let changed=false;
  const wrapped={...q,accept:async(...args)=>{const saved=await q.accept(...args);changed=true;return saved;}};
  return recover({outbox:wrapped,scope:s,readScope:async()=>changed?{...s,account:crypto.randomUUID()}:s,fetcher:async()=>new Response(JSON.stringify(r),{status:200,headers:{"content-type":"application/json","cache-control":"no-store"}})});},{s:scope,r:receipt});
 assert.deepEqual(duringAccept,{status:"review-required"});
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt});
 const done=await p.evaluate(s=>recover({outbox:q,scope:s,readScope:async()=>s}),scope);
 assert.equal(transportCalls,1);
 assert.deepEqual(done,receipt);assert.deepEqual(await tab.evaluate(()=>q.read()),{intent,receipt});
 await p.reload();await setup(p);assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt});
 for(const h of [{...scope,revision:3,digest:receipt.digest},{...scope,revision:2,digest:"d".repeat(64)},{...scope,subject:peer.url(),revision:2,digest:receipt.digest}]){
  assert.equal(await p.evaluate(async ({i,h})=>{try{await q.retire(i,h);return false;}catch{return true;}},{i:intent,h}),true);
 }
 const retirementRace=await p.evaluate(async ({i,h})=>{
  const altered={...h,digest:"d".repeat(64)};
  const promise=q.retire(i,altered);altered.digest=h.digest;
  try{await promise;return false;}catch{return true;}
 },{i:intent,h:head});
 assert.equal(retirementRace,true);
 assert.deepEqual(await tab.evaluate(()=>q.read()),{intent,receipt});
 // A competing tab must not delete a newer intent with an old receipt.
 await p.evaluate(({i,h})=>q.retire(i,h),{i:intent,h:head});
 const replacement={...intent,request:"55555555-5555-4555-8555-555555555555"};
 await tab.evaluate(r=>q.reserveNew(r),replacement);
 assert.equal(await p.evaluate(async ({i,h})=>{try{await q.retire(i,h);return false;}catch{return true;}},{i:intent,h:head}),true);
 assert.deepEqual(await tab.evaluate(()=>q.read()),{intent:replacement,receipt:null});
 // Retire the synthetic replacement only after its own exact proof.
 await tab.evaluate(async ({i,r,h})=>{await q.accept(i,r);await q.retire(i,h);},{i:replacement,r:receipt,h:head});
 assert.equal(await tab.evaluate(()=>q.read()),null);assert.equal(await peer.evaluate(()=>q.read()),null);
 console.log("BFIT_RECEIPT_EVIDENCE_RACE_PASS; captured receipt, intent and readback; stale tab cannot clear replacement; separate contexts preserved");
 console.log("BFIT_BROWSER_RECEIPT_OUTBOX_PASS; real IndexedDB, offline page reopen, separate contexts, exact receipt and readback, no write transport, "+(evidence?"recorded disposable PostgreSQL receipt and head":"synthetic receipt")+"; live authenticated browser transport not qualified");
 // Exercise mixed initial intent in the existing single account slot, without
 // enabling a network route or using any real account data.
 const mixed={operation:"mixed-initial-receipt",account:scope.account,request:"66666666-6666-4666-8666-666666666666",sourceDigest:"e".repeat(64),nextDigest:intent.nextDigest};
 const mixedReceipt={status:"receipt-verified",...mixed,revision:1,digest:mixed.nextDigest,releaseAdmission:false};
 delete mixedReceipt.nextDigest;
 const mixedHead={...scope,operation:mixed.operation,request:mixed.request,sourceDigest:mixed.sourceDigest,revision:1,digest:mixed.nextDigest};
 await p.evaluate(i=>q.reserveNew(i),mixed);
 await p.reload();await setup(p);
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent:mixed,receipt:null});
 assert.deepEqual(await tab.evaluate(()=>q.read()),{intent:mixed,receipt:null});
 assert.equal(await peer.evaluate(()=>q.read()),null);
 const mixedDenials=await p.evaluate(async ({scope,mixed,intent,mixedReceipt})=>{
  const denied=async action=>{try{await action();return false;}catch{return true;}};
  let calls=0;
  const m=await import("/module.mjs");
  const nativeRecovery=await recover({outbox:q,scope,readScope:async()=>scope,fetcher:async()=>{calls++;throw Error("unexpected request");}});
  return {nativeRecovery,calls,otherIntent:await denied(()=>q.reserveNew(intent)),unboundReceipt:await denied(()=>q.accept(mixed,{status:"receipt-verified",revision:1,digest:mixed.nextDigest,releaseAdmission:false})),wrongSource:await denied(()=>q.accept(mixed,{...mixedReceipt,sourceDigest:"f".repeat(64)})),wrongRequest:await denied(()=>q.accept(mixed,{...mixedReceipt,request:crypto.randomUUID()}))};
 },{scope,mixed,intent,mixedReceipt});
 assert.deepEqual(mixedDenials,{nativeRecovery:{status:"review-required"},calls:0,otherIntent:true,unboundReceipt:true,wrongSource:true,wrongRequest:true});
 await tab.evaluate(({i,r})=>q.accept(i,r),{i:mixed,r:mixedReceipt});
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent:mixed,receipt:mixedReceipt});
 const retireDenials=await p.evaluate(async ({scope,mixed,mixedHead})=>{
  const denied=async h=>{try{await q.retire(mixed,h);return false;}catch{return true;}};
  return [await denied({...scope,revision:1,digest:mixed.nextDigest}),await denied({...mixedHead,sourceDigest:"f".repeat(64)}),await denied({...mixedHead,revision:2})];
 },{scope,mixed,mixedHead});
 assert.deepEqual(retireDenials,[true,true,true]);
 await p.evaluate(({i,h})=>q.retire(i,h),{i:mixed,h:mixedHead});
 assert.equal(await tab.evaluate(()=>q.read()),null);
 console.log("BFIT_MIXED_INITIAL_OUTBOX_PASS; persistent account slot; native transport held; bound mixed proof required; synthetic storage only");
 // Synthetic same-origin responses exercise the explicit mixed recovery
 // client, not the real server or any write transport.
 await p.evaluate(i=>q.reserveNew(i),mixed);
 const attempt=async mode=>p.evaluate(async ({scope,mixedReceipt,mixedHead,mode})=>{
  const {recoverMixedInitialReceipt}=await import("/module.mjs");
  const operations=[];
  const result=await recoverMixedInitialReceipt({outbox:q,scope,explicit:mode!=="implicit",fetcher:async(path,opts)=>{
   if(opts.method!=="POST"||opts.cache!=="no-store"||opts.credentials!=="same-origin")throw Error("request boundary");
   const headers={"content-type":"application/json","cache-control":"private, no-store"};
   if(path==="/bfit/api/customer-auth/receipt-scope")return new Response(JSON.stringify({status:"receipt-scope-verified",scope,releaseAdmission:false}),{headers});
   if(path!=="/bfit/api/customer-service")throw Error("unexpected path");
   const body=JSON.parse(opts.body);operations.push(body.operation);
   if(body.operation==="mixed-initial-receipt")return new Response(JSON.stringify(mixedReceipt),{headers});
   if(body.operation!=="current-mixed-initial-head")throw Error("unexpected operation");
   const value={status:"mixed-initial-head-verified",...mixedHead,releaseAdmission:false};
   if(mode==="stale")value.revision=2;
   return new Response(JSON.stringify(value),{headers});
  }});
  return {result,operations};
 },{scope,mixedReceipt,mixedHead,mode});
 assert.deepEqual(await attempt("implicit"),{result:{status:"review-required",releaseAdmission:false},operations:[]});
 assert.deepEqual(await attempt("stale"),{result:{status:"review-required",releaseAdmission:false},operations:["mixed-initial-receipt","current-mixed-initial-head"]});
 assert.deepEqual(await tab.evaluate(()=>q.read()),{intent:mixed,receipt:mixedReceipt});
 assert.deepEqual(await attempt("valid"),{result:{status:"receipt-reconciled",releaseAdmission:false},operations:["mixed-initial-receipt","current-mixed-initial-head"]});
 assert.equal(await tab.evaluate(()=>q.read()),null);
 console.log("BFIT_MIXED_INITIAL_BROWSER_RECOVERY_PASS; explicit read only; stale head holds persistent receipt; exact readback retires; synthetic transport");
 // Simulate a confirmed write that commits but loses its response. Two
 // tabs compete for the same intent; exactly one may issue a mutation.
 const request={...intent,operation:"increment",identityRevision:2,consentRevision:1,epoch:2,sourceRevision:3,explicit:true,source:"{}",confirmation:"fictional-ephemeral-grant"};
 const race=await Promise.all([p,tab].map(page=>page.evaluate(async ({s,r})=>{
  let writes=0;
  const result=await submit({outbox:q,scope:s,readScope:async()=>s,confirmedRequest:r,fetcher:async(path,opts)=>{
   if(JSON.parse(opts.body).operation!=="increment")throw Error("unexpected request");
   writes++;throw Error("simulated response loss after commit");
  }});
  return {result,writes};
 },{s:scope,r:request})));
 assert.equal(race.reduce((sum,v)=>sum+v.writes,0),1);
 assert(race.every(v=>v.result.status==="review-required"));
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 // Persisted content excludes the source and confirmation.
 assert(!JSON.stringify(await p.evaluate(()=>q.read())).includes(request.confirmation));
 await p.reload();await setup(p);
 const again=await p.evaluate(async ({s,r})=>{
  let calls=0;const result=await submit({outbox:q,scope:s,readScope:async()=>s,confirmedRequest:r,fetcher:async()=>{calls++;throw Error("unexpected");}});return {result,calls};
 },{s:scope,r:request});
 assert.equal(again.calls,0);assert.equal(again.result.status,"review-required");
 const recovered=await p.evaluate(s=>recover({outbox:q,scope:s,readScope:async()=>s}),scope);
 assert.deepEqual(recovered,receipt);
 await p.evaluate(({i,h})=>q.retire(i,h),{i:intent,h:head});
 // An invalid transport acknowledgement must never trigger receipt lookup
 // automatically or clear the stored intent. Recover explicitly afterward.
 const badAck=await p.evaluate(async ({s,r,receipt})=>{
  const ops=[];const result=await submit({outbox:q,scope:s,readScope:async()=>s,confirmedRequest:r,fetcher:async(path,opts)=>{
   ops.push(JSON.parse(opts.body).operation);return new Response(JSON.stringify({...receipt,status:"committed"}),{headers:{"content-type":"application/json","cache-control":"max-age=60"}});
  }});return {result,ops};
 },{s:scope,r:request,receipt});
 assert.deepEqual(badAck,{result:{status:"review-required",releaseAdmission:false},ops:["increment"]});
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 assert.deepEqual(await p.evaluate(s=>recover({outbox:q,scope:s,readScope:async()=>s}),scope),receipt);
 await p.evaluate(({i,h})=>q.retire(i,h),{i:intent,h:head});
 console.log("BFIT_RECEIPT_TRANSPORT_BOUNDARY_PASS; bounded noncached JSON, malformed and cached replies held, invalid acknowledgement retains intent; no automatic retry");
 // A successful mutation acknowledgement still requires an independent
 // receipt request, not a second mutation.
 const clean=await p.evaluate(async ({s,r,receipt})=>{
  const ops=[];const result=await submit({outbox:q,scope:s,readScope:async()=>s,confirmedRequest:r,fetcher:async(path,opts)=>{
   const body=JSON.parse(opts.body);ops.push(body.operation);
   return new Response(JSON.stringify(body.operation==="increment"?{...receipt,status:"committed"}:receipt),{status:200,headers:{"content-type":"application/json","cache-control":"no-store"}});
  }});return {result,ops};
 },{s:scope,r:request,receipt});
 assert.deepEqual(clean,{result:receipt,ops:["increment","increment-receipt"]});
 await p.evaluate(({i,h})=>q.retire(i,h),{i:intent,h:head});
 // An initial link with no committed receipt must remain held across a
 // page reload. Neither the initial mutation nor confirmation is replayed.
 const initialIntent={operation:"initial-receipt",account:scope.account,request:"44444444-4444-4444-8444-444444444444",nextDigest:intent.nextDigest};
 const initialRequest={operation:"initial-link",account:scope.account,request:initialIntent.request,nextDigest:initialIntent.nextDigest,identityRevision:2,consentRevision:1,epoch:2,sourceRevision:1,sourceDigest:intent.sourceDigest,explicit:true,source:"{}",confirmation:"fictional-initial-grant"};
 const initialReceipt={status:"receipt-verified",revision:1,digest:initialIntent.nextDigest,releaseAdmission:false};
 const firstAttempt=await p.evaluate(async ({s,r})=>submit({outbox:q,scope:s,readScope:async()=>s,confirmedRequest:r,fetcher:async()=>new Response(null,{status:409})}),{s:scope,r:initialRequest});
 assert.equal(firstAttempt.status,"review-required");
 await p.reload();await setup(p);
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent:initialIntent,receipt:null});
 const noReceipt=await p.evaluate(async ({s,r})=>{const ops=[];
  const fetcher=async(path,opts)=>{ops.push(JSON.parse(opts.body).operation);return new Response(null,{status:409});};
  const retry=await submit({outbox:q,scope:s,readScope:async()=>s,confirmedRequest:r,fetcher});
  const lookup=await recover({outbox:q,scope:s,readScope:async()=>s,fetcher});return {retry,lookup,ops};},{s:scope,r:initialRequest});
 assert.deepEqual(noReceipt,{retry:{status:"review-required",releaseAdmission:false},lookup:{status:"review-required"},ops:["initial-receipt"]});
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent:initialIntent,receipt:null});
 // The fixture supplies a later matching receipt, not permission to retry.
 const initialRecovered=await p.evaluate(async ({s,r})=>recover({outbox:q,scope:s,readScope:async()=>s,fetcher:async()=>new Response(JSON.stringify(r),{status:200,headers:{"content-type":"application/json","cache-control":"no-store"}})}),{s:scope,r:initialReceipt});
 assert.deepEqual(initialRecovered,initialReceipt);
 await p.evaluate(({i,h})=>q.retire(i,h),{i:initialIntent,h:{...scope,revision:1,digest:initialReceipt.digest}});
 assert.equal(await p.evaluate(()=>q.read()),null);
 console.log("BFIT_CONFIRMED_BROWSER_WRITE_BOUNDARY_PASS; atomic reservation; two tabs; lost response; no write retry; exact receipt lookup; synthetic writes; account switch fences and receipt-free initial link hold");
 // Use a disk-backed profile to prove recovery across actual Chromium
 // process termination, not just page reload or a fresh tab.
 const profile=mkdtempSync(join(tmpdir(),"bfit-receipt-profile-"));
 let persistent;
 try{
  persistent=await chromium.launchPersistentContext(profile,{headless:true});
  let first=persistent.pages()[0]??await persistent.newPage();
  await first.goto(url);await setup(first);
  await first.evaluate(r=>q.reserveNew(r),intent);
  await persistent.setOffline(true);
  assert.equal((await first.evaluate(s=>recover({outbox:q,scope:s,readScope:async()=>s}),scope)).status,"review-required");
  await persistent.close();persistent=null;
  persistent=await chromium.launchPersistentContext(profile,{headless:true});
  const next=persistent.pages()[0]??await persistent.newPage();
  await next.goto(url);await setup(next);
  assert.deepEqual(await next.evaluate(()=>q.read()),{intent,receipt:null});
  const result=await next.evaluate(s=>recover({outbox:q,scope:s,readScope:async()=>s}),scope);
  assert.deepEqual(result,receipt);
  await persistent.close();persistent=null;
  persistent=await chromium.launchPersistentContext(profile,{headless:true});
  const final=persistent.pages()[0]??await persistent.newPage();
  await final.goto(url);await setup(final);
  assert.deepEqual(await final.evaluate(()=>q.read()),{intent,receipt});
  await final.evaluate(({i,h})=>q.retire(i,h),{i:intent,h:head});
  assert.equal(await final.evaluate(()=>q.read()),null);
  console.log("BFIT_PERSISTENT_BROWSER_PROCESS_RESTART_PASS; disk profile, offline interruption, three browser launches, exact receipt and readback; online shell reopen");
 }finally{if(persistent)await persistent.close();rmSync(profile,{recursive:true,force:true});}
 await a.close();await b.close();
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
