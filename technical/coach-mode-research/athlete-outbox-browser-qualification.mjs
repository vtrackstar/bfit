// Isolated real HTTP + persistent browser profiles + canonical writer.
// Synthetic route-to-session bindings are NOT production authentication.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {openIndividualDemo} from './individual-demo-fixture.mjs';
import {openHistoryDemo} from './history-demo-fixture.mjs';
import {typedPlanTable} from './typed-plan-interchange.mjs';
import {installAccessFixture} from './connected-authority-fixture.mjs';
const dir=mkdtempSync(join(tmpdir(),'bfit-athlete-outbox-')),path=join(dir,'db.sqlite');
let demo,db,sport,sportDb,server,a,b,c;
const close=async x=>{if(x)await x.close();};
try{
 demo=openIndividualDemo(path);const {store,tenant,occurrence,coach,athlete}=demo;
 const original=typedPlanTable('import',demo.sample).state,template=original.rows[0].prescription;
 const extra=[
  {id:'fixture-ui-loaded-block',session:'fixture-am',order:2,exercise:'Goblet squat',kind:'sets-reps',dose:[5,8],load:{range:[40,50],unit:'lb',basis:'combined'}},
  {id:'fixture-ui-hold-block',session:'fixture-am',order:3,exercise:'Static hold',kind:'sets-hold',dose:[20,30],load:null},
  {id:'fixture-ui-distance-block',session:'fixture-pm',order:2,exercise:'Distance drill',kind:'sets-distance',dose:[10,15],load:null}
 ];
 const csv=typedPlanTable('export',{...original,rows:[...original.rows,...extra.map(({id,...p})=>({id,state:'active',prescription:{...template,...p}}))]}).csv;
 const rows=demo.scan(csv),units={reps:'count',hold:'s',distance:'m'},choices=rows.map(r=>({row:r.id,setCount:2,betweenSetsSeconds:60,sidePolicy:null,protocol:{id:'fixture-'+r.kind+'-protocol',version:1,method:'manual',metric:r.kind.slice(5),unit:units[r.kind.slice(5)]}}));
 const review=store.previewIndividualImport(tenant,occurrence,coach,csv,choices),pin=store.registerIndividualImport(tenant,occurrence,coach,{id:'fixture-outbox-import',csv,choices,approval:{challenge:review.challenge,confirm:true}});
 const assignment=store.submitAssignment(tenant,occurrence,coach,{publicationDigest:pin.digest,request:demo.assignmentRequest()}).result.accepted[0].assignment,block=rows[0].id;
 const admitted=store.admit(tenant,assignment,athlete,block),attempt=admitted.attempt,typedBlocks=Object.fromEntries(extra.map((p,i)=>[['loaded','hold','distance'][i],{block:p.id,attempt:store.admit(tenant,assignment,athlete,p.id).attempt}]));
 const pm=rows.find(r=>r.id==='fixture-row-two');typedBlocks.pm={block:pm.id,attempt:store.admit(tenant,assignment,athlete,pm.id).attempt};
 db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');installAccessFixture(db);
 const now=1000,workspace='fixture-outbox-workspace',handles={a:'fixture-outbox-a',b:'fixture-outbox-b',c:'fixture-outbox-c'};
 db.prepare('INSERT INTO research_access_account VALUES(?,1,1,0)').run(athlete);
 for(const h of Object.values(handles))db.prepare('INSERT INTO research_access_session VALUES(?,?,1,1,2000)').run(h,athlete);
 db.prepare("INSERT INTO research_access_workspace VALUES(?,?,'individual',1)").run(workspace,tenant);
 db.prepare("INSERT INTO research_access_member VALUES(?,?,'athlete',1,1)").run(workspace,athlete);
 db.prepare('INSERT INTO research_access_occurrence VALUES(?,?,1)').run(workspace,occurrence);
 const request={workspace,mode:'athlete',subject:athlete,occurrence,action:'record-self'};
 // Client uses a distinct workspace membership, same canonical assignment.
 // Paid status alone must never provide assignment/record access.
 const clientWorkspace='fixture-client-workspace',clientRequest={...request,workspace:clientWorkspace,mode:'client'};
 db.prepare("INSERT INTO research_access_workspace VALUES(?,?,'individual',1)").run(clientWorkspace,tenant);
 db.prepare("INSERT INTO research_access_occurrence VALUES(?,?,1)").run(clientWorkspace,occurrence);
 db.prepare("UPDATE research_access_account SET paid=1 WHERE actor=?").run(athlete);
 // Discover only contexts supported by current membership and exact read grants.
 const selfContext={workspace,mode:'athlete',subject:athlete,occurrence,action:'view-assignment'};
 const coachHandle='fixture-discovery-coach-session',coachContext={workspace,mode:'coach',subject:athlete,occurrence,action:'view-assignment'};
 const teamWorkspace='fixture-discovery-team',teamContext={workspace:teamWorkspace,mode:'team',subject:athlete,occurrence,action:'view-performance'};
 const discover=h=>store.reviewedWorkspaceContexts(h,now);
 assert.deepEqual(discover(handles.a),[selfContext],'paid-only client workspace absent');
 db.prepare('INSERT INTO research_access_account VALUES(?,1,1,0)').run(coach);
 db.prepare('INSERT INTO research_access_session VALUES(?,?,1,1,2000)').run(coachHandle,coach);
 db.prepare("INSERT INTO research_access_member VALUES(?,?,'coach',1,1)").run(workspace,coach);
 assert.deepEqual(discover(coachHandle),[],'role without grant is insufficient');
 const grant=(w,action,expires=2000)=>db.prepare('INSERT INTO research_access_grant VALUES(?,?,?,?,?,1,1,1,?)').run(w,coach,athlete,occurrence,action,expires);
 grant(workspace,'view-assignment');grant(workspace,'view-performance',now);grant(workspace,'export-performance');
 assert.deepEqual(discover(coachHandle),[coachContext],'expired and export-only actions not discoverable');
 assert(store.reviewedTrainingView(coachHandle,coachContext,now).cards.length>0);
 db.prepare("INSERT INTO research_access_workspace VALUES(?,?,'team',1)").run(teamWorkspace,tenant);
 db.prepare('INSERT INTO research_access_occurrence VALUES(?,?,1)').run(teamWorkspace,occurrence);
 db.prepare("INSERT INTO research_access_member VALUES(?,?,'coach',1,1)").run(teamWorkspace,coach);
 db.prepare("INSERT INTO research_access_member VALUES(?,?,'athlete',1,1)").run(teamWorkspace,athlete);
 grant(teamWorkspace,'view-performance');
 assert.deepEqual(discover(coachHandle),[teamContext,coachContext]);
 const pageFor=(h,limit,after=null)=>store.reviewedWorkspaceContextPage(h,now,{limit,after});
 assert.deepEqual(pageFor(coachHandle,1),{contexts:[teamContext],next:teamContext});
 assert.deepEqual(pageFor(coachHandle,1,teamContext),{contexts:[coachContext],next:null});
 const extraContexts=[];
 for(let i=0;i<125;i++){
  const o='fixture-page-'+String(i).padStart(3,'0');
  db.prepare('INSERT INTO research_access_occurrence VALUES(?,?,1)').run(teamWorkspace,o);
  db.prepare('INSERT INTO research_access_grant VALUES(?,?,?,?,?,1,1,1,2000)').run(teamWorkspace,coach,athlete,o,'view-performance');
  extraContexts.push({...teamContext,occurrence:o});
 }
 assert.throws(()=>discover(coachHandle),'legacy unpaged limit still held');
 const all=[];let after=null;
 for(let i=0;i<6;i++){
  const page=pageFor(coachHandle,25,after);assert(page.contexts.length<=25);all.push(...page.contexts);after=page.next;if(after===null)break;
 }
 assert.equal(after,null);assert.deepEqual(all,[teamContext,...extraContexts,coachContext]);
 assert.equal(new Set(all.map(x=>JSON.stringify(x))).size,127);
 assert.throws(()=>pageFor(coachHandle,51));assert.throws(()=>pageFor(coachHandle,0));assert.throws(()=>pageFor(coachHandle,1,{...teamContext,actor:coach}));
 // This athlete is also a current member of the team workspace. Its own
 // occurrence views are legitimate; no coach or performance grant follows.
 const ownTeam=[teamContext,...extraContexts].map(x=>({...x,mode:'athlete',action:'view-assignment'}));
 const selfPage=pageFor(handles.a,50);
 assert.deepEqual(selfPage,{contexts:ownTeam.slice(0,50),next:ownTeam[49]});
 assert.deepEqual(pageFor(handles.a,50,teamContext),{contexts:[selfContext],next:null},'another role cursor conveys no permission');
 assert.throws(()=>store.reviewedTrainingView(handles.a,teamContext,now),'athlete cannot select team coach view');
 // A cursor never conveys a grant. Revoke an entry after the first page;
 // the next page is a fresh authorized read rather than a cached roster.
 db.prepare('UPDATE research_access_grant SET active=0 WHERE workspace=? AND occurrence=?').run(teamWorkspace,extraContexts[0].occurrence);
 assert.deepEqual(pageFor(coachHandle,1,teamContext),{contexts:[extraContexts[1]],next:extraContexts[1]});
 assert.throws(()=>store.reviewedTrainingView(coachHandle,extraContexts[0],now));
 db.prepare("DELETE FROM research_access_grant WHERE workspace=? AND occurrence LIKE 'fixture-page-%'").run(teamWorkspace);
 db.prepare("DELETE FROM research_access_occurrence WHERE workspace=? AND occurrence LIKE 'fixture-page-%'").run(teamWorkspace);
 console.log('BFIT_REVIEWED_WORKSPACE_PAGINATION_PASS');
 db.prepare("UPDATE research_access_member SET epoch=2 WHERE workspace=? AND actor=? AND role='athlete'").run(teamWorkspace,athlete);
 assert.deepEqual(discover(coachHandle),[coachContext],'stale subject epoch hides team context');
 assert.throws(()=>store.reviewedTrainingView(coachHandle,teamContext,now));
 db.prepare('UPDATE research_access_grant SET active=0 WHERE workspace=? AND action=?').run(workspace,'view-assignment');
 assert.deepEqual(discover(coachHandle),[],'revoked grant disappears');
 assert.throws(()=>store.reviewedTrainingView(coachHandle,coachContext,now));
 db.prepare('UPDATE research_access_account SET epoch=2 WHERE actor=?').run(coach);
 assert.throws(()=>discover(coachHandle),'stale session cannot discover');
 assert.throws(()=>discover('fixture-unknown-session'));
 // Remove temporary second workspace before exercising original athlete flows.
 db.prepare('DELETE FROM research_access_grant WHERE workspace=?').run(teamWorkspace);
 db.prepare('DELETE FROM research_access_member WHERE workspace=?').run(teamWorkspace);
 db.prepare('DELETE FROM research_access_occurrence WHERE workspace=?').run(teamWorkspace);
 db.prepare('DELETE FROM research_access_workspace WHERE id=?').run(teamWorkspace);
 assert.deepEqual(discover(handles.a),[selfContext]);
 console.log('BFIT_REVIEWED_WORKSPACE_DISCOVERY_PASS');
 // Native team publication with actual manual/electronic variants and
 // explicit left/right policy. Separate DB and gateway scope.
 const sportPath=join(dir,'sport.sqlite');sport=openHistoryDemo(sportPath,{existing:false});
 const sportSource=sport.canonical.reviewedAssignmentSource(sport.tenant,sport.session,sport.athlete),sportLift=sportSource.find(s=>s.publication.block==='fixture-lift'),sportLiftAttempt=sport.canonical.admit(sport.tenant,sportLift.assignment,sport.athlete,'fixture-lift').attempt;
 const sportBlocks={speed:{block:'fixture-speed',attempt:sport.attempt},lift:{block:'fixture-lift',attempt:sportLiftAttempt}},sportWorkspace='fixture-sport-workspace';
 sportDb=new DatabaseSync(sportPath);sportDb.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');installAccessFixture(sportDb);
 sportDb.prepare('INSERT INTO research_access_account VALUES(?,1,1,0)').run(sport.athlete);
 for(const h of Object.values(handles))sportDb.prepare('INSERT INTO research_access_session VALUES(?,?,1,1,2000)').run(h,sport.athlete);
 sportDb.prepare("INSERT INTO research_access_workspace VALUES(?,?,'team',1)").run(sportWorkspace,sport.tenant);
 sportDb.prepare("INSERT INTO research_access_member VALUES(?,?,'athlete',1,1)").run(sportWorkspace,sport.athlete);
 sportDb.prepare('INSERT INTO research_access_occurrence VALUES(?,?,1)').run(sportWorkspace,sport.session);
 const sportRequest={workspace:sportWorkspace,mode:'athlete',subject:sport.athlete,occurrence:sport.session,action:'record-self'};
 const html='<!doctype html><html lang="en" data-bfit-resource="coaching" data-bfit-surface="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Athlete save qualification</title><link rel="stylesheet" href="/bfit-design.css"><link rel="stylesheet" href="/athlete-workout-fixture.css"><main><header><p id="mode-label" class="eyebrow">BFit · Workout</p><h1>Workout recording</h1></header><p id="status" role="status">Loading…</p><p id="active-info" hidden></p><section id="day-nav" hidden aria-label="Workout navigation"><h2 id="session-title"></h2><button id="next-exercise" hidden>Next exercise</button><p id="switch-note" role="status"></p><details><summary>Today’s workouts</summary><div id="day-list"></div></details></section><button id="start-step" hidden>Start step</button><button id="skip-rest" hidden>Skip recovery</button><div id="measurement-fields"><p id="prescribed-target" hidden></p><section id="timer-panel" hidden aria-label="Measurement timer"><p id="timer-display" role="timer">00:00</p><p id="timer-target"></p><p id="timer-note"></p><button id="timer-start">Start timer</button><button id="timer-stop" disabled>Stop timer</button><button id="timer-use" disabled>Use measured time</button><button id="timer-reset" disabled>Reset timer</button></section><p id="side-info" hidden></p><label id="amount-label" for="reps">Repetitions</label><input id="reps" type="number" min="0"><div id="load-fields" hidden><label id="load-label" for="actual-load">Actual load</label><input id="actual-load" type="number" min="0" step="0.001"></div><div id="sprint-fields" hidden><label for="elapsed">Elapsed time (seconds, optional)</label><input id="elapsed" type="number" min="0" step="0.001"><div id="fly-fields" hidden><label for="run-in">Measured run-in (meters, optional)</label><input id="run-in" type="number" min="0" step="0.001"><label for="run-out">Measured run-out (meters, optional)</label><input id="run-out" type="number" min="0" step="0.001"></div></div><button id="save" class="primary" disabled>Save result</button></div><button id="retry" disabled>Retry same action</button><p id="pending"></p><button id="review-conflict" hidden>Review conflict</button><section id="conflict-panel" hidden aria-label="Review results"><p id="comparison"></p><button id="keep-saved">Keep saved result</button><button id="use-pending">Use pending as correction</button></section><section id="workspace-nav" hidden aria-label="Workspace navigation"><button id="browse-workspaces" type="button">Browse workspaces</button><div id="workspace-panel" hidden><p id="workspace-message" role="status"></p><div id="workspace-list"></div><button id="workspace-next" type="button" hidden>Next workspaces</button><button id="workspace-close" type="button">Close workspaces</button></div></section></main><script type="module" src="/athlete-outbox-client-fixture.mjs"></script></html>';
 const scripts=new Map(['athlete-outbox-fixture.mjs','athlete-outbox-client-fixture.mjs'].map(f=>['/'+f,readFileSync(new URL('./'+f,import.meta.url))]));
 const styles=new Map([['/bfit-design.css',readFileSync(new URL('../../assets/bfit-design.css',import.meta.url))],['/athlete-workout-fixture.css',readFileSync(new URL('./athlete-workout-fixture.css',import.meta.url))]]);
 const send=(res,code,x,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(type==='application/json'?JSON.stringify(x):x);};
 server=createServer(async(req,res)=>{
  try{
   const origin='http://127.0.0.1:'+server.address().port;
   if(req.headers.host!==origin.slice(7))return send(res,403,{error:'held'});
   if(req.method==='GET'&&scripts.has(req.url))return send(res,200,scripts.get(req.url),'text/javascript');
   if(req.method==='GET'&&styles.has(req.url))return send(res,200,styles.get(req.url),'text/css');
   // Private gateway for the existing session-bound workspace read methods.
   // The fixture route-to-handle map is NOT production authentication.
   const navigation=/^\/(a|b|c|coach)\/workspace\/(page|view|entry)$/.exec(req.url);
   if(navigation){
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json'||req.headers.authorization)return send(res,403,{error:'held'});
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>4096)return send(res,413,{error:'held'});chunks.push(chunk);}
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const handle=navigation[1]==='coach'?coachHandle:handles[navigation[1]];
    if(navigation[2]==='entry'){
     if(navigation[1]==='coach')throw Error('held');
     const candidate=body?.mode==='client'?clientRequest:request;
     const expected={...candidate,action:'view-assignment'};
     if(!body||Object.keys(body).length!==Object.keys(expected).length||!Object.keys(expected).every(k=>body[k]===expected[k]))throw Error('held');
     store.reviewedTrainingView(handle,body,now);
     // Recheck the existing admitted self-workout before returning its exact
     // known fixture route. No attempt admission or role creation.
     store.reviewedSelfState(handle,candidate,typedBlocks.distance.block,now,true);
     return send(res,200,{path:'/'+navigation[1]+'/'+(body.mode==='client'?'client':'distance')+'/active'});
    }
    const result=navigation[2]==='page'?store.reviewedWorkspaceContextPage(handle,now,body):store.reviewedTrainingView(handle,body,now);
    return send(res,200,result);
   }
   const match=/^\/([abc])(?:\/(loaded|hold|distance|pm|speed|lift|client))?(\/active)?(?:\/(state|receipt|record|conflict))?$/.exec(req.url);if(!match)return send(res,404,{error:'held'});
   const handle=handles[match[1]],isSport=Object.hasOwn(sportBlocks,match[2]??''),isClient=match[2]==='client',targetBlock=isSport?sportBlocks[match[2]].block:isClient?typedBlocks.distance.block:match[2]?typedBlocks[match[2]].block:block,active=!!match[3],route=match[4],targetStore=isSport?sport.canonical:store,targetRequest=isSport?sportRequest:isClient?clientRequest:request;
   if(req.method==='GET'&&!route)return send(res,200,html,'text/html');
   if(req.method==='GET'&&route==='state'){
    const state=targetStore.reviewedSelfState(handle,targetRequest,targetBlock,now,active);
    if(state.day)state.day.routes=isClient?{[targetBlock]:'/'+match[1]+'/client/active'}:Object.fromEntries([...(isSport?[]:[[block,'/'+match[1]+'/active']]),...Object.entries(isSport?sportBlocks:typedBlocks).map(([k,v])=>[v.block,'/'+match[1]+'/'+k+'/active'])]);
    return send(res,200,state);
   }
   if(req.method!=='POST'||!['receipt','record','conflict'].includes(route)||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,403,{error:'held'});
   let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>262144)return send(res,413,{error:'held'});chunks.push(chunk);}
   const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!x||Object.keys(x).length!==2||typeof x.scope!=='string'||!/^[a-f0-9]{64}$/.test(x.scope)||!x.command)throw Error('held');
   return send(res,200,route==='receipt'?targetStore.reviewedSelfReceipt(handle,targetRequest,targetBlock,x.command,now,x.scope):route==='conflict'?targetStore.reviewedSelfConflict(handle,targetRequest,targetBlock,x.command,now,x.scope):targetStore.reviewedSelfRecord(handle,targetRequest,targetBlock,x.command,now,false,x.scope));
  }catch{return send(res,409,{error:'held'});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const url='http://127.0.0.1:'+server.address().port;
 const launch=profile=>chromium.launchPersistentContext(join(dir,profile),{viewport:{width:375,height:667},isMobile:true,hasTouch:true});
 const page=async(ctx,route)=>{const p=ctx.pages()[0]??await ctx.newPage();await p.goto(url+'/'+route);return p;};
 const status=(p,t)=>p.waitForFunction(t=>document.getElementById('status').textContent===t,t);
 const save=async(p,v)=>{await p.getByLabel('Repetitions').fill(String(v));await p.getByRole('button',{name:'Save result'}).tap();};
 const snapshot=()=>store.snapshot(tenant,attempt,athlete);
 a=await launch('profile-a');b=await launch('profile-b');let pa=await page(a,'a'),pb=await page(b,'b');
 await status(pa,'Ready.');await status(pb,'Ready.');
 // Use the same existing browser profiles and canonical reader; selecting a
 // workspace is a read, never a login, attempt admission or save.
 const navBefore=JSON.stringify(snapshot());
 const nav=async(p,who,op,data,origin=url)=>p.request.post(url+'/'+who+'/workspace/'+op,{headers:{Origin:origin,'Content-Type':'application/json'},data});
 const list=await nav(pa,'a','page',{limit:10,after:null});assert.equal(list.status(),200);assert.match(list.headers()['cache-control'],/no-store/);assert.deepEqual(await list.json(),{contexts:[selfContext],next:null});
 const view=await nav(pa,'a','view',selfContext);assert.equal(view.status(),200);const payload=await view.json();assert.deepEqual(Object.keys(payload),['cards']);assert(payload.cards.length>0);
 assert.equal((await nav(pa,'a','view',coachContext)).status(),409,'athlete cannot select Coach context');
 assert.equal((await nav(pa,'a','view',{...selfContext,subject:coach})).status(),409,'foreign subject held');
 assert.equal((await nav(pa,'a','view',{...selfContext,action:'record-self'})).status(),409,'navigation cannot write');
 assert.equal((await nav(pa,'a','page',{limit:1,after:null,handle:coachHandle})).status(),409,'caller identity rejected');
 assert.equal((await nav(pa,'a','page',{limit:1,after:null},'https://example.invalid')).status(),403,'foreign origin denied');
 db.prepare('UPDATE research_access_account SET epoch=1 WHERE actor=?').run(coach);
 db.prepare("UPDATE research_access_grant SET active=1 WHERE workspace=? AND action='view-assignment'").run(workspace);
 const coachList=await nav(pb,'coach','page',{limit:10,after:null});assert.equal(coachList.status(),200);assert.deepEqual(await coachList.json(),{contexts:[coachContext],next:null});
 const coachView=await nav(pb,'coach','view',coachContext);assert.equal(coachView.status(),200);assert.deepEqual(await coachView.json(),payload);
 db.prepare("UPDATE research_access_grant SET active=0 WHERE workspace=? AND action='view-assignment'").run(workspace);
 assert.equal((await nav(pb,'coach','view',coachContext)).status(),409,'a prior listing does not retain revoked access');
 const fresh=await nav(pb,'coach','page',{limit:10,after:null});assert.equal(fresh.status(),200);assert.deepEqual(await fresh.json(),{contexts:[],next:null});
 db.prepare('UPDATE research_access_account SET epoch=2 WHERE actor=?').run(coach);
 assert.equal((await nav(pb,'coach','page',{limit:10,after:null})).status(),409);
 assert.equal(JSON.stringify(snapshot()),navBefore,'workspace selection has no workout mutation');
 console.log('BFIT_REVIEWED_WORKSPACE_GATEWAY_PASS');
 const otherTab=await a.newPage();await otherTab.goto(url+'/a');await status(otherTab,'Access or local storage unavailable.');await otherTab.close();
 await a.setOffline(true);await save(pa,0);await status(pa,'Save not confirmed. Retry same action.');assert.equal(snapshot().revision,0);
 await b.setOffline(true);await save(pb,9);await status(pb,'Save not confirmed. Retry same action.');assert.equal(snapshot().revision,0);
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');assert.equal(snapshot().revision,1);assert.equal(snapshot().effective[0].effectiveResult.amount,0);
 await b.setOffline(false);await pb.getByRole('button',{name:'Retry same action'}).tap();await status(pb,'Conflict held. Original action retained.');assert.equal(snapshot().revision,1);
 await b.close();b=null;b=await launch('profile-b');pb=await page(b,'b');await status(pb,'Pending workout action retained. Retry same action.');await pb.getByRole('button',{name:'Retry same action'}).tap();await status(pb,'Conflict held. Original action retained.');
 console.log('PASS independent athlete profiles offline zero, conflicting stale draft retained across restart, single tab ownership');
 await pa.route('**/a/record',async route=>{await route.fetch();await route.abort('failed');},{times:1});
 await save(pa,7);await status(pa,'Save not confirmed. Retry same action.');assert.equal(snapshot().revision,2);assert.equal(snapshot().effective[0].effectiveResult.amount,7);
 const before=JSON.stringify(snapshot());await a.close();a=null;a=await launch('profile-a');pa=await page(a,'a');await status(pa,'Pending workout action retained. Retry same action.');
 let writes=0;await pa.route('**/a/record',route=>{writes++;return route.abort('failed');});
 await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');assert.equal(writes,0);assert.equal(JSON.stringify(snapshot()),before);assert.equal(await pa.locator('#pending').innerText(),'No pending workout action.');
 console.log('PASS committed lost response recovered after browser restart by receipt-only check, no duplicate write');
 c=await launch('profile-c');const pc=await page(c,'c');await status(pc,'Ready.');
 await c.setOffline(true);await save(pc,8);await status(pc,'Save not confirmed. Retry same action.');
 db.prepare('UPDATE research_access_session SET active=0 WHERE handle=?').run(handles.c);
 await c.setOffline(false);await pc.getByRole('button',{name:'Retry same action'}).tap();await status(pc,'Access or action held. Original action retained.');assert.equal(JSON.stringify(snapshot()),before);
 console.log('PASS revoked device pending action retained without mutation');
 // Old pending envelopes are retained under their original scope. New
 // membership generation opens a different queue without reading old content.
 const oldScope=(await (await pb.request.get(url+'/b/state')).json()).scope,oldKey='bfit-fixture-athlete-outbox-v1:'+oldScope;
 const oldPending=await pb.evaluate(k=>localStorage.getItem(k),oldKey);assert(oldPending);
 db.prepare("UPDATE research_access_member SET epoch=epoch+1 WHERE workspace=? AND actor=? AND role='athlete'").run(workspace,athlete);
 await pb.reload();await status(pb,'Ready.');
 const changedScope=(await (await pb.request.get(url+'/b/state')).json()).scope;assert.notEqual(changedScope,oldScope);
 assert.equal(await pb.locator('#pending').innerText(),'No pending workout action.');assert.equal(await pb.evaluate(k=>localStorage.getItem(k),oldKey),oldPending);
 const rejected=await pb.request.post(url+'/b/record',{headers:{Origin:url,'Content-Type':'application/json'},data:JSON.parse(oldPending)});assert.equal(rejected.status(),409);
 const refusedReceipt=await pb.request.post(url+'/b/receipt',{headers:{Origin:url,'Content-Type':'application/json'},data:JSON.parse(oldPending)});assert.equal(refusedReceipt.status(),409);
 assert.equal(JSON.stringify(snapshot()),before);
 console.log('PASS membership-generation change retains original queue without loading it into the new context; stale envelope rejected by writer and receipt; BFIT_ATHLETE_OFFLINE_RECEIPT_BROWSER_PASS');
 // New access generation; two isolated profiles make same-step conflicts.
 await pa.unroute('**/a/record');await pa.reload();await status(pa,'Ready.');
 await a.setOffline(true);await save(pa,11);await status(pa,'Save not confirmed. Retry same action.');
 await save(pb,12);await status(pb,'Saved. Receipt verified.');const winningRevision=snapshot().revision;
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Conflict held. Original action retained.');
 await pa.getByRole('button',{name:'Review conflict'}).tap();await status(pa,'Review both results. Nothing changed.');assert.equal(await pa.locator('#comparison').innerText(),'Saved: 12 reps. Pending: 11 reps.');assert.equal(snapshot().revision,winningRevision);
 // Intervening save invalidates the comparison; original draft still retained.
 await save(pb,13);await status(pb,'Saved. Receipt verified.');
 await pa.getByRole('button',{name:'Use pending as correction'}).tap();await status(pa,'Saved result changed. Review again.');assert.equal(snapshot().effective[0].effectiveResult.amount,13);assert.match(await pa.locator('#pending').innerText(),/One pending/);
 await pa.getByRole('button',{name:'Review conflict'}).tap();await status(pa,'Review both results. Nothing changed.');
 await pa.getByRole('button',{name:'Use pending as correction'}).tap();await status(pa,'Saved. Receipt verified.');assert.equal(snapshot().effective[0].effectiveResult.amount,11);assert.equal(snapshot().revision,winningRevision+2);assert.equal(snapshot().effective.length,1);
 console.log('PASS explicit same-step conflict correction, intervening head change requires fresh review, one effective observation');
 await pb.reload();await status(pb,'Ready.');await a.setOffline(true);await save(pa,14);await status(pa,'Save not confirmed. Retry same action.');
 await save(pb,15);await status(pb,'Saved. Receipt verified.');const savedBefore=JSON.stringify(snapshot());
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Conflict held. Original action retained.');
 await pa.getByRole('button',{name:'Review conflict'}).tap();await status(pa,'Review both results. Nothing changed.');
 await pa.getByRole('button',{name:'Keep saved result'}).tap();await status(pa,'Saved result kept. Pending draft cleared.');assert.equal(JSON.stringify(snapshot()),savedBefore);assert.equal(await pa.locator('#pending').innerText(),'No pending workout action.');
 console.log('PASS explicitly keep saved result without canonical mutation; BFIT_ATHLETE_CONFLICT_REVIEW_BROWSER_PASS');
 const typedSnapshot=k=>store.snapshot(tenant,typedBlocks[k].attempt,athlete);
 await pa.goto(url+'/a/loaded');await status(pa,'Ready.');
 await pb.goto(url+'/b/loaded');await status(pb,'Ready.');
 assert.equal(await pa.getByLabel('Actual load (lb, combined)').inputValue(),'');
 await save(pa,6);await status(pa,'Enter actual load.');assert.equal(typedSnapshot('loaded').revision,0);
 await pa.getByLabel('Actual load (lb, combined)').fill('45');await a.setOffline(true);await save(pa,6);await status(pa,'Save not confirmed. Retry same action.');
 await pb.getByLabel('Actual load (lb, combined)').fill('47.5');await save(pb,7);await status(pb,'Saved. Receipt verified.');
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Conflict held. Original action retained.');
 await pa.getByRole('button',{name:'Review conflict'}).tap();await status(pa,'Review both results. Nothing changed.');
 assert.equal(await pa.locator('#comparison').innerText(),'Saved: 7 reps · 47.5 lb (combined). Pending: 6 reps · 45 lb (combined).');
 await pa.getByRole('button',{name:'Use pending as correction'}).tap();await status(pa,'Saved. Receipt verified.');
 assert.deepEqual(typedSnapshot('loaded').effective[0].effectiveResult,{kind:'reps',amount:6,sideBasis:'total',load:{value:45,unit:'lb',basis:'combined'}});assert.equal(typedSnapshot('loaded').revision,2);
 console.log('PASS loaded athlete browser input requires actual load, explicit offline conflict preserves lb/combined basis');
 for(const [key,label,value,expected] of [['hold','Hold (seconds)','27',{kind:'hold',amount:27,sideBasis:'total',load:null}],['distance','Distance (meters)','12.5',{kind:'distance',amount:12.5,sideBasis:'total',load:null}]]){
  await pa.goto(url+'/a/'+key);await status(pa,'Ready.');assert.equal(await pa.getByLabel(label).inputValue(),'');assert.equal(await pa.locator('#load-fields').isVisible(),false);
  await a.setOffline(true);await pa.getByLabel(label).fill(value);await pa.getByRole('button',{name:'Save result'}).tap();await status(pa,'Save not confirmed. Retry same action.');assert.equal(typedSnapshot(key).revision,0);
  await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');assert.deepEqual(typedSnapshot(key).effective[0].effectiveResult,expected);assert.equal(typedSnapshot(key).revision,1);
 }
 assert.equal(JSON.stringify(snapshot()),savedBefore);
 console.log('PASS timed hold and fractional distance browser offline saves stay independent; BFIT_TYPED_ATHLETE_OUTBOX_BROWSER_PASS');
 // Follow the actual canonical work/rest/work cursor; use the same scope
 // and outbox as the earlier independent first-set recording.
 await pa.goto(url+'/a/loaded/active');await status(pa,'Ready.');
 const activeText=t=>pa.waitForFunction(t=>document.getElementById('active-info').textContent.startsWith(t),t);
 await activeText('Recovery');assert.equal(await pa.getByLabel('Actual recovery (seconds)').inputValue(),'');
 assert.equal(await pa.locator('#load-fields').isVisible(),false);
 await pa.getByRole('button',{name:'Start step'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Recovery · In progress');
 assert.equal(typedSnapshot('loaded').cursor.state,'started');const startedRevision=typedSnapshot('loaded').revision;
 await pa.reload();await status(pa,'Ready.');await activeText('Recovery · In progress');assert.equal(typedSnapshot('loaded').revision,startedRevision);
 await a.setOffline(true);await pa.getByLabel('Actual recovery (seconds)').fill('42');await pa.getByRole('button',{name:'Save recovery'}).tap();await status(pa,'Save not confirmed. Retry same action.');await activeText('Recovery · In progress');assert.equal(typedSnapshot('loaded').revision,startedRevision);
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Set 2 of 2');assert.deepEqual(typedSnapshot('loaded').effective[1].effectiveResult,{seconds:42});
 assert.equal(await pa.getByLabel('Repetitions').inputValue(),'');assert.equal(await pa.getByLabel('Actual load (lb, combined)').inputValue(),'');
 await pa.getByRole('button',{name:'Start step'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Set 2 of 2 · In progress');
 await pa.route('**/a/loaded/active/record',async route=>{await route.fetch();await route.abort('failed');},{times:1});
 await pa.getByLabel('Actual load (lb, combined)').fill('50');await save(pa,5);await status(pa,'Save not confirmed. Retry same action.');assert.equal(typedSnapshot('loaded').cursor.state,'finished');
 await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Exercise complete.');
 const finished=typedSnapshot('loaded');assert.equal(finished.effective.length,3);assert.deepEqual(finished.effective[2].effectiveResult,{kind:'reps',amount:5,sideBasis:'total',load:{value:50,unit:'lb',basis:'combined'}});
 await pa.reload();await status(pa,'Ready.');await activeText('Exercise complete.');assert.equal(await pa.getByRole('button',{name:'Save result'}).isVisible(),false);assert.deepEqual(typedSnapshot('loaded'),finished);
 await pa.getByRole('button',{name:'Next exercise: Static hold'}).tap();await status(pa,'Ready.');await activeText('Recovery');
 await pa.getByRole('button',{name:'Skip recovery'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Set 2 of 2');assert.equal(typedSnapshot('hold').effective[1].status,'skipped');assert.equal(typedSnapshot('hold').effective[1].effectiveResult,null);
 console.log('PASS canonical active cursor, explicit start/resume, measured offline recovery, second loaded set, lost-response completion, skipped recovery distinct from measured zero; BFIT_ATHLETE_ACTIVE_SEQUENCE_BROWSER_PASS');
 const daySummary=pa.locator('#day-nav details > summary');
 assert.equal(await pa.evaluate(()=>document.characterSet),'UTF-8');
 assert.equal(await daySummary.innerText(),'Today’s workouts');
 assert.equal(await daySummary.isVisible(),true,'authorized day overview must be visible after next-exercise navigation');
 await daySummary.tap();
 assert.equal(await pa.locator('#day-nav details').evaluate(el=>el.open),true);
 assert.equal(await pa.locator('#session-title').innerText(),'Morning · Static hold');
 assert.match(await pa.locator('#day-list').innerText(),/Morning · 1\/3 exercises complete/);
 assert.match(await pa.locator('#day-list').innerText(),/Afternoon · 0\/2 exercises complete/);
 const afternoon=pa.getByRole('button',{name:'Open Distance drill · In progress'});
 const holdBeforeTimer=JSON.stringify(typedSnapshot('hold'));
 assert.equal(await pa.locator('#timer-target').innerText(),'Target: 20–30 seconds');
 await pa.clock.install();await pa.getByRole('button',{name:'Start timer'}).tap();await pa.clock.fastForward(21000);
 await pa.waitForFunction(()=>document.getElementById('timer-note').textContent==='Target reached. Stop when ready.');
 assert.equal(JSON.stringify(typedSnapshot('hold')),holdBeforeTimer);assert(await afternoon.isDisabled());
 await pa.getByRole('button',{name:'Stop timer'}).tap();await pa.getByRole('button',{name:'Use measured time'}).tap();
 const holdMeasured=Number(await pa.getByLabel('Hold (seconds)').inputValue());assert(holdMeasured>=21&&holdMeasured<=23);
 assert.equal(JSON.stringify(typedSnapshot('hold')),holdBeforeTimer);
 console.log('PASS hold range cue, explicit measured duration, no automatic performance or navigation');
 await pa.getByLabel('Hold (seconds)').fill('29');assert(await afternoon.isDisabled());
 await a.setOffline(true);await pa.getByRole('button',{name:'Save result'}).tap();await status(pa,'Save not confirmed. Retry same action.');assert(await afternoon.isDisabled());assert.match(await pa.locator('#switch-note').innerText(),/Resolve pending/);
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Exercise complete.');
 assert.equal(await pa.locator('#next-exercise').isVisible(),false);assert.match(await pa.locator('#day-list').innerText(),/Morning · 2\/3 exercises complete/);
 const pmBefore=JSON.stringify(typedSnapshot('distance'));
 await afternoon.tap();await status(pa,'Ready.');await activeText('Recovery');
 assert.equal(await pa.locator('#session-title').innerText(),'Afternoon · Distance drill');assert.equal(JSON.stringify(typedSnapshot('distance')),pmBefore);
 assert.deepEqual(typedSnapshot('loaded'),finished);assert.equal(JSON.stringify(snapshot()),savedBefore);
 console.log('PASS authorized day overview separates sessions, next exercise stays within session, unsaved/offline switch blocked, explicit afternoon selection no write; BFIT_ATHLETE_DAY_SEQUENCE_BROWSER_PASS');
 const sportSnapshot=k=>sport.canonical.snapshot(sport.tenant,sportBlocks[k].attempt,sport.athlete);
 await pa.goto(url+'/a/speed/active');await status(pa,'Ready.');await activeText('Set 1 of 1');
 for(const label of ['Measured timed zone (meters)','Elapsed time (seconds, optional)','Measured run-in (meters, optional)','Measured run-out (meters, optional)'])assert.equal(await pa.getByLabel(label).inputValue(),'');
 await pa.getByLabel('Measured timed zone (meters)').fill('20');await pa.getByLabel('Elapsed time (seconds, optional)').fill('2.235');
 await pa.getByLabel('Measured run-in (meters, optional)').fill('28');
 await a.setOffline(true);await pa.getByRole('button',{name:'Save result'}).tap();await status(pa,'Save not confirmed. Retry same action.');assert.equal(sportSnapshot('speed').revision,0);
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Exercise complete.');
 assert.deepEqual(sportSnapshot('speed').effective[0].effectiveResult,{kind:'sprint',segmentMetres:20,elapsedMilliseconds:2235,measurementScope:'timed-zone-only',runInMetres:28,runOutMetres:null});
 await pa.getByRole('button',{name:'Next exercise: Split squat'}).tap();await status(pa,'Ready.');assert.match(await pa.locator('#side-info').innerText(),/Left side/);assert.equal(await pa.locator('#sprint-fields').isVisible(),false);
 await save(pa,7);await status(pa,'Saved. Receipt verified.');await activeText('Recovery');await pa.getByRole('button',{name:'Skip recovery'}).tap();await status(pa,'Saved. Receipt verified.');assert.match(await pa.locator('#side-info').innerText(),/Right side/);
 await a.setOffline(true);await save(pa,5);await status(pa,'Save not confirmed. Retry same action.');assert.equal(sportSnapshot('lift').effective.length,2);
 await a.setOffline(false);await pa.getByRole('button',{name:'Retry same action'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Exercise complete.');
 const sideActuals=sportSnapshot('lift').effective;assert.equal(sideActuals.length,3);assert.equal(sideActuals[0].effectiveResult.amount,7);assert.equal(sideActuals[0].effectiveResult.sideBasis,'per-leg');assert.equal(sideActuals[1].status,'skipped');assert.equal(sideActuals[2].effectiveResult.amount,5);assert.notEqual(sideActuals[0].step,sideActuals[2].step);
 assert.deepEqual(typedSnapshot('loaded'),finished);assert.equal(JSON.stringify(snapshot()),savedBefore);
 console.log('PASS real team manual fly measured timing/geometry, optional run-out remains unknown, next named left/right exercise and independent offline right-side receipt; BFIT_SPORT_ATHLETE_ACTIVE_BROWSER_PASS');
 // Use the remaining independent distance recovery to test the local clock.
 await pa.goto(url+'/a/distance/active');await status(pa,'Ready.');await activeText('Recovery');
 const beforeTimer=JSON.stringify(typedSnapshot('distance'));
 await pa.getByRole('button',{name:'Start timer'}).tap();assert(await pa.getByRole('button',{name:'Save recovery'}).isDisabled());assert(await pa.getByRole('button',{name:'Skip recovery'}).isDisabled());
 await pa.clock.fastForward(3000);
 // Test no writes even when a timer runs, and explicit stop/use.
 assert.equal(JSON.stringify(typedSnapshot('distance')),beforeTimer);
 await pa.getByRole('button',{name:'Stop timer'}).tap();await pa.getByRole('button',{name:'Use measured time'}).tap();
 const measured=Number(await pa.getByLabel('Actual recovery (seconds)').inputValue());assert(Number.isSafeInteger(measured)&&measured>=3&&measured<=5);
 assert.equal(JSON.stringify(typedSnapshot('distance')),beforeTimer);
 await pa.getByRole('button',{name:'Save recovery'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Set 2 of 2');
 assert.deepEqual(typedSnapshot('distance').effective[1].effectiveResult,{seconds:measured});
 assert.equal(await pa.locator('#timer-panel').isVisible(),false);
 // Hold timer on a separate started step: simulate reload, never recover
 // a monotonic origin from wall clock. No automatic completion.
 await pa.goto(url+'/a/pm/active');await status(pa,'Ready.');await save(pa,5);await status(pa,'Saved. Receipt verified.');await activeText('Recovery');
 await pa.getByRole('button',{name:'Start step'}).tap();await status(pa,'Saved. Receipt verified.');await activeText('Recovery · In progress');
 await pa.getByRole('button',{name:'Start timer'}).tap();const interrupted=JSON.stringify(typedSnapshot('pm'));
 await pa.reload();await status(pa,'Ready.');await activeText('Recovery · In progress');
 assert.match(await pa.locator('#timer-note').innerText(),/Previous clock not available/);
 assert.equal(await pa.getByLabel('Actual recovery (seconds)').inputValue(),'');assert.equal(await pa.getByRole('button',{name:'Use measured time'}).isDisabled(),true);assert.equal(JSON.stringify(typedSnapshot('pm')),interrupted);
 console.log('PASS local monotonic measurement aid, explicit stop/use/save, no timer-generated record, interrupted clock cannot invent actual; BFIT_ATHLETE_TIMER_BROWSER_PASS');
 // Existing independent profile, no mocked clock. Audit actual rendered
 // controls in both shared BFit palettes and three viewport widths.
 const visualBefore=JSON.stringify(typedSnapshot('distance'));const visualOut='artifacts/connected-workout-visual';mkdirSync(visualOut,{recursive:true});
 await pb.goto(url+'/b/distance/active');await status(pb,'Ready.');
 assert.equal(await pb.locator('#prescribed-target').innerText(),'Target: 10–15 m');
 assert.equal(await pb.getByLabel('Distance (meters)').inputValue(),'');
 for(const theme of ['light','dark']){
  await pb.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
  await pb.waitForFunction(t=>document.documentElement.dataset.bfitSurface===t,theme);
  for(const width of [320,390,768,1280]){
   await pb.setViewportSize({width,height:800});
   const layout=await pb.evaluate(()=>{
    const root=document.documentElement,controls=[...document.querySelectorAll('button,input,summary')].filter(e=>e.getClientRects().length&&!e.disabled);
    return {overflow:root.scrollWidth>root.clientWidth,short:controls.filter(e=>e.getBoundingClientRect().height<44).map(e=>e.id||e.textContent),background:getComputedStyle(document.body).backgroundColor};
   });
   assert.equal(layout.overflow,false,JSON.stringify({theme,width,layout}));assert.deepEqual(layout.short,[],JSON.stringify({theme,width,layout}));
   assert.equal(layout.background,theme==='dark'?'rgb(16, 24, 32)':'rgb(245, 247, 246)');assert(await pb.locator('#session-title').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=22));await pb.evaluate(()=>window.scrollTo(0,0));await pb.screenshot({path:visualOut+'/athlete-'+theme+'-'+width+'.png'});
  }
  await pb.setViewportSize({width:375,height:800});
  const report=await new AxeBuilder({page:pb}).withRules(['button-name','label','color-contrast','aria-valid-attr-value']).analyze();
  assert.deepEqual(report.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],theme);
  await pb.getByLabel('Distance (meters)').focus();assert.equal(await pb.getByLabel('Distance (meters)').evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
 }
 assert.equal(JSON.stringify(typedSnapshot('distance')),visualBefore);
 console.log('PASS shared BFit design tokens, light/dark, 320/390/768/1280 widths, 44px controls, scoped axe and keyboard focus; BFIT_ATHLETE_VISUAL_BROWSER_PASS');
 // Same athlete/client principal, explicit independent membership; do not
 // grant authority from the display role or paid status. Client route only
 // exposes its scoped active block in this rehearsal.
 await pb.goto(url+'/b/client/active');await status(pb,'Access or local storage unavailable.');
 assert.equal(await pb.locator('#mode-label').innerText(),'BFit · Workout');assert.equal(await pb.getByRole('button',{name:'Save result'}).isVisible(),false);
 assert.equal((await pb.request.get(url+'/b/client/active/state')).status(),409);
 db.prepare("INSERT INTO research_access_member VALUES(?,?,'client',1,1)").run(clientWorkspace,athlete);
 await pb.goto(url+'/b/distance/active');await status(pb,'Ready.');
 const browse=pb.getByRole('button',{name:'Browse workspaces',exact:true});
 await pb.getByLabel('Distance (meters)').fill('12');assert(await browse.isDisabled(),'unsaved result blocks workspace switch');
 await pb.getByLabel('Distance (meters)').fill('');assert(await browse.isEnabled());
 await browse.tap();await pb.getByRole('button',{name:'Open Client workouts',exact:true}).waitFor();
 await pb.getByRole('button',{name:'Open Client workouts',exact:true}).tap();
 await pb.waitForURL(url+'/b/client/active');await status(pb,'Ready.');assert.equal(await pb.locator('#mode-label').innerText(),'BFit · Client');
 assert.equal(JSON.stringify(typedSnapshot('distance')),visualBefore);
 console.log('BFIT_REVIEWED_WORKSPACE_SWITCH_BROWSER_PASS');
 assert.equal(await pb.locator('#prescribed-target').innerText(),'Target: 10–15 m');assert.equal(await pb.getByLabel('Distance (meters)').inputValue(),'');
 const clientState=await (await pb.request.get(url+'/b/client/active/state')).json(),athleteState=await (await pb.request.get(url+'/b/distance/active/state')).json();
 assert.equal(clientState.mode,'client');assert.equal(athleteState.mode,'athlete');assert.notEqual(clientState.scope,athleteState.scope);assert.equal(clientState.revision,athleteState.revision);
 for(const theme of ['light','dark']){await pb.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});await pb.waitForFunction(t=>document.documentElement.dataset.bfitSurface===t,theme);for(const width of [320,390,768,1280]){await pb.setViewportSize({width,height:844});assert(await pb.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await pb.evaluate(()=>window.scrollTo(0,0));await pb.screenshot({path:visualOut+'/client-'+theme+'-'+width+'.png'});}const report=await new AxeBuilder({page:pb}).withRules(['button-name','label','color-contrast','aria-valid-attr-value']).analyze();assert.deepEqual(report.violations.map(v=>v.id),[],theme);}await pb.setViewportSize({width:390,height:844});assert.equal(JSON.stringify(typedSnapshot('distance')),visualBefore);
 await b.setOffline(true);await pb.getByLabel('Distance (meters)').fill('14.25');await pb.getByRole('button',{name:'Save result'}).tap();await status(pb,'Save not confirmed. Retry same action.');
 const clientKey='bfit-fixture-athlete-outbox-v1:'+clientState.scope,clientPending=await pb.evaluate(k=>localStorage.getItem(k),clientKey);assert(clientPending);assert(await pb.getByRole('button',{name:'Browse workspaces',exact:true}).isDisabled(),'pending result blocks workspace switch');
 await b.setOffline(false);
 const forbidden=await pb.request.post(url+'/b/distance/active/record',{headers:{Origin:url,'Content-Type':'application/json'},data:JSON.parse(clientPending)});assert.equal(forbidden.status(),409);
 const wrongReceipt=await pb.request.post(url+'/b/distance/active/receipt',{headers:{Origin:url,'Content-Type':'application/json'},data:JSON.parse(clientPending)});assert.equal(wrongReceipt.status(),409);
 assert.equal(JSON.stringify(typedSnapshot('distance')),visualBefore);
 await pb.getByRole('button',{name:'Retry same action'}).tap();await status(pb,'Saved. Receipt verified.');
 assert.equal(typedSnapshot('distance').cursor.state,'finished');assert.deepEqual(typedSnapshot('distance').effective[2].effectiveResult,{kind:'distance',amount:14.25,sideBasis:'total',load:null});
 const afterClient=JSON.stringify(typedSnapshot('distance'));
 await pb.getByRole('button',{name:'Browse workspaces',exact:true}).tap();await pb.getByRole('button',{name:'Open Athlete workouts',exact:true}).tap();
 await pb.waitForURL(url+'/b/distance/active');await status(pb,'Ready.');assert.equal(await pb.locator('#mode-label').innerText(),'BFit · Athlete');assert.equal(await pb.locator('#active-info').innerText(),'Exercise complete.');
 assert.equal(JSON.stringify(typedSnapshot('distance')),afterClient);
 await pb.getByRole('button',{name:'Browse workspaces',exact:true}).tap();await pb.getByRole('button',{name:'Open Client workouts',exact:true}).waitFor();
 db.prepare("UPDATE research_access_member SET active=0,epoch=epoch+1 WHERE workspace=? AND actor=? AND role='client'").run(clientWorkspace,athlete);
 await pb.getByRole('button',{name:'Open Client workouts',exact:true}).tap();await pb.waitForFunction(()=>document.getElementById('workspace-message').textContent==='Workspace access changed. Refresh to try again.');
 assert.equal(pb.url(),url+'/b/distance/active');assert.equal(await pb.locator('#mode-label').innerText(),'BFit · Athlete');
 console.log('BFIT_REVIEWED_WORKSPACE_SWITCH_REVOCATION_PASS');
 assert.equal((await pb.request.get(url+'/b/client/active/state')).status(),409);
 const revoked=await pb.request.post(url+'/b/client/active/receipt',{headers:{Origin:url,'Content-Type':'application/json'},data:JSON.parse(clientPending)});assert.equal(revoked.status(),409);
 assert.equal((await pb.request.get(url+'/b/distance/active/state')).status(),200);assert.equal(JSON.stringify(typedSnapshot('distance')),afterClient);
 console.log('PASS Client shares active workout UI and canonical results with Athlete, paid-only denied, independent membership and outbox scope, cross-context replay held, revoked Client denied without revoking Athlete; BFIT_CLIENT_SHARED_WORKOUT_BROWSER_PASS');
}finally{await close(c);await close(b);await close(a);if(server)await new Promise(r=>server.close(r));sportDb?.close();sport?.close();db?.close();demo?.close();rmSync(dir,{recursive:true,force:true});}
