/* BFit browser-local safety event ledger, draft implementation.
 * Separate immutable event keys prevent unrelated workout snapshots from erasing a hold.
 * No diagnosis, symptom narrative, medical record, identity or network sync.
 * A check is not an atomic lock on all subsequent workout mutations. Integrators must
 * recheck on start, save, restore, progression, award, timer and storage events.
 */
(function(root){
'use strict';
const PREFIX='bfit-safety-v1:';
const SOURCES=Object.freeze(['first-push-up','first-pull-up','first-5k','first-pistol-squat','build-mobility','build-conditioning','build-glutes','keep-moving','foundation','athleticism','weekend-warrior','gamer-fit','run-strong','conditioning-education','mobility-education','paid-hypertrophy','paid-body-recomposition']);
// Related surfaces share affected local concerns without changing the origin or return authorization.
// Both paid resistance programs overlap substantially; conservatively share local holds across them and all splits. Review before release.
const RELATED=Object.freeze([Object.freeze(['mobility-education','build-mobility']),Object.freeze(['conditioning-education','build-conditioning']),Object.freeze(['paid-hypertrophy','paid-body-recomposition'])]);
const related=(a,b)=>a===b||RELATED.some(group=>group.includes(a)&&group.includes(b));
const sourceOK=s=>SOURCES.includes(s);
const idOK=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{16,100}$/.test(s);
const dayOK=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s;};
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const err=reason=>({ok:false,blocked:true,reason});
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
function validHold(v,id){return exact(v,['version','id','source','scope','day'])&&v.version===1&&v.id===id&&idOK(v.id)&&sourceOK(v.source)&&['local','broad'].includes(v.scope)&&dayOK(v.day);}
function validReturn(v,hold){return exact(v,['version','id','day','advice','safeNow'])&&v.version===1&&v.id===hold.id&&dayOK(v.day)&&v.day>hold.day&&v.advice===true&&v.safeNow===true;}
function createStore(storage,{makeId=()=>root.crypto.randomUUID(),today=localDay}={}){
 function read(){
  try{
   const holds=new Map(),returns=new Map(),observed=new Map();
   const size=storage.length;if(!Number.isSafeInteger(size)||size<0||size>100000)return err('storage-unavailable');
   for(let i=0;i<size;i++){
    const key=storage.key(i);if(typeof key!=='string'||!key.startsWith(PREFIX))continue;
    const m=/^bfit-safety-v1:(hold|return):([A-Za-z0-9_-]{16,100})$/.exec(key);if(!m)return err('safety-record-invalid');
    const raw=storage.getItem(key);if(observed.has(key))return err('safety-record-changed');observed.set(key,raw);if(typeof raw!=='string'||raw.length>2000)return err('safety-record-invalid');
    const v=JSON.parse(raw);if(m[1]==='hold'){if(!validHold(v,m[2]))return err('safety-record-invalid');holds.set(m[2],v);}
    else returns.set(m[2],v);
   }
   // Check for concurrent insertions, removals or changes while scanning. This is
   // a conservative consistency check, not a cross-guide transaction lock.
   if(storage.length!==size)return err('safety-record-changed');
   const verified=new Set();for(let i=0;i<size;i++){const key=storage.key(i);if(typeof key==='string'&&key.startsWith(PREFIX)){if(verified.has(key)||!observed.has(key)||storage.getItem(key)!==observed.get(key))return err('safety-record-changed');verified.add(key);}}
   if(storage.length!==size||verified.size!==observed.size)return err('safety-record-changed');
   for(const [id,v] of returns){const h=holds.get(id);if(!h||!validReturn(v,h))return err('safety-record-invalid');}
   return {ok:true,holds,returns};
  }catch{return err('storage-unavailable-or-invalid');}
 }
 function inspect(source){
  if(!sourceOK(source))return err('unknown-guide');
  const r=read();if(!r.ok)return r;
  const active=[...r.holds.values()].filter(h=>!r.returns.has(h.id)&&(h.scope==='broad'||related(h.source,source)));
  return {ok:true,blocked:active.length>0,active};
 }
 function report(source,scope){
  if(!sourceOK(source)||!['local','broad'].includes(scope))return err('invalid-report');
  try{
   const id=makeId(),day=today();if(!idOK(id)||!dayOK(day))return err('invalid-report');
   const key=PREFIX+'hold:'+id,h={version:1,id,source,scope,day};
   if(storage.getItem(key)!==null)return err('event-id-conflict');
   const raw=JSON.stringify(h);storage.setItem(key,raw);if(storage.getItem(key)!==raw)return err('report-not-saved');
   const q=inspect(source);if(!q.ok||!q.active.some(v=>v.id===id))return err('report-not-confirmed');
   return {ok:true,blocked:true,hold:h};
  }catch{return err('report-not-saved');}
 }
 function resolve(source,id,confirmation){
  if(!sourceOK(source)||!idOK(id)||confirmation?.advice!==true||confirmation?.safeNow!==true)return err('explicit-return-required');
  const r=read();if(!r.ok)return r;const h=r.holds.get(id);
  if(!h||h.source!==source||r.returns.has(id))return err('return-in-originating-guide');
  const day=today();if(!dayOK(day)||day<=h.day)return err('same-day-stop');
  try{
   const key=PREFIX+'return:'+id,v={version:1,id,day,advice:true,safeNow:true};
   if(storage.getItem(key)!==null)return err('return-conflict');
   const raw=JSON.stringify(v);storage.setItem(key,raw);if(storage.getItem(key)!==raw)return err('return-not-saved');
   return inspect(source);
  }catch{return err('return-not-saved');}
 }
 function resolveOwn(source,confirmation){
  const q=inspect(source);if(!q.ok)return q;
  if(confirmation?.advice!==true||confirmation?.safeNow!==true)return err('explicit-return-required');
  const own=q.active.filter(h=>h.source===source);
  if(!own.length)return err('no-originating-concern');
  const day=today();if(!dayOK(day)||own.some(h=>day<=h.day))return err('same-day-stop');
  for(const h of own){const r=resolve(source,h.id,confirmation);if(!r.ok)return r;}
  return inspect(source);
 }
 return Object.freeze({inspect,report,resolve,resolveOwn});
}
// This panel records only an originating concern's return, never clears a guide's
// local interruption or grants permission to train.
function mountOriginReturn(host,store,source,onChange=()=>{}){
 if(!host||!store)return false;
 const q=store.inspect(source);
 if(!q.ok||!q.active.some(h=>h.source===source)||!q.active.some(h=>h.source!==source))return false;
 const doc=host.ownerDocument;if(!doc?.createElement)return false;
 const make=(tag,copy)=>{const n=doc.createElement(tag);if(copy)n.textContent=copy;return n;};
 const panel=make('fieldset'),heading=make('legend','Review the concern reported in this guide');
 const advice=make('input'),safe=make('input');advice.type=safe.type='checkbox';
 const a=make('label',' I consulted a qualified healthcare professional and returning is consistent with their advice.');
 const b=make('label',' I have no concerning symptoms now.');a.prepend(advice);b.prepend(safe);a.style.display=b.style.display='block';
 const button=make('button','Record my return after getting advice'),status=make('p');button.type='button';status.setAttribute('role','status');
 button.onclick=()=>{const r=store.resolveOwn(source,{advice:advice.checked,safeNow:safe.checked});if(!r.ok){status.textContent='Keep training paused. Confirm both statements and return on a later day consistent with professional advice. If records cannot be saved, reload before proceeding.';return;}onChange(r);};
 panel.append(heading,make('p','This records a return for this guide only. Other active concerns and this guide’s own return checks still apply.'),a,b,button,status);host.append(panel);return true;
}
const api=Object.freeze({PREFIX,SOURCES,createStore,mountOriginReturn});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.BFitSafetyLedger=api;
})(typeof globalThis!=='undefined'?globalThis:this);
