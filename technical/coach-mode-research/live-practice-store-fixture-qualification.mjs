// Native transaction adapter test with an explicitly small fixture reducer, not the full semantic engine.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {openLivePracticeStore} from './live-practice-store.mjs';
const tenant='fixture-org',session='fixture-session',actor='fixture-coach';
const definition={tenant,id:session,athletes:['fixture-a']};
const context={tenant,actor,active:true};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const request=(i,base=i-1)=>({id:'fixture-request-'+i,base,stream:'attendance',events:[{id:'fixture-event-'+i,state:'present'}]});
const deps={livePracticeSession(i,c){
 if(!c.active)return {status:'HOLD'};
 const a=i.accepted.slice(),r=i.request;let retry=false;
 if(r){const prior=a.find(x=>x.request.id===r.id);if(prior){if(prior.actor!==c.actor||!eq(prior.request,r))return {status:'HOLD'};retry=true;}else{if(r.base!==i.revision)return {status:'HOLD'};a.push({actor:c.actor,request:r});}}
 return {status:'REVIEWED_DRAFT_ONLY',revision:a.length,retry,draft:{session:i.session,accepted:a,roster:a.map(x=>x.request.events[0]),streams:[]}};
}};
if(process.argv[2]==='child'){
 const s=openLivePracticeStore(process.argv[3],deps);try{s.submit(tenant,session,actor,request(Number(process.argv[4]),Number(process.argv[5])),process.argv[6]||null);}finally{s.close();}process.exit(0);
}
const dir=mkdtempSync(join(tmpdir(),'bfit-live-store-')),path=join(dir,'live.sqlite');let s=openLivePracticeStore(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
try{
 s.seed(definition,[context]);
 check('initial revision zero',()=>assert.equal(s.snapshot(tenant,session,actor).revision,0));
 check('duplicate session seed held',()=>assert.throws(()=>s.seed(definition,[context])));
 check('first write persists',()=>assert.deepEqual(s.submit(tenant,session,actor,request(1)),{revision:1,retry:false}));
 check('exact retry no duplicate',()=>assert.deepEqual(s.submit(tenant,session,actor,request(1)),{revision:1,retry:true}));
 check('changed request held',()=>assert.throws(()=>s.submit(tenant,session,actor,{...request(1),events:[]})));
 check('stale request held',()=>assert.throws(()=>s.submit(tenant,session,actor,request(2,0))));
 check('rollback after insert leaves revision and log',()=>{assert.throws(()=>s.submit(tenant,session,actor,request(2),'rollback'));assert.equal(s.snapshot(tenant,session,actor).revision,1);});
 check('foreign tenant and actor held',()=>{assert.throws(()=>s.snapshot('fixture-other',session,actor));assert.throws(()=>s.snapshot(tenant,session,'fixture-other'));});
 s.close();s=openLivePracticeStore(path,deps);
 check('reopen retains receipt and snapshot',()=>{assert.equal(s.snapshot(tenant,session,actor).roster.length,1);assert.equal(s.submit(tenant,session,actor,request(1)).retry,true);});
 check('real process exit before commit rolls back',()=>{const c=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'child',path,'2','1','exit-before-commit']);assert.equal(c.status,71);assert.equal(s.snapshot(tenant,session,actor).revision,1);});
 check('second connection writes once',()=>{const peer=openLivePracticeStore(path,deps);try{assert.equal(peer.submit(tenant,session,actor,request(2)).revision,2);assert.equal(s.submit(tenant,session,actor,request(2)).retry,true);}finally{peer.close();}});
 check('revoked context denies read and retry',()=>{s.replaceContext(tenant,session,actor,{...context,active:false});assert.throws(()=>s.snapshot(tenant,session,actor));assert.throws(()=>s.submit(tenant,session,actor,request(2)));});
 s.replaceContext(tenant,session,actor,context);
 check('retired session held',()=>{s.retire(tenant,session);assert.throws(()=>s.snapshot(tenant,session,actor));assert.throws(()=>s.submit(tenant,session,actor,request(2)));});
 console.log(n+'/'+n+' native storage fixture checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
