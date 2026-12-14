// Disposable research adapter; no live account, API, or migration.
// Trusted caller supplies principal and pinned manifest at fixture setup only.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const digest=s=>createHash('sha256').update(s).digest('hex');
const held=()=>{throw Error('request held');};
function attemptOperations(db,deps){
 function read(key,principal){
  const row=db.prepare('SELECT * FROM attempts WHERE id=?').get(key);
  if(!row||row.subject!==principal||row.active!==1)held();
  const entries=db.prepare('SELECT kind,body FROM events WHERE attempt=? ORDER BY seq').all(key);
  const pinned=JSON.parse(row.pinned),work=[],corrections=[];
  if(pinned.acceptedManifest?.scope?.attempt!==key||pinned.acceptedManifest.scope.subject!==principal)held();
  if(deps.authorizeAttempt&&deps.authorizeAttempt(db,key,principal,pinned)!==true)held();
  for(const e of entries){const list=e.kind==='work'?work:corrections;list.push(JSON.parse(e.body));}
  return {revision:row.revision,pinned,work,corrections,count:entries.length};
 }
 function review(fn,input){const q=fn(input,null,deps);if(q.status!=='REVIEW_REQUIRED')held();const r=fn(input,{challenge:q.challenge,confirm:true},deps);if(r.status!=='REVIEWED_DRAFT_ONLY'||!r.draft)held();return r.draft;}
 function append(key,principal,request,fault=false,practiceAdmission=false){
  if(!id(key)||!id(principal)||!exact(request,['id','base','kind','events'])||!id(request.id)||!Number.isSafeInteger(request.base)||request.base<0||!['work','correction'].includes(request.kind)||!Array.isArray(request.events)||!request.events.length||request.events.length>100)held();
  const payload=JSON.stringify(request);if(Buffer.byteLength(payload)>262144)held();
  if(!practiceAdmission&&[request.id,...request.events.map(e=>e?.id)].some(x=>typeof x==='string'&&x.startsWith('fixture-admission-')))held();
   const s=read(key,principal),hash=digest(payload);
   const old=db.prepare('SELECT actor,digest,revision FROM receipts WHERE attempt=? AND id=?').get(key,request.id);
   if(old){if(old.actor!==principal||old.digest!==hash)held();return {revision:old.revision,retry:true};}
   if(s.revision!==request.base)held();
   const ledger={...s.pinned,accepted:s.work,baseCount:s.work.length,incoming:[]};
   let nextWork=s.work,nextCorrections=s.corrections;
   if(request.kind==='work')nextWork=review(deps.sidedLedgerPreview,{...ledger,incoming:request.events}).events;
   else {
    // Never accept actor attribution from the request.
    const incoming=request.events.map(e=>{if(!exact(e,['id','step','previous','reason','result']))held();return {id:e.id,step:e.step,previous:e.previous,actor:principal,reason:e.reason,result:e.result};});
    nextCorrections=review(deps.actualCorrectionPreview,{ledger,accepted:s.corrections,incoming,baseCorrectionCount:s.corrections.length,baseWorkoutCount:s.work.length}).corrections;
   }
   // Revalidate BOTH streams together, including cross-stream event ID collisions.
   const final=review(deps.actualCorrectionPreview,{ledger:{...ledger,accepted:nextWork,baseCount:nextWork.length},accepted:nextCorrections,incoming:[],baseCorrectionCount:nextCorrections.length,baseWorkoutCount:nextWork.length});
   if(!eq(final.originalEvents,nextWork)||!eq(final.corrections,nextCorrections)||!eq(nextWork.slice(0,s.work.length),s.work)||!eq(nextCorrections.slice(0,s.corrections.length),s.corrections))held();
   const fresh=request.kind==='work'?nextWork.slice(s.work.length):nextCorrections.slice(s.corrections.length);
   if(!fresh.length)held(); // exact receipt retry only; do not create new receipts for event retries
   const put=db.prepare('INSERT INTO events VALUES(?,?,?,?,?)');
   fresh.forEach((e,i)=>put.run(key,s.count+i,e.id,request.kind,JSON.stringify(e)));
   if(fault)held();
   if(db.prepare('UPDATE attempts SET revision=revision+1 WHERE id=? AND revision=? AND active=1').run(key,s.revision).changes!==1)held();
   db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?)').run(key,request.id,principal,hash,s.revision+1);
   return {revision:s.revision+1,retry:false};
 }
 return {read,review,append};
}
// Internal only: caller owns transaction and current authorization.
function appendAttemptInTransaction(db,key,principal,request,deps,fault=false){if(typeof deps.authorizeAttempt!=='function')held();return attemptOperations(db,deps).append(key,principal,request,fault,true);}
function openAttemptStore(path,deps){
 const db=new DatabaseSync(path);db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY, subject TEXT NOT NULL, revision INTEGER NOT NULL, active INTEGER NOT NULL, pinned TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS events(attempt TEXT REFERENCES attempts(id), seq INTEGER, id TEXT, kind TEXT, body TEXT NOT NULL, PRIMARY KEY(attempt,seq), UNIQUE(attempt,id));
 CREATE TABLE IF NOT EXISTS receipts(attempt TEXT REFERENCES attempts(id), id TEXT, actor TEXT NOT NULL, digest TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(attempt,id));`);
 function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function seed(key,manifestInput){
  const m=deps.sidedManifest(manifestInput,deps);
  if(!id(key)||m.status!=='REVIEW_REQUIRED'||!id(m.scope.subject)||m.scope.attempt!==key)held();
  db.prepare('INSERT INTO attempts VALUES(?,?,0,1,?)').run(key,m.scope.subject,JSON.stringify({manifestInput,acceptedManifest:m}));
 }
 const {read,review,append}=attemptOperations(db,deps);
 function submit(key,principal,request,fault=false){return transaction(()=>append(key,principal,request,fault));}
 function snapshot(key,principal){return transaction(()=>{const s=read(key,principal);return {revision:s.revision,...review(deps.actualCorrectionPreview,{ledger:{...s.pinned,accepted:s.work,baseCount:s.work.length,incoming:[]},accepted:s.corrections,incoming:[],baseCorrectionCount:s.corrections.length,baseWorkoutCount:s.work.length})};});}
 // Test-only retirement; not a lifecycle or erasure implementation.
 function retire(key){db.prepare('UPDATE attempts SET active=0 WHERE id=?').run(key);}
 return {seed,submit,snapshot,retire,close:()=>db.close()};
}
// Same ordinary canonical writer, with the caller's transaction and exact
// authorization callback; does NOT unlock reserved practice-admission IDs.
function appendOrdinaryAttemptInTransaction(db,key,principal,request,deps,fault=false){if(typeof deps.authorizeAttempt!=='function')held();return attemptOperations(db,deps).append(key,principal,request,fault,false);}
export {openAttemptStore,appendAttemptInTransaction,appendOrdinaryAttemptInTransaction};
