// Loopback-only bounded persistence experiment. Uses the EXISTING strict
// shared snapshot transaction, not a new DB. Full snapshot rewrite remains.
// No production migration, training authorization or new capacity admission.
import {ROW,validatePersonalFixtureRow,createPersonalTransaction} from "./personal-shared-transaction.fixture.mjs";
import {emptyPages,appendPages,readPages,createPageReader} from "./personal-page-format.fixture.mjs";
export const PREFIX="bfit-personal-pages-fixture-v1:";
const MANIFEST=PREFIX+"manifest",META=PREFIX+"meta";
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const held=reason=>({status:"held",reason,trainingAuthorized:false});
const fail=()=>{throw Error("Paged fixture requires review");};
const relevant=k=>k.startsWith(PREFIX);
const pageRows=rows=>rows.filter(([k])=>relevant(k));
const foreign=rows=>rows.filter(([k])=>k!==ROW&&!relevant(k));
const rawRows=storage=>Array.from({length:storage.length},(_,i)=>{const k=storage.key(i);return [k,storage.getItem(k)];});
const keyOK=k=>/^page-[0-9]{6}$/.test(k);
export function validatePagedRows(rows){
 const pages=pageRows(rows);
 if(!pages.length)return true;
 if(rows.some(([k])=>k===ROW))fail();
 const m=new Map(pages),raw=m.get(MANIFEST),meta=m.get(META);
 if(typeof raw!=="string"||raw.length>1000000||typeof meta!=="string"||meta.length>30000)fail();
 const manifest=JSON.parse(raw),metadata=JSON.parse(meta);
 if(!exact(manifest,["schema","kind","count","pages"])||manifest.schema!==1||manifest.kind!=="fixture-personal-pages"||!Number.isSafeInteger(manifest.count)||manifest.count<1||manifest.count>120||!Array.isArray(manifest.pages)||manifest.pages.length>120||pages.length!==manifest.pages.length+2||!(exact(metadata,["schema"])||exact(metadata,["schema","sleep"])&&Array.isArray(metadata.sleep))||metadata.schema!==1)fail();
 let count=0;
 for(const [i,p] of manifest.pages.entries()){
  if(!exact(p,["key","first","count","bytes","sha256"])||!keyOK(p.key)||p.key!=="page-"+String(i).padStart(6,"0")||p.first!==count||!Number.isInteger(p.count)||p.count<1||p.count>128||!Number.isInteger(p.bytes)||p.bytes<1||p.bytes>131072||!/^[a-f0-9]{64}$/.test(p.sha256))fail();
  const body=m.get(PREFIX+p.key);
  if(typeof body!=="string"||new TextEncoder().encode(body).length!==p.bytes)fail();
  const page=JSON.parse(body);
  if(!exact(page,["schema","first","commands"])||page.schema!==1||page.first!==p.first||!Array.isArray(page.commands)||page.commands.length!==p.count)fail();
  count+=p.count;
 }
 if(count!==manifest.count)fail();
 return true;
}
async function decodeRows(rows,read=readPages){
 validatePagedRows(rows);
 const m=new Map(pageRows(rows)),manifest=m.get(MANIFEST),meta=JSON.parse(m.get(META));
 const pages=JSON.parse(manifest).pages.map(p=>[p.key,m.get(PREFIX+p.key)]);
 const commands=await read({manifest,pages});
 const raw=JSON.stringify({schema:1,commands,...(meta.sleep?{sleep:meta.sleep}:{})});
 validatePersonalFixtureRow(ROW,raw);
 return {raw,bundle:{manifest,pages},meta};
}
// Export must not rely on the synchronous structural snapshot validator
// alone. Validate hashes and full workout semantics for the exact snapshot
// being reviewed and again for the snapshot being downloaded.
export async function validatePageArchiveSnapshot(snapshot){
 if(!snapshot||!Array.isArray(snapshot.rows)||snapshot.quarantined!==false)fail();
 if(pageRows(snapshot.rows).length)await decodeRows(snapshot.rows);
 return true;
}
function encodeRows(bundle,meta){return [[MANIFEST,bundle.manifest],[META,JSON.stringify(meta)],...bundle.pages.map(([k,v])=>[PREFIX+k,v])];}
// Virtual legacy view only, never stored alongside the actual page rows.
// Reuse the existing validated Personal policy and projectors.
function logical(s,decoded){return {...s,rows:[...foreign(s.rows),[ROW,decoded.raw]]};}
function detachedPersonal(s,decoded){
 let view=logical(s,decoded);
 const policy=createPersonalTransaction({
  inspect:async()=>({status:"ready",snapshot:structuredClone(view)}),
  mutate:async({expectedRevision,decide})=>{
   if(expectedRevision!==view.revision)return {ok:false,error:"stale"};
   const m=new Map(view.rows),storage={get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
   const result=decide(storage);if(!result.ok)return result;
   view={...view,revision:view.revision+1,rows:[...m]};
   return {...result,revision:view.revision,quarantined:false};
  }
 });
 return {policy,candidate:()=>JSON.parse(new Map(view.rows).get(ROW))};
}
export function createLayoutAwarePersonalTransaction({inspect,mutate}){
 const reader=createPageReader();
 const legacy=createPersonalTransaction({inspect,mutate}),pages=createPageAuthority({inspect,mutate});
 async function projected(){
  const q=await inspect();
  if(q.status!=="ready"||!pageRows(q.snapshot.rows).length)return q;
  return {status:"ready",snapshot:logical(q.snapshot,await decodeRows(q.snapshot.rows,reader.read))};
 }
 // Safety records use the actual shared safety transaction, not a detached
 // writer. If page corruption prevents readback, the stop remains recorded
 // and the UI stays held. Return review requires a valid current projection.
 const projectedPolicy=createPersonalTransaction({inspect:projected,mutate});
 async function choose(name,args){
  try{
   const q=await inspect();
   if(q.status!=="ready")return held("authority unavailable");
   return pageRows(q.snapshot.rows).length?await pages[name](args):await legacy[name==="append"?"submit":name](args);
  }catch{return held("authority unavailable");}
 }
 return Object.freeze({
  read:()=>projectedPolicy.read(),
  submit:args=>choose("append",args),
  saveSleep:args=>choose("saveSleep",args),
  reportConcern:args=>projectedPolicy.reportConcern(args),
  async reviewReturn(args){
   const q=await projectedPolicy.read();
   if(q.status!=="ready"||q.revision!==args?.expectedRevision)return held("return review needs current records");
   return projectedPolicy.reviewReturn(args);
  }
 });
}
export function createPageAuthority({inspect,mutate}){
 if(location.hostname!=="127.0.0.1"||location.protocol!=="http:"||!location.pathname.startsWith("/bfit/app/"))fail();
 const reader=createPageReader();
 async function observed(){
  const q=await inspect();
  if(q?.status!=="ready"||q.snapshot?.quarantined!==false)fail();
  return q.snapshot;
 }
 async function commit(before,after){
  // Async hash/semantic checks are completed before the synchronous decision.
  // Compare the exact observed row values and revision inside the real CAS.
  const result=await mutate({expectedRevision:before.revision,decide:storage=>{
   if(!same(rawRows(storage),before.rows))return {ok:false,error:"Shared records changed"};
   for(const [k] of before.rows)if(k===ROW||relevant(k))storage.removeItem(k);
   for(const [k,v] of after)storage.setItem(k,v);
   return {ok:true};
  }});
  if(!result.ok||result.quarantined)return held("shared commit held");
  const confirmed=await observed();
  if(confirmed.revision!==result.revision||!same(foreign(confirmed.rows),foreign(before.rows))||!same(confirmed.rows.filter(([k])=>k===ROW||relevant(k)),after))return held("readback needs review");
  return {status:"saved",revision:confirmed.revision,trainingAuthorized:false};
 }
 return Object.freeze({
  async read(){
   try{const s=await observed(),decoded=await decodeRows(s.rows,reader.read);return {status:"ready",revision:s.revision,raw:decoded.raw,trainingAuthorized:false};}catch{return held("paged records need review");}
  },
  async migrate({expectedRevision,confirmed}={}){
   try{
    if(confirmed!==true)return held("explicit fixture conversion required");
    const s=await observed(),raw=new Map(s.rows).get(ROW);
    if(s.revision!==expectedRevision||typeof raw!=="string"||pageRows(s.rows).length)return held("source changed");
    validatePersonalFixtureRow(ROW,raw);
    const legacy=JSON.parse(raw),meta={schema:1,...(legacy.sleep?{sleep:legacy.sleep}:{})};
    if(!legacy.commands.length)return held("empty history");
    const bundle=await appendPages(emptyPages(),legacy.commands),rows=encodeRows(bundle,meta);
    const check=await decodeRows(rows,reader.read);
    if(!same(JSON.parse(check.raw),legacy))return held("conversion mismatch");
    return await commit(s,rows);
   }catch{return held("conversion needs review");}
  },
  async append({command,commands,expectedRevision}={}){
   try{
    const s=await observed();
    const decoded=await decodeRows(s.rows,reader.read),prior=JSON.parse(decoded.raw);
    const detached=detachedPersonal(s,decoded);
    const outcome=await detached.policy.submit({command,commands,expectedRevision});
    if(outcome.status!=="saved")return outcome;
    const candidate=detached.candidate();
    const added=candidate.commands.slice(prior.commands.length);
    if(!added.length||!same(candidate.commands.slice(0,prior.commands.length),prior.commands))fail();
    const bundle=await appendPages(decoded.bundle,added,{packTail:true}),rows=encodeRows(bundle,decoded.meta);
    const check=await decodeRows(rows,reader.read);
    if(!same(JSON.parse(check.raw),candidate))fail();
    // The CAS protects the safety/other records observed during policy
    // evaluation, including a safety stop committed after preparation.
    return await commit(s,rows);
   }catch{return held("paged append needs review");}
  },
  async saveSleep(args={}){
   try{
    const s=await observed(),decoded=await decodeRows(s.rows,reader.read),prior=JSON.parse(decoded.raw);
    const detached=detachedPersonal(s,decoded),outcome=await detached.policy.saveSleep(args);
    if(outcome.status!=="saved")return outcome;
    const candidate=detached.candidate();
    if(!same(candidate.commands,prior.commands))fail();
    if(same(candidate,prior))return outcome;
    const meta={schema:1,...(candidate.sleep?{sleep:candidate.sleep}:{})},rows=encodeRows(decoded.bundle,meta);
    const check=await decodeRows(rows,reader.read);
    if(!same(JSON.parse(check.raw),candidate))fail();
    return await commit(s,rows);
   }catch{return held("sleep save needs review");}
  },
  async convertBack({expectedRevision,confirmed}={}){
   try{
    if(confirmed!==true)return held("explicit fixture conversion required");
    const s=await observed();if(s.revision!==expectedRevision)return held("source changed");
    const decoded=await decodeRows(s.rows,reader.read);
    return await commit(s,[[ROW,decoded.raw]]);
   }catch{return held("conversion back needs review");}
  }
 });
}
