// Fixture-only saved selection groups. Not authoritative roster membership, grants, or assignments.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {rosterSelector} from './roster-selector-preview.mjs';
const json=JSON.stringify,hash=x=>createHash('sha256').update(json(x)).digest('hex');
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
const label=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=80&&!/[\u0000-\u001f\u007f]/.test(x);
// Shared storage operations; authorization comes exclusively from the server-side scope loader.
function savedGroupOperations(db,tx,scopeContext){
 db.exec(`CREATE TABLE IF NOT EXISTS saved_group_scope(tenant TEXT, actor TEXT, revision INTEGER NOT NULL, PRIMARY KEY(tenant,actor));
 CREATE TABLE IF NOT EXISTS saved_group(tenant TEXT, actor TEXT, id TEXT, body TEXT NOT NULL, PRIMARY KEY(tenant,actor,id));
 CREATE TABLE IF NOT EXISTS saved_group_receipt(tenant TEXT, actor TEXT, id TEXT, digest TEXT NOT NULL, PRIMARY KEY(tenant,actor,id));`);
 function scope(tenant,occurrence,actor){
  if(![tenant,occurrence,actor].every(id))hold();
  const authorized=scopeContext(tenant,occurrence,actor);
  if(!(authorized?.allowed instanceof Set)||typeof authorized.rosterChallenge!=='string')hold();
  const revision=db.prepare('SELECT revision FROM saved_group_scope WHERE tenant=? AND actor=?').get(tenant,actor)?.revision??0;
  const groups=db.prepare('SELECT body FROM saved_group WHERE tenant=? AND actor=? ORDER BY id').all(tenant,actor).map(r=>JSON.parse(r.body));
  return {revision,groups,allowed:authorized.allowed,rosterChallenge:authorized.rosterChallenge};
 }
 function visible(s){
  const parents=new Map(s.groups.filter(g=>g.parent===null&&g.members.every(x=>s.allowed.has(x))).map(g=>[g.id,g]));
  return s.groups.filter(g=>g.members.every(x=>s.allowed.has(x))&&(g.parent===null||parents.has(g.parent))).sort((a,b)=>a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
 }
 function result(s){return {revision:s.revision,groups:visible(s),rosterChallenge:hash(s.rosterChallenge),eligible:[...s.allowed].sort()};}
 function view(tenant,occurrence,actor){return tx(()=>result(scope(tenant,occurrence,actor)));}
 function save(tenant,occurrence,actor,input){
  if(!exact(input,['id','base','rosterChallenge','kind','group'])||!id(input.id)||!Number.isSafeInteger(input.base)||input.base<0||typeof input.rosterChallenge!=='string'||!/^[0-9a-f]{64}$/.test(input.rosterChallenge)||!['save','archive'].includes(input.kind)||Buffer.byteLength(json(input))>100000)hold();
  return tx(()=>{
   const s=scope(tenant,occurrence,actor),accessible=new Map(visible(s).map(g=>[g.id,g])),groups=new Map(s.groups.map(g=>[g.id,g]));
   if(hash(s.rosterChallenge)!==input.rosterChallenge)hold();
   const requestDigest=hash([occurrence,input]),prior=db.prepare('SELECT digest FROM saved_group_receipt WHERE tenant=? AND actor=? AND id=?').get(tenant,actor,input.id);
   if(prior){if(prior.digest!==requestDigest)hold();return {...result(s),retry:true};}
   if(input.base!==s.revision||s.revision>=1e9)hold();
   const g=input.group;
   if(input.kind==='save'){
    if(!exact(g,['id','label','parent','members'])||!id(g.id)||!label(g.label)||!(g.parent===null||id(g.parent))||!Array.isArray(g.members)||!g.members.length||g.members.length>1000||new Set(g.members).size!==g.members.length||g.members.some(x=>!id(x)||!s.allowed.has(x)))hold();
    if(groups.has(g.id)&&!accessible.has(g.id)||!groups.has(g.id)&&groups.size>=100)hold();
    if(s.groups.some(x=>x.id!==g.id&&x.label.toLowerCase()===g.label.toLowerCase()))hold();
    const parent=g.parent===null?null:accessible.get(g.parent);
    if(g.parent!==null&&(!parent||parent.parent!==null||parent.id===g.id||g.members.some(x=>!parent.members.includes(x))))hold();
    if(s.groups.some(x=>x.parent===g.id&&(g.parent!==null||x.members.some(m=>!g.members.includes(m)))))hold();
    const next={id:g.id,label:g.label,parent:g.parent,members:[...g.members].sort()};
    db.prepare('INSERT INTO saved_group VALUES(?,?,?,?) ON CONFLICT(tenant,actor,id) DO UPDATE SET body=excluded.body').run(tenant,actor,g.id,json(next));
   }else{
    if(!exact(g,['id'])||!accessible.has(g.id)||s.groups.some(x=>x.parent===g.id))hold();
    db.prepare('DELETE FROM saved_group WHERE tenant=? AND actor=? AND id=?').run(tenant,actor,g.id);
   }
   db.prepare('INSERT INTO saved_group_scope VALUES(?,?,?) ON CONFLICT(tenant,actor) DO UPDATE SET revision=excluded.revision').run(tenant,actor,s.revision+1);
   db.prepare('INSERT INTO saved_group_receipt VALUES(?,?,?,?)').run(tenant,actor,input.id,requestDigest);
   return {...result(scope(tenant,occurrence,actor)),retry:false};
  });
 }
 return {view,save};
}

function openSavedGroups(path){
 const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000;');
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}
 function scopeContext(tenant,occurrence,actor){
  if(![tenant,occurrence,actor].every(id))hold();
  const row=db.prepare('SELECT body FROM roster WHERE tenant=? AND occurrence=? AND actor=?').get(tenant,occurrence,actor),o=db.prepare('SELECT active FROM occurrence WHERE tenant=? AND id=?').get(tenant,occurrence);
  if(!row||!o||o.active!==1)hold();
  const context=JSON.parse(row.body);if(context.tenant!==tenant||context.actor!==actor||context.action!=='assign')hold();
  const q=rosterSelector({filters:[],search:'',selected:[],operation:{kind:'select-filtered',ids:[]},page:1,pageSize:1,selectedOnly:false},context);
  if(q.status!=='REVIEW_REQUIRED')hold();
  return {allowed:new Set(q.selected),rosterChallenge:q.challenge};
 }
 return {...savedGroupOperations(db,tx,scopeContext),close:()=>db.close()};
}
export {openSavedGroups,savedGroupOperations};
