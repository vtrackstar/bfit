// Fictional-only execution prototype; not a production parser, entitlement or storage authority.
import {makeFixtureLifecycle} from "./plan-reference-lifecycle.fixture.mjs";
import {validRichRow,normalizeRichActual,richCompletion} from "./personalized-multimodal.fixture.mjs";
import {validSessionStructure,nextScheduledRow,validExternalWork,externalProjection} from "./personalized-structure.fixture.mjs";
// The isolated replay caller owns all state; shared branches never escape until replay ends.
// Live operations retain defensive copying and fresh authorization checks.
export function createPersonalizedFixture({immutableReplay=false}={}){
 const refs=makeFixtureLifecycle(),id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x),copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const frozenTree=x=>x===null||typeof x!=="object"||Object.isFrozen(x)&&Object.values(x).every(frozenTree);
 const validatedHistorical=new WeakMap();
 const branch=x=>immutableReplay?x:copy(x);
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const safe=c=>c?.online===true&&c.storage==="verified"&&c.conflict===false&&c.safety?.ok===true&&c.safety.blocked===false;
 const empty=()=>({version:0,owner:null,references:refs.empty(),snapshots:[],active:null,history:[]});
 const ownerMatches=(s,c)=>id(c?.owner)&&(s.owner===null||s.owner===c.owner);
 const deny=(s,reason)=>({ok:false,state:copy(s),reason});
 function resolveSnapshot(raw,c,resolve){
  const ref=refs.parse(raw),r=resolve(ref),p=r?.snapshot;
  const cached=immutableReplay&&r&&typeof r==="object"?validatedHistorical.get(r):null;
  if(cached&&cached.raw===raw&&cached.owner===c.owner)return cached.value;
  if(ref.kind!=="personalized"||!id(c.owner)||r?.owner!==c.owner||r.approvedFixture!==true||r.adapterAdmitted!==true||r.eligibility!=="active"||r.termsMatched!==true||r.paymentVerified!==true||r.privateDeliveryVerified!==true||!same(r.reference,ref)||!(exact(p,["reference","approval","sessions"])||exact(p,["reference","approval","sessions","external"]))||!same(p.reference,ref)||!id(p.approval)||!Array.isArray(p.sessions)||!int(p.sessions.length,1,200))throw Error("unverified delivery");
  const sessions=new Set(),rows=new Set();
  for(const s of p.sessions){
   if(!(exact(s,["id","rows"])||validSessionStructure(s,r))||!id(s.id)||sessions.has(s.id)||!Array.isArray(s.rows)||!int(s.rows.length,1,100))throw Error("invalid session");
   sessions.add(s.id);
   for(const row of s.rows){
    if(rows.has(row.id)||!(validRichRow(row,r)||exact(row,["id","exercise","unit","target"])&&id(row.id)&&id(row.exercise)&&r.exerciseIds?.includes(row.exercise)&&["reps","seconds","meters"].includes(row.unit)&&int(row.target,1,100000)))throw Error("invalid row");
    rows.add(row.id);
   }
  }
  if(Object.hasOwn(p,"external")&&!validExternalWork(p.external,rows))throw Error("invalid external work");
  if(JSON.stringify(p).length>512000)throw Error("size");
  const frozen=immutableReplay&&frozenTree(r);
  const value={broker:r,snapshot:frozen?p:copy(p)};
  if(frozen)validatedHistorical.set(r,{raw,owner:c.owner,value});
  return value;
 }
 function review(s,raw,c,resolve){
  if(!safe(c)||!ownerMatches(s,c)||s.active)return {status:"hold"};
  try{
   const {broker,snapshot}=resolveSnapshot(raw,c,resolve),q=refs.review(s.references,raw,{...c,activeAttempt:false},()=>broker);
   if(q.status==="already-recorded"&&!same(s.snapshots.find(x=>x.reference.revision===snapshot.reference.revision),snapshot))return {status:"hold"};
   return q.status==="preview"?{status:"preview",version:s.version,reference:q,snapshot}:q;
  }catch{return {status:"hold"}}
 }
 function activate(s,raw,p,c,resolve,confirmed){
  const q=review(s,raw,c,resolve);
  if(confirmed!==true||q.status!=="preview"||!same(p,q))return deny(s,"review changed");
  const r=refs.activate(s.references,q.reference,raw,{...c,activeAttempt:false},ref=>({reference:ref,approvedFixture:true,adapterAdmitted:true,eligibility:"active"}),true);
  if(r.status!=="activated-fixture")return deny(s,"reference refused");
  return {ok:true,state:{...branch(s),version:s.version+1,owner:c.owner,references:r.state,snapshots:[...branch(s.snapshots),q.snapshot]}};
 }
 function current(s,c,resolve){
  if(!safe(c)||!ownerMatches(s,c))return null;
  try{const p=s.snapshots.find(x=>x.reference.revision===s.references.active);if(!p)return null;const resolved=resolveSnapshot(refs.encode(p.reference),c,resolve).snapshot;return resolved===p||same(resolved,p)?p:null;}catch{return null;}
 }
 function begin(s,a,c,resolve){
  const p=current(s,c,resolve),session=p?.sessions.find(x=>x.id===a.session);
  if(a.expected!==s.version||a.confirmed!==true||s.active||!id(a.attempt)||!session||s.history.some(x=>x.attempt===a.attempt||(x.revision===p.reference.revision&&x.session===a.session&&x.complete)))return deny(s,"start refused");
  return {ok:true,state:{...branch(s),version:s.version+1,active:{attempt:a.attempt,revision:p.reference.revision,session:a.session,rows:branch(session.rows),...(session.blocks?{blocks:branch(session.blocks)}:{}),actual:[]}}};
 }
 function record(s,a,c,resolve){
  const p=current(s,c,resolve),w=s.active,r=w?.rows.find(x=>x.id===a.row);
  if(a.expected!==s.version||!w||!p||p.reference.revision!==w.revision||!r||w.actual.some(x=>x.row===a.row)||w.blocks&&nextScheduledRow(w)!==a.row)return deny(s,"entry refused");
  const actual=Array.isArray(r.metrics)?normalizeRichActual(r,a):exact(a,["expected","row","unit","actual","skipped"])&&a.unit===r.unit&&typeof a.skipped==="boolean"&&(a.skipped?a.actual===null:int(a.actual,0,100000))?{row:a.row,unit:a.unit,actual:a.actual,skipped:a.skipped}:null;
  if(!actual)return deny(s,"entry refused");
  if(immutableReplay)return {ok:true,state:{...s,version:s.version+1,active:{...w,actual:[...w.actual,actual]}}};
  const n=copy(s);n.version++;n.active.actual.push(actual);return {ok:true,state:n};
 }
 function finish(s,a,c,resolve){
  if(a.expected!==s.version||!s.active||a.confirmed!==true||typeof a.complete!=="boolean"||!ownerMatches(s,c)||c?.storage!=="verified"||c.conflict!==false)return deny(s,"finish refused");
  const w=s.active,p=current(s,c,resolve);
  if(a.complete&&(!p||p.reference.revision!==w.revision||!w.rows.every(r=>w.actual.some(x=>Array.isArray(r.metrics)?richCompletion(r,x):x.row===r.id&&!x.skipped&&x.actual>0))))return deny(s,"incomplete or held");
  if(immutableReplay)return {ok:true,state:{...s,version:s.version+1,history:[...s.history,{...w,complete:a.complete,prescribedRows:w.rows.length,recordedRows:w.actual.length}],active:null}};
  const n=copy(s);n.version++;n.history.push({...copy(w),complete:a.complete,prescribedRows:w.rows.length,recordedRows:w.actual.length});n.active=null;return {ok:true,state:n};
 }
 function viewExternal(s,c,resolve){const p=current(s,c,resolve);return p?{ok:true,rows:externalProjection(p)}:{ok:false,rows:[]};}
 return Object.freeze({empty,review,activate,begin,record,finish,viewExternal});
}
export function testPersonalizedFixture(){
 const m=createPersonalizedFixture(),ref={schema:1,kind:"personalized",planId:"fixture-plan",instanceId:"fixture-instance",revision:"fixture-r1",parentRevision:null,adapter:"fixture-personalized-adapter"},raw=JSON.stringify(ref);
 const row={id:"fixture-row-a",exercise:"fixture-exercise",unit:"reps",target:8},row2={...row,id:"fixture-row-b"},plan={reference:ref,approval:"fixture-approval",sessions:[{id:"fixture-session",rows:[row,row2]}]};
 const ctx={owner:"fixture-client",online:true,storage:"verified",conflict:false,safety:{ok:true,blocked:false}},broker={approvedFixture:true,adapterAdmitted:true,eligibility:"active",owner:ctx.owner,termsMatched:true,paymentVerified:true,privateDeliveryVerified:true,reference:ref,snapshot:plan,exerciseIds:["fixture-exercise"]},resolve=()=>broker;
 const s=m.empty(),p=m.review(s,raw,ctx,resolve),v=m.activate(s,raw,p,ctx,resolve,true).state;
 let checks=0;const t=(n,x)=>{if(!x)throw Error(n);checks++},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 t("preview read only",p.status==="preview"&&s.version===0);t("activation",v.version===1);
 for(const c of [{online:false},{storage:"unknown"},{conflict:true},{owner:"fixture-other"},{safety:{ok:true,blocked:true}}])t("context hold",m.review(s,raw,{...ctx,...c},resolve).status==="hold");
 for(const b of [{termsMatched:false},{paymentVerified:false},{privateDeliveryVerified:false},{eligibility:"ended"},{adapterAdmitted:false}])t("authority hold",m.review(s,raw,ctx,()=>({...broker,...b})).status==="hold");
 for(const r of [{...row,exercise:"fixture-other"},{...row,unit:"kg"},{...row,target:0},{...row,privateNote:"fictional"}])t("invalid row",m.review(s,raw,ctx,()=>({...broker,snapshot:{...plan,sessions:[{id:"fixture-session",rows:[r]}]}})).status==="hold");
 t("duplicate row",m.review(s,raw,ctx,()=>({...broker,snapshot:{...plan,sessions:[{id:"fixture-session",rows:[row,row]}]}})).status==="hold");
 t("explicit activation",!m.activate(s,raw,p,ctx,resolve,false).ok);
 t("stale preview",!m.activate(s,raw,p,ctx,()=>({...broker,snapshot:{...plan,approval:"fixture-other"}}),true).ok);
 t("idempotent",m.review(v,raw,ctx,resolve).status==="already-recorded");
 t("revision conflict",m.review(v,raw,ctx,()=>({...broker,snapshot:{...plan,approval:"fixture-other"}})).status==="hold");
 const start={expected:1,session:"fixture-session",attempt:"fixture-attempt",confirmed:true};
 t("stale start",!m.begin(v,{...start,expected:0},ctx,resolve).ok);
 t("revoked start",!m.begin(v,start,ctx,()=>({...broker,eligibility:"ended"})).ok);
 const a=m.begin(v,start,ctx,resolve).state;
 t("immutable prescription",a.active.rows.length===2&&a.history.length===0);
 t("active blocks activation",m.review(a,raw,ctx,resolve).status==="hold");
 const entry={expected:2,row:row.id,unit:"reps",actual:7,skipped:false};
 t("unit mismatch",!m.record(a,{...entry,unit:"seconds"},ctx,resolve).ok);
 t("invalid actual",!m.record(a,{...entry,actual:-1},ctx,resolve).ok);
 const b=m.record(a,entry,ctx,resolve).state;
 t("actual separate from target",b.active.actual[0].actual===7&&b.active.rows[0].target===8);
 t("duplicate set",!m.record(b,{...entry,expected:3},ctx,resolve).ok);
 t("missing set cannot complete",!m.finish(b,{expected:3,complete:true,confirmed:true},ctx,resolve).ok);
 const held={...ctx,safety:{ok:true,blocked:true}};
 t("held recording",!m.record(b,{...entry,expected:3,row:row2.id},held,resolve).ok);
 const skipped=m.record(b,{...entry,expected:3,row:row2.id,actual:null,skipped:true},ctx,resolve).state;
 t("skip distinct from zero",skipped.active.actual[1].actual===null);
 t("skip not completion",!m.finish(skipped,{expected:4,complete:true,confirmed:true},ctx,resolve).ok);
 const closed=m.finish(skipped,{expected:4,complete:false,confirmed:true},held,resolve).state;
 t("safe incomplete close",!closed.history[0].complete&&same(closed.history[0].actual,skipped.active.actual)&&closed.active===null);
 const full=m.record(b,{...entry,expected:3,row:row2.id,actual:8},ctx,resolve).state;
 t("hold prevents credit",!m.finish(full,{expected:4,complete:true,confirmed:true},held,resolve).ok);
 const done=m.finish(full,{expected:4,complete:true,confirmed:true},ctx,resolve).state;
 t("actual completed",done.history[0].complete&&done.history[0].prescribedRows===2);
 t("no duplicate completion",!m.begin(done,{...start,expected:5,attempt:"fixture-other-attempt"},ctx,resolve).ok);
 const r2={...ref,revision:"fixture-r2",parentRevision:"fixture-r1"},raw2=JSON.stringify(r2),p2={...plan,reference:r2,sessions:[{id:"fixture-session",rows:[{...row,target:10}]}]},resolve2=()=>({...broker,reference:r2,snapshot:p2});
 const next=m.activate(done,raw2,m.review(done,raw2,ctx,resolve2),ctx,resolve2,true).state;
 t("revision preserves history",same(next.history,done.history)&&next.snapshots[0].sessions[0].rows[0].target===8);
 t("old revision not reactivated",m.review(next,raw,ctx,resolve).status==="already-recorded"&&!m.review(next,raw,ctx,resolve).active);
 t("new prescription separate",m.begin(next,{...start,expected:6,attempt:"fixture-new-attempt"},ctx,resolve2).ok);
 return {checks,releaseAdmission:false};
}
console.log(JSON.stringify(testPersonalizedFixture()));