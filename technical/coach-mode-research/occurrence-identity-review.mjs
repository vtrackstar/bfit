// Research only: reviewed occurrence identity across revisions of one imported program.
// No source text or real identifiers in tests. No writer, authentication or ID allocation.
function occurrenceReview(input, approval = null) {
 const hold = reason => ({status:"HOLD",reason,authority:"none",bindings:[],missing:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact = (v,ks) => v && typeof v==="object" && !Array.isArray(v) && Object.keys(v).length===ks.length && ks.every(k=>Object.hasOwn(v,k));
 const id = v => typeof v==="string" && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
 const hash = v => typeof v==="string" && /^[a-f0-9]{64}$/.test(v);
 const row = (v,prior) => exact(v,prior?["occurrence","locator","nativeKey","semanticDigest","protected"]:["candidate","locator","nativeKey","semanticDigest"]) && id(prior?v.occurrence:v.candidate) && typeof v.locator==="string" && v.locator.length>0 && v.locator.length<=300 && (v.nativeKey===null||id(v.nativeKey)) && hash(v.semanticDigest) && (!prior||typeof v.protected==="boolean");
 if(!exact(input,["tenant","program","lineage","baseRevision","baseFingerprint","nextFingerprint","prior","next"]) || ![input.tenant,input.program,input.lineage,input.baseRevision].every(id) || !hash(input.baseFingerprint)||!hash(input.nextFingerprint)||!Array.isArray(input.prior)||!Array.isArray(input.next)||input.prior.length>5000||input.next.length>5000||!input.prior.every(v=>row(v,true))||!input.next.every(v=>row(v,false))) return hold("invalid scoped inventory");
 const unique=(rows,field)=>new Set(rows.map(r=>r[field])).size===rows.length;
 if(!unique(input.prior,"occurrence")||!unique(input.next,"candidate")||!unique(input.prior,"locator")||!unique(input.next,"locator"))return hold("duplicate occurrence, candidate or locator");
 // Native keys and digests are only hints, never proof of identity. Ambiguous values are not guessed.
 const index=(rows,field)=>{const m=new Map();for(const r of rows){const k=r[field];if(k===null)continue;if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;};
 const pk=index(input.prior,"nativeKey"),nk=index(input.next,"nativeKey"),pd=index(input.prior,"semanticDigest"),nd=index(input.next,"semanticDigest");
 const byPrior=new Map(input.prior.map(r=>[r.occurrence,r])),byNext=new Map(input.next.map(r=>[r.candidate,r]));
 const suggestions=input.next.map(n=>{
  const k=n.nativeKey===null?[]:pk.get(n.nativeKey)||[];
  const d=pd.get(n.semanticDigest)||[];
  const keyMatch=k.length===1&&nk.get(n.nativeKey).length===1?k[0]:null;
  const digestMatch=d.length===1&&nd.get(n.semanticDigest).length===1?d[0]:null;
  let kind="UNRESOLVED",occurrence=null;
  if(keyMatch&&digestMatch&&keyMatch!==digestMatch)kind="CONFLICTING_HINTS";
  else if((k.length>1)||(n.nativeKey!==null&&nk.get(n.nativeKey).length>1))kind="DUPLICATE_NATIVE_KEY";
  else if(keyMatch){kind="NATIVE_KEY_HINT";occurrence=keyMatch.occurrence;}
  else if(digestMatch&&!(n.nativeKey!==null&&digestMatch.nativeKey!==null&&n.nativeKey!==digestMatch.nativeKey)){kind="UNIQUE_CONTENT_HINT";occurrence=digestMatch.occurrence;}
  else if(d.length>0)kind="AMBIGUOUS_CONTENT";
  return {candidate:n.candidate,kind,occurrence};
 });
 // Snapshot is a private exact review challenge, not a signature or permission token.
 // Explicit field ordering avoids incidental object key order and row order changing review.
 const sorted=(rows,key)=>[...rows].sort((a,b)=>a[key]<b[key]?-1:a[key]>b[key]?1:0);
 const snapshot=JSON.stringify([input.tenant,input.program,input.lineage,input.baseRevision,input.baseFingerprint,input.nextFingerprint,sorted(input.prior,"occurrence").map(r=>[r.occurrence,r.locator,r.nativeKey,r.semanticDigest,r.protected]),sorted(input.next,"candidate").map(r=>[r.candidate,r.locator,r.nativeKey,r.semanticDigest])]);
 const base={status:"REVIEW_REQUIRED",authority:"none",suggestions,snapshot,bindings:[],missing:[],assignmentAuthorized:false,persistenceAuthorized:false};
 if(approval===null)return base;
 if(!exact(approval,["snapshot","choices"])||approval.snapshot!==snapshot||!Array.isArray(approval.choices)||approval.choices.length!==input.next.length)return hold("stale or incomplete review");
 const usedCandidates=new Set(),usedOccurrences=new Set(),bindings=[];
 for(const c of approval.choices){
  if(!exact(c,["candidate","action","occurrence"])||!byNext.has(c.candidate)||usedCandidates.has(c.candidate)||!["link","new","defer"].includes(c.action))return hold("invalid or duplicate review choice");
  usedCandidates.add(c.candidate);
  if(c.action==="link"){
   if(!byPrior.has(c.occurrence)||usedOccurrences.has(c.occurrence))return hold("unknown or multiply linked prior occurrence");
   usedOccurrences.add(c.occurrence);
   const p=byPrior.get(c.occurrence),n=byNext.get(c.candidate);
   bindings.push({...c,disposition:p.protected?"KEEP_PROTECTED":p.semanticDigest===n.semanticDigest?"UNCHANGED_CONTENT":"PROPOSE_REVIEWED_CHANGE"});
  }else{
   if(c.occurrence!==null)return hold("new/deferred choice cannot allocate or reuse identity");
   bindings.push({...c,disposition:c.action==="new"?"NEEDS_NEW_ID":"DEFERRED"});
  }
 }
 const missing=input.prior.filter(p=>!usedOccurrences.has(p.occurrence)).map(p=>({occurrence:p.occurrence,disposition:p.protected?"KEEP_PROTECTED":"REVIEW_MISSING_NO_DELETE"}));
 return {...base,bindings,missing,status:"REVIEWED_DRAFT_ONLY"};
}
function occurrenceTests(){
 const h=x=>x.repeat(64),p=(occurrence,locator,nativeKey,semanticDigest,locked=false)=>({occurrence,locator,nativeKey,semanticDigest,protected:locked}),n=(candidate,locator,nativeKey,semanticDigest)=>({candidate,locator,nativeKey,semanticDigest});
 const fixture=()=>({tenant:"fictional",program:"plan",lineage:"lineage",baseRevision:"r1",baseFingerprint:h("a"),nextFingerprint:h("b"),prior:[p("old1","A2","key1",h("c")),p("old2","A3",null,h("d"),true)],next:[n("new1","A7","key1",h("e")),n("new2","A8",null,h("d"))]});
 const choose=(candidate,action,occurrence=null)=>({candidate,action,occurrence});
 const review=(f,choices)=>occurrenceReview(f,{snapshot:occurrenceReview(f).snapshot,choices});
 const both=[choose("new1","link","old1"),choose("new2","link","old2")];
 const cases=[
 ["moved edited row native key suggestion",()=>occurrenceReview(fixture()).suggestions[0].kind==="NATIVE_KEY_HINT"],
 ["moved unchanged row content suggestion",()=>occurrenceReview(fixture()).suggestions[1].kind==="UNIQUE_CONTENT_HINT"],
 ["no automatic identity",()=>occurrenceReview(fixture()).bindings.length===0],
 ["review links moved rows",()=>review(fixture(),both).bindings[0].disposition==="PROPOSE_REVIEWED_CHANGE"],
 ["protected row preserved",()=>review(fixture(),both).bindings[1].disposition==="KEEP_PROTECTED"],
 ["same row position not identity",()=>{const f=fixture();f.next=[n("x","A2",null,h("f"))];return occurrenceReview(f).suggestions[0].occurrence===null}],
 ["repeated old content not guessed",()=>{const f=fixture();f.prior.push(p("old3","B3",null,h("d")));return occurrenceReview(f).suggestions[1].kind==="AMBIGUOUS_CONTENT"}],
 ["repeated new content not guessed",()=>{const f=fixture();f.next.push(n("new3","B3",null,h("d")));return occurrenceReview(f).suggestions[1].occurrence===null}],
 ["duplicate key held for review",()=>{const f=fixture();f.next.push(n("new3","B3","key1",h("f")));return occurrenceReview(f).suggestions[0].kind==="DUPLICATE_NATIVE_KEY"}],
 ["conflicting hints not guessed",()=>{const f=fixture();f.next[0].semanticDigest=h("d");f.next[1].semanticDigest=h("f");return occurrenceReview(f).suggestions[0].kind==="CONFLICTING_HINTS"}],
 ["explicit different keys suppress digest hint",()=>{const f=fixture();f.next[0].nativeKey="other";f.next[0].semanticDigest=h("c");return occurrenceReview(f).suggestions[0].occurrence===null}],
 ["missing prior is not deletion",()=>{const f=fixture();f.next=[];return review(f,[]).missing.map(x=>x.disposition).join(",")==="REVIEW_MISSING_NO_DELETE,KEEP_PROTECTED"}],
 ["new does not allocate ID",()=>review(fixture(),[choose("new1","new"),choose("new2","defer")]).bindings[0].disposition==="NEEDS_NEW_ID"],
 ["duplicate linkage rejected",()=>review(fixture(),[choose("new1","link","old1"),choose("new2","link","old1")]).status==="HOLD"],
 ["partial review rejected",()=>review(fixture(),[both[0]]).status==="HOLD"],
 ["cross program snapshot rejected",()=>{const f=fixture(),s=occurrenceReview(f).snapshot;f.program="other";return occurrenceReview(f,{snapshot:s,choices:both}).status==="HOLD"}],
 ["cross tenant snapshot rejected",()=>{const f=fixture(),s=occurrenceReview(f).snapshot;f.tenant="other";return occurrenceReview(f,{snapshot:s,choices:both}).status==="HOLD"}],
 ["cross lineage snapshot rejected",()=>{const f=fixture(),s=occurrenceReview(f).snapshot;f.lineage="other";return occurrenceReview(f,{snapshot:s,choices:both}).status==="HOLD"}],
 ["changed source snapshot rejected",()=>{const f=fixture(),s=occurrenceReview(f).snapshot;f.nextFingerprint=h("f");return occurrenceReview(f,{snapshot:s,choices:both}).status==="HOLD"}],
 ["newly protected stale review rejected",()=>{const f=fixture(),s=occurrenceReview(f).snapshot;f.prior[0].protected=true;return occurrenceReview(f,{snapshot:s,choices:both}).status==="HOLD"}],
 ["order-only inventory change stable",()=>{const f=fixture(),s=occurrenceReview(f).snapshot;f.next.reverse();return occurrenceReview(f,{snapshot:s,choices:both}).status==="REVIEWED_DRAFT_ONLY"}],
 ["duplicate locator rejected",()=>{const f=fixture();f.next[1].locator=f.next[0].locator;return occurrenceReview(f).status==="HOLD"}],
 ["client injected authority rejected",()=>occurrenceReview({...fixture(),authority:"write"}).status==="HOLD"],
 ["new cannot reuse old ID",()=>review(fixture(),[choose("new1","new","old1"),both[1]]).status==="HOLD"],
 ["unknown prior rejected",()=>review(fixture(),[choose("new1","link","wrong"),both[1]]).status==="HOLD"],
 ["no writes or assignment after review",()=>{const x=review(fixture(),both);return x.authority==="none"&&!x.persistenceAuthorized&&!x.assignmentAuthorized}],
 ["input unchanged",()=>{const f=fixture(),s=JSON.stringify(f);review(f,both);return JSON.stringify(f)===s}]
 ];return cases.map(([name,fn])=>({name,pass:!!fn()}));
}
export {occurrenceReview,occurrenceTests};
