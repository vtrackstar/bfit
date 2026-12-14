// Local loopback-only fictional station demo. NOT a production auth/API route.
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview} from './practice-heat-preview.mjs';
import {fieldAttemptPreview} from './field-attempt-preview.mjs';
import {practiceQueuePreview} from './practice-queue-preview.mjs';
import {livePracticeSession} from './live-practice-session.mjs';
import {recordAndNext} from './record-and-next-preview.mjs';
import {stationPracticeResponse} from './station-practice-response.mjs';
import {practiceFlow} from './practice-flow-preview.mjs';
import {teamPracticeOverview} from './team-practice-overview.mjs';
import {teamDemoFixture,runnerContext as singleRunnerContext,multiRunnerFixture} from './team-demo-fixture.mjs';
import {practiceReviewDraft} from './practice-review-draft.mjs';
import {templateDemoRoutes,customTimerActor} from './template-demo-adapter.mjs';
import {practiceReport,appendReplacementReport} from './practice-report-preview.mjs';
const deps={practiceReviewDraft,practiceReport,appendReplacementReport,practiceFlow,teamPracticeOverview,practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,recordAndNext,stationPracticeResponse};
const tenant='fixture-org',session='fixture-session',date='2027-02-01',actor='fixture-station',field='fixture-field',queue='fixture-queue';
const athletes=['fixture-athlete-1','fixture-athlete-2','fixture-athlete-3'];
const slots=athletes.map((athlete,i)=>({id:'fixture-slot-'+(i+1),athlete,assignment:'fixture-plan-'+(i+1),block:'fixture-jump',attempt:1,event:'fixture-lj',kind:'jump',metric:'distance',unit:'m',implement:null,drill:'Standing broad jump',protocol:'fixture-tape'}));
const definition={tenant,id:session,date,athletes,streams:[{id:field,kind:'field',definition:{tenant,session,id:field,slots}},{id:queue,kind:'queue',definition:{tenant,session,station:queue,slots:slots.map(({id,athlete,assignment,block,attempt})=>({id,athlete,assignment,block,attempt}))}}]};
const head={tenant,actor:'fixture-head',asOf:date,active:true,grants:athletes.map(athlete=>({athlete,actions:['practice-review','practice-record','attendance'],from:date,through:null}))};
const station={...head,actor,stationStreams:[field,queue]};
const html=readFileSync(new URL('./station-demo.html',import.meta.url));
const script=readFileSync(new URL('./station-demo-client.mjs',import.meta.url));
const syncScript=readFileSync(new URL('./practice-sync-client.mjs',import.meta.url));
const id=x=>typeof x==='string'&&/^fixture-ui-[a-z0-9-]{1,48}$/.test(x);
const fixtureId=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const deny=()=>{throw Error('held')};
const solo={tenant,session,actor,field,queue,slots,definition,head,station,team:null};
async function startStationDemo({path,resume=false,port=0,teamMode=false,multiRunner=false}){
 const selected=teamMode?(multiRunner?multiRunnerFixture:teamDemoFixture):solo;
 const {tenant,session,actor,field,queue,slots,definition,head,station,groupCoach:groupCoachLive,team}=selected;
 const groupCoach=team?.contexts.find(c=>c.role==='group')??null;
 const runnerContext=selected.runner??singleRunnerContext;
 const backup={...station,actor:'fixture-backup-assistant'},runnerBackup={...runnerContext,actor:'fixture-backup-timer'};
 const headHtml=teamMode?readFileSync(new URL('./team-demo.html',import.meta.url)):null;
 const headScript=teamMode?readFileSync(new URL('./team-demo-client.mjs',import.meta.url)):null;
 const runnerHtml=teamMode?readFileSync(new URL('./runner-demo.html',import.meta.url)):null;
 const runnerScript=teamMode?readFileSync(new URL('./runner-demo-client.mjs',import.meta.url)):null;
 const reviewHtml=teamMode?readFileSync(new URL('./team-review.html',import.meta.url)):null;
 const reviewScript=teamMode?readFileSync(new URL('./team-review-client.mjs',import.meta.url)):null;
 const groupHtml=teamMode?readFileSync(new URL('./team-group-demo.html',import.meta.url)):null;
 const groupScript=teamMode?readFileSync(new URL('./team-group-demo-client.mjs',import.meta.url)):null;
 const store=openLivePracticeStore(path,deps);
 try{if(!resume){store.seed(definition,teamMode?[head,station,groupCoachLive,runnerContext,backup,runnerBackup]:[head,station],team);if(teamMode)store.configureFieldStation(tenant,session,head.actor,field,actor,[field,queue]);if(teamMode)store.configureTimingStation(tenant,session,head.actor,'fixture-heat',runnerContext.actor);if(teamMode)store.setExportGrant(tenant,session,head.actor,{tenant,session,actor:head.actor,active:true,from:definition.date,through:null,athletes:definition.athletes,streams:definition.streams.filter(s=>s.kind!=='queue').map(s=>s.id),attendance:true,replacementBlocks:[...team.plan.groups.flatMap(g=>g.blocks.map(b=>b.id)),...team.plan.shared.map(b=>b.id)]});}store.stationSnapshot(tenant,session,actor);}catch(e){store.close();throw e;}
 function respond(res,status,body,type='application/json; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(type.startsWith('application/json')?JSON.stringify(body):body);
 }
 const server=createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port;
  try{
   if(req.headers.host!==origin.slice(7))return respond(res,403,{error:'Host not allowed'});
   // Resolve each request's occurrence independently; never use mutable global selection.
   const match=/^\/practice\/(fixture-practice-\d{4}-\d{2}-\d{2})(\/.*)$/.exec(req.url);
   if(req.url.startsWith('/practice/')&&(!teamMode||!match))return respond(res,404,{error:'Unknown practice'});
   const route=match?match[2]:req.url,prefix=match?'/practice/'+match[1]:'';
   const active=match?store.templatePracticeDefinition(tenant,match[1],head.actor):null;
   const session=active?.definition.id??selected.session,definition=active?.definition??selected.definition,slots=active?definition.streams.find(s=>s.id===field).definition.slots:selected.slots;
   if(active&&!active.hasStations&&['/station','/backup','/runner','/runner-backup'].includes(route))return respond(res,403,{error:'No assistant assigned'});
   const scopedHtml=(bytes)=>{let out=bytes.toString('utf8');if(active){out=out.replace(/href="\/(?!practice\/)([^"]*)"/g,(_,path)=>'href="'+prefix+'/'+path+'"');out=out.replace('<h1>Team practice</h1>','<h1>Team practice · '+definition.date+'</h1><p><a href="/templates">All saved practices</a></p>');if(!active.hasStations)out=out.replace(/<a href="[^"]*\/station">[^<]*<\/a> · <a href="[^"]*\/runner">[^<]*<\/a> · /,'');}return out;};
   const templates=teamMode?templateDemoRoutes(store,tenant,session,head.actor):null;
   const fieldView=(principal=actor,fieldId=field,queueId=queue)=>store.stationSnapshot(tenant,session,principal,{kind:'field',field:fieldId,queue:queueId});
   const get=()=>fieldView();
   const headView=()=>{const v=store.teamOverview(tenant,session,head.actor);
    const plan=active?.plan??team.plan,bindings=active?.bindings??team.bindings;
    const stationShortcuts=[...v.fieldOwnership,...v.timingOwnership].flatMap(o=>{const block=bindings.find(b=>b.stream===o.station)?.block,phase=[...plan.groups.flatMap(g=>g.blocks),...plan.shared].find(b=>b.id===block);if(!phase)return [];const kind=definition.streams.find(s=>s.id===o.station)?.kind;let path;if(o.station===field)path=o.owner===actor?'/station':'/backup';else if(o.station==='fixture-heat')path=o.owner===runnerContext.actor?'/runner':'/runner-backup';else if(active&&(kind==='field'||kind==='heat'))path=(kind==='field'?'/field/':'/timing/')+o.station+'/'+(o.owner===customTimerActor(o.station,'primary')?'primary':'backup');else return [];return [{block,label:phase.label,path}];});
    if(!active)return {...v,stationShortcuts};
    const describe=o=>{const block=active.bindings.find(b=>b.stream===o.station)?.block,g=active.plan.groups.find(g=>g.blocks.some(b=>b.id===block)),phase=(g?.blocks??active.plan.shared).find(b=>b.id===block);return {station:o.station,label:phase?.label??'Recording station',groupLabel:g?.label??'Whole team',ownerRole:o.owner===customTimerActor(o.station,'primary')?'primary':'backup',primary:customTimerActor(o.station,'primary'),backup:customTimerActor(o.station,'backup'),generation:o.generation,canTransfer:o.canTransfer};};
    return {...v,stationShortcuts,customTiming:v.timingOwnership.filter(o=>o.station!=='fixture-heat').map(describe),customField:v.fieldOwnership.filter(o=>o.station!==field).map(describe)};
   };
   const runnerView=(principal=runnerContext.actor,stream='fixture-heat')=>{const v=store.stationSnapshot(tenant,session,principal,{kind:'heat',stream});if(v.stations.length!==1||v.stations[0].id!==stream)deny();return v;};
   function runnerAction(x,principal=runnerContext.actor,stream='fixture-heat'){
    if(!exact(x,['id','base','event','scope'])||x.scope!==store.runnerOutboxScope(tenant,session,principal,stream)||!id(x.id)||!rev(x.base)||!x.event||Object.hasOwn(x.event,'id'))deny();
    const e=x.event,keys={start:['kind','epoch','tick','trial'],capture:['kind','epoch','tick','checkpoint'],attribute:['kind','capture','previous','trial'],disposition:['kind','trial','previous','state'],interrupt:['kind','epoch'],close:['kind']};
    if(!Object.hasOwn(keys,e.kind)||!exact(e,keys[e.kind]))deny();
    const generation=runnerView(principal,stream).ownership.find(o=>o.station===stream)?.generation??null;
    const r=store.submit(tenant,session,principal,{id:x.id,stream,streamBase:x.base,events:[{id:x.id+'-event',...e}]},null,generation);
    return {retry:r.retry};
   }
   function action(x,principal=actor,fieldId=field,queueId=queue,plannedSlots=slots){
    if(x&&Object.hasOwn(x,'scope')){if(x.scope!==store.fieldOutboxScope(tenant,session,principal,fieldId,queueId))deny();x={...x};delete x.scope;}
    const generation=Object.hasOwn(x??{},'generation')?x.generation:null;if(generation!==null&&!rev(generation))deny();if(x&&Object.hasOwn(x,'generation')){x={...x};delete x.generation;}
    if(!id(x?.id))deny();
    if(x.kind==='record'){
     const planned=plannedSlots.find(s=>s.id===x.slot);
     if(!exact(x,['kind','id','slot','fieldBase','queueBase','state','value'])||!rev(x.fieldBase)||!rev(x.queueBase)||!planned)deny();
     const allowed=planned.metric==='completion'?['completed','pass']:planned.kind==='test'?['valid','pass','unmeasured']:['valid','foul','pass','unmeasured'];
     if(!allowed.includes(x.state)||!(x.state==='valid'?typeof x.value==='number'&&Number.isFinite(x.value)&&(planned.metric==='count'?Number.isSafeInteger(x.value)&&x.value>=0:x.value>0):x.value===null))deny();
     return store.submitRecordAndNext(tenant,session,principal,{id:x.id,field:fieldId,queue:queueId,fieldBase:x.fieldBase,queueBase:x.queueBase,result:{id:x.id+'-event',slot:x.slot,previous:null,state:x.state,value:x.value,source:'coach-reported',method:'manual',note:''}},null,generation);
    }
    const common=['kind','id','queueBase'];
    if(!rev(x.queueBase))deny();
    let e;
    if(x.kind==='call'&&exact(x,[...common,'slot']))e={kind:'call',slot:x.slot};
    else if(x.kind==='move'&&exact(x,[...common,'slot','before']))e={kind:'move',slot:x.slot,before:x.before};
    else if(x.kind==='availability'&&exact(x,[...common,'athlete','away']))e={kind:'availability',athlete:x.athlete,away:x.away};
    else if(x.kind==='return'&&exact(x,[...common,'slot']))e={kind:'release',slot:x.slot,disposition:'return'};
    else deny();
    const r=store.submit(tenant,session,principal,{id:x.id,stream:queueId,streamBase:x.queueBase,events:[{id:x.id+'-event',...e}]},null,generation);
    return {retry:r.retry}; // no global revision
   }
   
   // Generic timing routes are strictly scoped to provisioned fictional station principals.
   const timingPage=/^\/timing\/(fixture-[a-z0-9-]{1,80})\/(primary|backup)$/.exec(route);
   const timingApi=/^\/api\/timing\/(fixture-[a-z0-9-]{1,80})\/(primary|backup)(?:\/(action|inspect|case))?$/.exec(route);
   const timing=timingPage??timingApi;
   let timingPrincipal=null;
   if(timing){
    if(!teamMode||!active||timing[1]==='fixture-heat'||!definition.streams.some(s=>s.id===timing[1]&&s.kind==='heat')||!headView().customTiming.some(o=>o.station===timing[1]))deny();
    timingPrincipal=customTimerActor(timing[1],timing[2]);
    if(req.method==='GET'&&timingPage){const v=runnerView(timingPrincipal,timing[1]),title='Timing · '+v.stations[0].controls.checkpoints.at(-1).distance+' m · '+timing[2];return respond(res,200,scopedHtml(runnerHtml).replace('<h1>350m · shared start</h1>',()=>'<h1>'+title+'</h1>'),'text/html; charset=utf-8');}
    if(req.method==='GET'&&timingApi&&!timingApi[3])return respond(res,200,runnerView(timingPrincipal,timing[1]));
   }
   const fieldPage=/^\/field\/(fixture-[a-z0-9-]{1,80})\/(primary|backup)$/.exec(route),fieldApi=/^\/api\/field\/(fixture-[a-z0-9-]{1,80})\/(primary|backup)(?:\/(action))?$/.exec(route),customField=fieldPage??fieldApi;
   let customFieldScope=null;
   if(customField){
    if(!teamMode||!active||customField[1]===field||!headView().customField.some(o=>o.station===customField[1]))deny();
    const principal=customTimerActor(customField[1],customField[2]),v=store.stationSnapshot(tenant,session,principal),f=v.stations.find(s=>s.kind==='field'),q=v.stations.find(s=>s.kind==='queue');
    if(v.stations.length!==2||f?.id!==customField[1]||!q)deny();
    customFieldScope={principal,field:f.id,queue:q.id,slots:definition.streams.find(s=>s.id===f.id).definition.slots};
    if(req.method==='GET'&&fieldPage)return respond(res,200,scopedHtml(html.toString('utf8').replace('<h1>Standing broad jump</h1>','<h1>Custom field station</h1>').replace('<main id="coach-main" tabindex="-1">','<nav aria-label="Coaching navigation"><a href="/">Head coach overview</a></nav><main id="coach-main" tabindex="-1">')),'text/html; charset=utf-8');
    if(req.method==='GET'&&fieldApi&&!fieldApi[3])return respond(res,200,fieldView(principal,f.id,q.id));
   }
   if(teamMode&&req.method==='GET'&&route==='/group'&&!active&&groupCoach)return respond(res,200,scopedHtml(groupHtml),'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/team-group-demo-client.mjs')return respond(res,200,groupScript,'text/javascript; charset=utf-8');
   if(req.method==='GET'&&route==='/')return respond(res,200,teamMode?scopedHtml(headHtml):html,'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&['/station','/backup'].includes(route))return respond(res,200,scopedHtml(html.toString('utf8').replace('Standing broad jump','Shot put').replace('<main id="coach-main" tabindex="-1">','<nav aria-label="Coaching navigation"><a href="/">Head coach overview</a></nav><main id="coach-main" tabindex="-1">')),'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/templates')return respond(res,200,scopedHtml(readFileSync(new URL('./template-demo.html',import.meta.url))),'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/template-demo-client.mjs')return respond(res,200,readFileSync(new URL('./template-demo-client.mjs',import.meta.url)),'text/javascript; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/api/templates')return respond(res,200,templates.get());
   if(teamMode&&req.method==='GET'&&route.startsWith('/api/template?')){const q=new URL(route,origin).searchParams;return respond(res,200,templates.template(q.get('id'),Number(q.get('version'))));}
   if(teamMode&&req.method==='GET'&&route==='/team-demo-client.mjs')return respond(res,200,headScript,'text/javascript; charset=utf-8');
   if(teamMode&&req.method==='GET'&&['/runner','/runner-backup'].includes(route))return respond(res,200,scopedHtml(runnerHtml),'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/runner-demo-client.mjs')return respond(res,200,runnerScript,'text/javascript; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/api/runner')return respond(res,200,runnerView());
   if(teamMode&&req.method==='GET'&&route==='/api/runner-backup')return respond(res,200,runnerView(runnerBackup.actor));
   if(teamMode&&req.method==='GET'&&route==='/review')return respond(res,200,scopedHtml(reviewHtml),'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/team-review-client.mjs')return respond(res,200,reviewScript,'text/javascript; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/api/report-presets')return respond(res,200,store.listReportPresets(tenant,session,head.actor));
   if(teamMode&&req.method==='GET'&&route==='/api/review')return respond(res,200,store.reviewPreview(tenant,session,head.actor));
   if(teamMode&&req.method==='GET'&&route==='/api/replacements')return respond(res,200,store.replacementTracking(tenant,session,head.actor));
   if(teamMode&&req.method==='GET'&&route==='/inbox')return respond(res,200,scopedHtml(readFileSync(new URL('./coach-inbox.html',import.meta.url))),'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/coach-inbox-client.mjs')return respond(res,200,readFileSync(new URL('./coach-inbox-client.mjs',import.meta.url)),'text/javascript; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/coach-dashboard')return respond(res,200,readFileSync(new URL('./coach-dashboard.html',import.meta.url)),'text/html; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/coach-dashboard-client.mjs')return respond(res,200,readFileSync(new URL('./coach-dashboard-client.mjs',import.meta.url)),'text/javascript; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/api/coach-dashboard')return respond(res,200,{sourceSession:selected.session,inbox:store.coachInboxOverview(tenant,head.actor),analytics:store.analyticsCatalog(tenant,head.actor),presets:store.listAnalyticsPresets(tenant,head.actor)});
   if(teamMode&&req.method==='GET'&&route==='/api/inbox')return respond(res,200,store.coachInbox(tenant,session,head.actor));
   if(teamMode&&req.method==='GET'&&route==='/api/attendance')return respond(res,200,store.practiceAttendance(tenant,session,head.actor));
   if(teamMode&&req.method==='GET'&&route==='/api/head')return respond(res,200,headView());
   if(teamMode&&req.method==='GET'&&route==='/api/group'&&!active&&groupCoach)return respond(res,200,store.teamGroupOverview(tenant,session,groupCoach.actor));
   if(teamMode&&req.method==='GET'&&route==='/api/group-attendance'&&!active&&groupCoach)return respond(res,200,store.groupPracticeAttendance(tenant,session,groupCoach.actor));
   if(req.method==='GET'&&route==='/coach-theme.css')return respond(res,200,readFileSync(new URL('./coach-theme.css',import.meta.url)),'text/css; charset=utf-8');
   if(req.method==='GET'&&route==='/field-outbox.mjs')return respond(res,200,readFileSync(new URL('./field-outbox.mjs',import.meta.url)),'text/javascript; charset=utf-8');
   if(teamMode&&req.method==='GET'&&route==='/capture-outbox.mjs')return respond(res,200,readFileSync(new URL('./capture-outbox.mjs',import.meta.url)),'text/javascript; charset=utf-8');
   if(req.method==='GET'&&route==='/practice-sync-client.mjs')return respond(res,200,syncScript,'text/javascript; charset=utf-8');
   if(req.method==='GET'&&route==='/station-demo-client.mjs')return respond(res,200,script,'text/javascript; charset=utf-8');
   if(req.method==='GET'&&route==='/api/state')return respond(res,200,get());
   if(teamMode&&req.method==='GET'&&route==='/api/backup')return respond(res,200,fieldView(backup.actor));
   if(req.method!=='POST'||!(fieldApi?.[3]||timingApi?.[3]||route==='/api/action'||teamMode&&['/api/attendance','/api/phase','/api/review-edit','/api/review-seal','/api/report','/api/runner-action','/api/handoff','/api/backup-action','/api/timing-handoff','/api/runner-backup-action','/api/runner-inspect','/api/runner-backup-inspect','/api/template-save','/api/practice-group-save','/api/template-preview','/api/template-create','/api/report-preset-save','/api/report-preset-use','/api/capture-case','/api/backup-capture-case','/api/capture-decision','/api/coach-performance','/api/coach-performance-export','/api/analytics-preset-save','/api/analytics-preset-use','/api/analytics-preset-delete','/api/group-phase','/api/group-attendance'].includes(route)))return respond(res,404,{error:'Not found'});
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return respond(res,403,{error:'Same-origin JSON required'});
   const chunks=[];let size=0;
   for await(const chunk of req){size+=chunk.length;if(size>(route==='/api/attendance'||route==='/api/group-attendance'?32768:8192)){respond(res,413,{error:'Too large'});return;}chunks.push(chunk);}
   const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(fieldApi?.[3]){const f=customFieldScope,receipt=action(x,f.principal,f.field,f.queue,f.slots);return respond(res,200,{receipt,view:fieldView(f.principal,f.field,f.queue)});}
   if(timingApi?.[3]){
    const stream=timingApi[1],kind=timingApi[3];
    if(kind==='action'){const receipt=runnerAction(x,timingPrincipal,stream);return respond(res,200,{receipt,view:runnerView(timingPrincipal,stream)});}
    if(kind==='inspect'){if(!exact(x,['id','base','scope','event']))deny();return respond(res,200,store.inspectPendingCapture(tenant,session,timingPrincipal,stream,x));}
    if(kind==='case')return respond(res,200,store.submitCaptureCase(tenant,session,timingPrincipal,stream,x));
   }
   if(route==='/api/practice-group-save')return respond(res,200,templates.saveGroup(x));
   if(route==='/api/template-save')return respond(res,200,templates.save(x));
   if(route==='/api/template-preview')return respond(res,200,templates.preview(x));
   if(route==='/api/template-create')return respond(res,200,templates.create(x));
   if(['/api/capture-case','/api/backup-capture-case'].includes(route))return respond(res,200,store.submitCaptureCase(tenant,session,route==='/api/capture-case'?runnerContext.actor:runnerBackup.actor,'fixture-heat',x));
   if(route==='/api/analytics-preset-save'){const receipt=store.saveAnalyticsPreset(tenant,head.actor,x);return respond(res,200,{receipt,presets:store.listAnalyticsPresets(tenant,head.actor)});}
   if(route==='/api/analytics-preset-use'){if(!exact(x,['id']))deny();return respond(res,200,store.useAnalyticsPreset(tenant,head.actor,x.id));}
   if(route==='/api/analytics-preset-delete'){if(!exact(x,['id']))deny();const receipt=store.deleteAnalyticsPreset(tenant,head.actor,x.id);return respond(res,200,{receipt,presets:store.listAnalyticsPresets(tenant,head.actor)});}
   if(route==='/api/coach-performance-export')return respond(res,200,store.exportCoachPerformance(tenant,head.actor,x));
   if(route==='/api/coach-performance')return respond(res,200,store.coachPerformance(tenant,head.actor,x));
   if(route==='/api/capture-decision')return respond(res,200,store.decideCaptureCase(tenant,session,head.actor,x));
   if(route==='/api/group-attendance'&&teamMode&&!active&&groupCoach){
    const result=store.submitGroupPracticeAttendance(tenant,session,groupCoach.actor,x);
    return respond(res,200,result);
   }
   if(route==='/api/group-phase'&&teamMode&&!active&&groupCoach){
    if(!exact(x,['id','base','group','block','action'])||!id(x.id)||!x.id.startsWith('fixture-ui-')||!rev(x.base)||!fixtureId(x.group)||!fixtureId(x.block)||!['start','finish'].includes(x.action))deny();
    const receipt=store.submitPhase(tenant,session,groupCoach.actor,x);
    return respond(res,200,{receipt:{retry:receipt.retry},view:store.teamGroupOverview(tenant,session,groupCoach.actor)});
   }
   if(route==='/api/attendance'){const result=store.submitPracticeAttendance(tenant,session,head.actor,x);return respond(res,200,{...result,view:headView()});}
   if(route==='/api/phase'){
    if(!exact(x,x.action==='replacement-record'?['id','base','action','group','block','athlete','previous','state','value']:x.action==='replace-batch'?['id','base','action','changes','confirmDrained']:x.action==='substitute'?['id','base','group','block','action','replacement']:['id','base','group','block','action'])||!id(x.id)||!rev(x.base))deny();
    const receipt=store.submitPhase(tenant,session,head.actor,x);
    return respond(res,200,{receipt:{retry:receipt.retry},view:headView()});
   }
   if(route==='/api/handoff'){
    const receipt=store.handoffFieldStation(tenant,session,head.actor,x);return respond(res,200,{...receipt,view:headView()});
   }
   if(route==='/api/backup-action'){
    const receipt=action(x,backup.actor);return respond(res,200,{receipt,view:fieldView(backup.actor)});
   }
   if(['/api/runner-inspect','/api/runner-backup-inspect'].includes(route)){if(!exact(x,['id','base','scope','event']))deny();return respond(res,200,store.inspectPendingCapture(tenant,session,route==='/api/runner-inspect'?runnerContext.actor:runnerBackup.actor,'fixture-heat',x));}
   if(route==='/api/timing-handoff'){const receipt=store.handoffTimingStation(tenant,session,head.actor,x);return respond(res,200,{receipt,view:headView()});}
   if(route==='/api/runner-backup-action'){const receipt=runnerAction(x,runnerBackup.actor);return respond(res,200,{receipt,view:runnerView(runnerBackup.actor)});}
   if(route==='/api/runner-action'){
    const receipt=runnerAction(x);return respond(res,200,{receipt,view:runnerView()});
   }
   if(route==='/api/review-edit'){
    const receipt=store.reviewCorrect(tenant,session,head.actor,x);return respond(res,200,{receipt,view:store.reviewPreview(tenant,session,head.actor)});
   }
   if(route==='/api/review-seal'){
    const receipt=store.sealReview(tenant,session,head.actor,x);return respond(res,200,{receipt,view:store.reviewPreview(tenant,session,head.actor)});
   }
   if(route==='/api/report-preset-save'){
    const receipt=store.saveReportPreset(tenant,session,head.actor,x);return respond(res,200,{receipt,view:store.reviewPreview(tenant,session,head.actor),presets:store.listReportPresets(tenant,session,head.actor)});
   }
   if(route==='/api/report-preset-use'){if(!exact(x,['id']))deny();return respond(res,200,store.useReportPreset(tenant,session,head.actor,x.id));}
   if(route==='/api/report'){
    const r=store.reviewedReport(tenant,session,head.actor,x);
    return respond(res,200,r);
   }
   const receipt=action(x);
   return respond(res,200,{receipt,view:get()});
  }catch{return respond(res,409,{error:'Action not accepted or could not be confirmed. Refresh or retry the same action.'});}
 });
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});}catch(e){store.close();throw e;}
 return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((resolve,reject)=>server.close(e=>{store.close();e?reject(e):resolve();}))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const dir=mkdtempSync(join(tmpdir(),'bfit-station-demo-')),d=await startStationDemo({path:join(dir,'demo.sqlite'),port:0,teamMode:process.argv.includes('--team'),multiRunner:process.argv.includes('--multi-runner')});
 console.log('Fictional BFit practice demo: '+d.url);
 const stop=async()=>{await d.close();rmSync(dir,{recursive:true,force:true});};
 process.once('SIGINT',()=>{stop().catch(console.error);});process.once('SIGTERM',()=>{stop().catch(console.error);});
}
export {startStationDemo};
