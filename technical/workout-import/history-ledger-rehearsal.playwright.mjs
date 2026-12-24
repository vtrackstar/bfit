import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const root=new URL('../../',import.meta.url),server=createServer((req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname;
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Ledger rehearsal</title>');return;}
 if(!/^\/technical\/workout-import\/history-[a-z-]+\.mjs$/.test(p)){res.writeHead(404).end();return;}
 try{res.writeHead(200,{'Content-Type':'text/javascript'}).end(readFileSync(new URL(p.slice(1),root)));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext(),page=await context.newPage();
   await page.goto('http://127.0.0.1:'+server.address().port);
   const result=await page.evaluate(async()=>{
    const prefix='/technical/workout-import/';
    const w=await import(prefix+'history-import-workflow.mjs'),l=await import(prefix+'history-ledger-candidate.mjs'),db=await import(prefix+'history-ledger-rehearsal-store.mjs'),integration=await import(prefix+'history-integration-candidate.mjs');
    const cat={schema_version:'1.1',entries:[{id:'BFIT-00026',name:'Dumbbell Bench Press',aliases:['DB Bench Press'],readiness:'Beginner'}]};
    const initial=await db.readRehearsalHistoricalLedger();
    let s=w.beginHistoricalImport('1/2/2024\nDB Bench Press\n2 sets of 10 at 50 lb',cat);
    const context=l.historicalLedgerComparison(initial);
    const act=(type,args={})=>{s=w.confirmHistoricalImportAction(s,w.previewHistoricalImportAction(s,{type,args,expectedRevision:s.revision},context),context,{confirmed:true});};
    act('begin-mapping');act('mapping',{groupKey:s.mapping.groups[0].key,exerciseId:'BFIT-00026',scope:'remaining'});act('build-draft',{approvedLines:[3],dateByLine:{1:'2024-01-02'},loadBasisByLine:{3:'per-implement'}});s=integration.confirmLedgerBackedDuplicateReview(s,integration.previewLedgerBackedDuplicateReview(s,initial),initial,{confirmed:true});
    const p=integration.previewIntegratedHistoricalSave(s,initial,{batchId:'import-rehearsal-01'}).plan;
    let gated=false,unconfirmed=false;
    try{await db.appendRehearsalHistoricalLedger(p,cat,{confirmed:true})}catch{gated=true}
    try{await db.appendRehearsalHistoricalLedger(p,cat,{confirmed:false},{rehearsal:true})}catch{unconfirmed=true}
    const before=await db.readRehearsalHistoricalLedger();
    const race=await Promise.allSettled([db.appendRehearsalHistoricalLedger(p,cat,{confirmed:true},{rehearsal:true}),db.appendRehearsalHistoricalLedger(p,cat,{confirmed:true},{rehearsal:true})]);
    const after=await db.readRehearsalHistoricalLedger();
    const views=integration.buildIntegratedHistoricalViews(after,cat,{start:'2024-01-01',end:'2024-12-31'});
    return {gated,unconfirmed,before:before.revision,after:after.revision,success:race.filter(x=>x.status==='fulfilled').length,results:after.batches[0]?.sessions[0]?.entries.length,projectedResults:views.progress.results,reportResults:views.report.tables[0].rows.find(r=>r[0]==='Imported results')[1],reportRevision:views.historyRevision};
   });
   assert.deepEqual(result,{gated:true,unconfirmed:true,before:0,after:1,success:1,results:2,projectedResults:2,reportResults:2,reportRevision:1});
   await page.reload();
   assert.equal(await page.evaluate(async()=> (await (await import('/technical/workout-import/history-ledger-rehearsal-store.mjs')).readRehearsalHistoricalLedger()).revision),1);
   await context.close();console.log('PASS',name,'strict atomic append, stale write rejection, reload persistence');
  }finally{await browser.close()}
 }
}finally{await new Promise(r=>server.close(r))}
