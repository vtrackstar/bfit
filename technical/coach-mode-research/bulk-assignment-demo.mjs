// Local-only fictional cohort, using the existing canonical assignment and attempt stores.
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {openPublishedWorkflow} from './published-workflow-store.mjs';
import {openSavedGroups} from './saved-group-store.mjs';
import {historyDemoDeps as deps,tenant,coach,program,occurrence,date,roster,rule,context} from './history-demo-fixture.mjs';
const people=['Alex','Blair','Casey','Drew'].map(name=>({name,id:'fixture-'+name.toLowerCase(),slug:name.toLowerCase()}));
const ids=people.map(p=>p.id),block='fixture-squat';
const groupRule={...rule,fixed:ids},groupRoster={...roster,athletes:people.map(p=>({tenant,id:p.id,name:p.name,active:true,memberships:[]})),grants:ids.map(athlete=>({...roster.grants[0],athlete}))};
const rc={...context.recurring,acceptedRule:groupRule,roster:groupRoster,existing:[]},ctx={recurring:rc,facility:{...context.facility,requirements:[],locations:[],protections:[]}};
const recurring={rule:groupRule,occurrence,occurrenceDate:date},rq=deps.recurringRosterPreview(recurring,rc,null,deps);
const reviewInput={recurring,recurringApproval:{challenge:rq.challenge,confirm:true,include:ids},locationChoices:ids.map(athlete=>({athlete,location:null})),alternatives:[]},fq=deps.recurringFacilityPreview(reviewInput,ctx,null,deps);
const request={request:'fixture-bulk-assignment',baseRevision:0,reviewInput,approval:{challenge:fq.challenge,confirm:true,include:ids,acknowledgeCapacityWarnings:false}};
const prescription={date,session:'fixture-am',order:1,role:'main',exercise:'Squat',kind:'sets-reps',sets:[3,3],dose:[5,5],sideBasis:'total',load:{range:[60,60],unit:'kg',basis:'combined'},notes:''};
const publication={tenant,program,version:1,occurrence,date,blocks:[{id:block,variants:[{id:'fixture-standard',checks:[],body:{prescription,setCount:3,betweenSetsSeconds:120,sidePolicy:null},protocol:{id:'fixture-reps',version:1,method:'manual',metric:'reps',unit:'count'}}]}]};
const digest=createHash('sha256').update(JSON.stringify(publication)).digest('hex');
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const html=readFileSync(new URL('./bulk-assignment-demo.html',import.meta.url)),script=readFileSync(new URL('./bulk-assignment-client.mjs',import.meta.url));
async function startBulkAssignmentDemo({path,resume=false}){
 const store=openPublishedWorkflow(path,deps);
 if(!resume){store.seed(tenant,occurrence,ctx,[groupRoster]);if(store.register(publication).digest!==digest)throw Error('publication mismatch');}
 const groups=openSavedGroups(path);
 const state=()=>store.fixtureState(tenant,occurrence,coach);
 const schedule=person=>store.athleteSchedule(tenant,occurrence,person.id);
 const coachView=()=>({people:people.map(p=>({...p,workout:schedule(p)[0]??null})),assigned:state().assignments.length===people.length,savedGroups:groups.view(tenant,occurrence,coach),shared:{prescription,setCount:3,betweenSetsSeconds:120},block});
 const baseEnvelope={publicationDigest:digest,request};
 const preview=overrides=>{
  if(!Array.isArray(overrides)||state().assignments.length!==0)throw Error('held');
  if(overrides.length)return store.previewAssignmentOverrides(tenant,occurrence,coach,{...baseEnvelope,overrides});
  return {status:'REVIEW_REQUIRED',challenge:createHash('sha256').update(JSON.stringify(['standard',digest,request])).digest('hex'),changes:[],writeAuthorized:false};
 };
 const send=(res,code,x,type='application/json')=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(type==='application/json'?JSON.stringify(x):x);};
 const server=createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port;
  try{
   if(req.headers.host!==origin.slice(7))return send(res,403,{error:'Host denied'});
   const person=people.find(p=>req.url==='/athlete/'+p.slug||req.url==='/api/athlete/'+p.slug||req.url==='/api/athlete/'+p.slug+'/admit'||req.url==='/api/athlete/'+p.slug+'/actual');
   if(req.method==='GET'&&(req.url==='/'||person&&req.url==='/athlete/'+person.slug))return send(res,200,html,'text/html; charset=utf-8');
   if(req.method==='GET'&&req.url==='/coach-theme.css')return send(res,200,readFileSync(new URL('./coach-theme.css',import.meta.url)),'text/css; charset=utf-8');
   if(req.method==='GET'&&req.url==='/bulk-assignment-client.mjs')return send(res,200,script,'text/javascript; charset=utf-8');
   if(req.method==='GET'&&req.url==='/api/coach')return send(res,200,coachView());
   if(req.method==='GET'&&person&&req.url==='/api/athlete/'+person.slug)return send(res,200,{name:person.name,workout:schedule(person)[0]??null});
   if(req.method!=='POST'||!(['/api/preview','/api/assign','/api/groups'].includes(req.url)||person&&['/api/athlete/'+person.slug+'/admit','/api/athlete/'+person.slug+'/actual'].includes(req.url)))return send(res,404,{error:'Not found'});
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,403,{error:'Origin denied'});
   const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>250000)return send(res,413,{error:'Too large'});chunks.push(c);}
   const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(req.url==='/api/groups'){const receipt=groups.save(tenant,occurrence,coach,x);return send(res,200,{receipt,view:coachView()});}
   if(req.url==='/api/preview'){if(!exact(x,['overrides']))throw Error('held');return send(res,200,preview(x.overrides));}
   if(req.url==='/api/assign'){
    if(!exact(x,['overrides','approval'])||!Array.isArray(x.overrides)||!exact(x.approval,['challenge','confirm'])||x.approval.confirm!==true)throw Error('held');
    let receipt;
    if(x.overrides.length)receipt=store.submitAssignment(tenant,occurrence,coach,{...baseEnvelope,overrides:x.overrides,overrideApproval:x.approval});
    else{const challenge=createHash('sha256').update(JSON.stringify(['standard',digest,request])).digest('hex');if(x.approval.challenge!==challenge)throw Error('held');receipt=store.submitAssignment(tenant,occurrence,coach,baseEnvelope);}
    return send(res,200,{receipt,view:coachView()});
   }
   const card=schedule(person)[0];if(!card)throw Error('held');
   if(req.url.endsWith('/admit')){if(!exact(x,['assignment','block'])||x.assignment!==card.assignment||x.block!==card.block)throw Error('held');store.admit(tenant,card.assignment,person.id,card.block);}
   else{if(!exact(x,['attempt','request'])||x.attempt!==card.attempt||!card.attempt)throw Error('held');store.submit(tenant,card.attempt,person.id,x.request);}
   return send(res,200,{name:person.name,workout:schedule(person)[0]??null});
  }catch{return send(res,409,{error:'Action held. Review or refresh.'});}
 });
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});}catch(e){groups.close();store.close();throw e;}
 return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((resolve,reject)=>server.close(e=>{groups.close();store.close();e?reject(e):resolve();}))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const dir=mkdtempSync(join(tmpdir(),'bfit-bulk-demo-')),d=await startBulkAssignmentDemo({path:join(dir,'db.sqlite')});console.log(d.url);const stop=async()=>{await d.close();rmSync(dir,{recursive:true,force:true});};process.once('SIGINT',stop);process.once('SIGTERM',stop);}
export {startBulkAssignmentDemo};
