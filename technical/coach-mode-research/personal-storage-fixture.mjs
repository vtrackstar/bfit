// Disposable Personal persistence rehearsal. The existing pinned consumer
// reducer is the only ledger authority. Not a production DB or authorization.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {personalTemplatePreview,personalSessionPreview,personalActualPreview} from './personal-authoring-preview.mjs';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(v=>Object.hasOwn(o,v));
const id=v=>typeof v==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(v);
const json=JSON.stringify,hash=x=>createHash('sha256').update(json(x)).digest('hex');
const hold=()=>{throw Error('request held');};
const queueScope=g=>hash(['fixture-personal-outbox-v1',g.tenant,g.subject,g.epoch]);
export function openPersonalStorageFixture(path,ledger,checkAttempt){
 const db=new DatabaseSync(path);
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS personal_fixture_state (scope TEXT PRIMARY KEY, body TEXT NOT NULL);');
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function context(g){
  if(!exact(g,['tenant','subject','actor','scope','active','epoch'])||g.active!==true||g.actor!==g.subject||g.scope!=='fixture-self-log'||![g.tenant,g.subject].every(id)||!Number.isSafeInteger(g.epoch)||g.epoch<1)hold();
  const scope={tenant:g.tenant,subject:g.subject},key=hash(scope),row=db.prepare('SELECT body FROM personal_fixture_state WHERE scope=?').get(key);
  // Do not silently reset or migrate old generation state.
  const state=row?JSON.parse(row.body):{ledger:ledger.init(g),templates:[],sessions:[],provenance:[],receipts:[]};
  if(ledger.report(state.ledger,g).status!=='fixture-report')hold();
  return {scope,key,state};
 }
 function read(g){return tx(()=>{const {state}=context(g);return {scope:queueScope(g),epoch:g.epoch,templates:state.templates,sessions:state.sessions,provenance:state.provenance,report:ledger.report(state.ledger,g),version:state.ledger.version};});}
 function receipt(g,c,expectedScope){return tx(()=>{
  const {state}=context(g),scope=queueScope(g);
  if(expectedScope!==scope||!c||!id(c.id)||c.epoch!==g.epoch||!Number.isSafeInteger(c.expectedVersion)||c.expectedVersion<0||json(c).length>262144)hold();
  const digest=hash(c),prior=state.receipts.find(r=>r.id===c.id);
  if(prior){if(prior.digest!==digest)hold();return {status:'confirmed',scope,...prior.receipt};}
  return {status:c.expectedVersion===state.ledger.version?'absent':'conflict',scope,id:c.id,digest};
 });}
 // Narrow same-slot stale completed log comparison. No mutation, no
 // automatic rebase, no review of unsupported lifecycle commands.
 function conflict(g,c,expectedScope){return tx(()=>{
  const {state,scope}=context(g),key=queueScope(g);
  if(expectedScope!==key||!exact(c,['id','epoch','expectedVersion','type','sessionId','actual'])||!id(c.id)||c.epoch!==g.epoch||c.type!=='log'||!Number.isSafeInteger(c.expectedVersion)||c.expectedVersion<0||c.expectedVersion>=state.ledger.version||state.receipts.some(r=>r.id===c.id)||state.ledger.attempts.some(a=>a.id===c.actual?.id))hold();
  const s=state.sessions.find(s=>s.context.session.id===c.sessionId),p=personalActualPreview(c.actual,s,scope,checkAttempt);
  if(p.status!=='personal-actual-preview-only'||p.record.status!=='completed'||p.record.supersedes!==null)hold();
  const report=ledger.report(state.ledger,g);
  if(report.sessions.find(x=>x.id===c.sessionId)?.lifecycle!=='started')hold();
  const head=report.attemptHeads.find(a=>a.session===c.sessionId&&a.line===p.record.line&&a.bout===p.record.bout);
  if(!head||head.status!=='completed'||head.protocol!==p.record.protocol||head.basis!==p.record.basis||head.kind!==p.record.kind)hold();
  const prov=state.provenance.filter(x=>x.id===head.id);
  if(prov.length!==1||prov[0].sessionDigest!==s.digest||prov[0].loadUnit!==p.provenance.loadUnit)hold();
  const saved=personalActualPreview({...c.actual,id:head.id,values:prov[0].originalValues,supersedes:head.supersedes},s,scope,checkAttempt);
  if(saved.status!=='personal-actual-preview-only'||json(saved.record)!==json(head))hold();
  return {scope:key,digest:hash(c),version:state.ledger.version,sessionId:c.sessionId,line:head.line,bout:head.bout,head:head.id,basis:head.basis,loadUnit:prov[0].loadUnit,savedValues:prov[0].originalValues,pendingValues:p.provenance.originalValues};
 });}
 function execute(g,c,failBeforeCommit=false,expectedScope=undefined){return tx(()=>{
  const {scope,key,state}=context(g);
  if(expectedScope!==undefined&&expectedScope!==queueScope(g))hold();
  if(!c||!id(c.id)||!Number.isSafeInteger(c.expectedVersion)||c.expectedVersion<0||c.epoch!==g.epoch||json(c).length>262144)hold();
  const digest=hash(c),prior=state.receipts.find(r=>r.id===c.id);
  if(prior){if(prior.digest!==digest)hold();return {...prior.receipt,retry:true};}
  if(c.expectedVersion!==state.ledger.version||state.receipts.length>=10000)hold();
  const base={id:c.id,epoch:c.epoch,expectedVersion:c.expectedVersion};
  let command,receipt={id:c.id,digest,retry:false};
  if(c.type==='create'){
   if(!exact(c,['id','epoch','expectedVersion','type','input','reviewDigest','saveTemplate'])||typeof c.saveTemplate!=='boolean')hold();
   const p=personalSessionPreview(c.input,scope);
   if(p.status!=='personal-session-preview-only'||p.digest!==c.reviewDigest||state.sessions.some(s=>s.context.session.id===p.context.session.id))hold();
   if(c.saveTemplate){
    const t=personalTemplatePreview(c.input.template),saved=state.templates.find(x=>x.definition.id===t.definition.id&&x.definition.version===t.definition.version);
    if(saved&&saved.digest!==t.digest)hold();
    if(!saved){if(state.templates.length>=200)hold();state.templates.push(t);}
   }
   state.sessions.push(p);command={...base,type:'assign',session:p.context.session};receipt.session=p.context.session.id;
  }else if(c.type==='start'||c.type==='close'){
   if(!exact(c,c.type==='start'?['id','epoch','expectedVersion','type','sessionId']:['id','epoch','expectedVersion','type','sessionId','completion'])||!state.sessions.some(s=>s.context.session.id===c.sessionId))hold();
   command={...base,type:c.type,sessionId:c.sessionId,...(c.type==='close'?{completion:c.completion}:{})};
  }else if(c.type==='log'||c.type==='correct'){
   if(!exact(c,['id','epoch','expectedVersion','type','sessionId','actual']))hold();
   const session=state.sessions.find(s=>s.context.session.id===c.sessionId),p=personalActualPreview(c.actual,session,scope,checkAttempt);
   if(p.status!=='personal-actual-preview-only'||(c.type==='log')!==(p.record.supersedes===null))hold();
   command={...base,type:c.type,attempt:p.record};state.provenance.push({id:p.record.id,...p.provenance});
  }else hold();
  const result=ledger.execute(state.ledger,g,command);
  if(result.status!=='fixture-applied')hold();
  state.ledger=result.state;receipt.version=result.receiptVersion;
  state.receipts.push({id:c.id,digest,receipt});
  const encoded=json(state);if(Buffer.byteLength(encoded)>8*1024*1024)hold();
  db.prepare('INSERT INTO personal_fixture_state VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET body=excluded.body').run(key,encoded);
  if(failBeforeCommit)throw Error('fixture rollback');
  return receipt;
 });}
 return {read,execute,receipt,conflict,close:()=>db.close()};
}
