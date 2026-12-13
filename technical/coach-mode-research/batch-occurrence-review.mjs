// Research only: explicit bulk confirmation for unambiguous unchanged matches.
function batchOccurrenceReview(input, approval, occurrenceReview){
 const hold=reason=>({status:"HOLD",reason,authority:"none",eligible:[],exceptions:[],bindings:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
 const preview=occurrenceReview(input);
 if(preview.status!=="REVIEW_REQUIRED"||preview.authority!=="none")return hold("invalid underlying occurrence preview");
 const count=(rows,key)=>{const m=new Map();for(const row of rows){const k=row[key];if(k!==null)m.set(k,(m.get(k)||0)+1);}return m;};
 const targets=count(preview.suggestions,"occurrence"),oldDigests=count(input.prior,"semanticDigest"),newDigests=count(input.next,"semanticDigest");
 const prior=new Map(input.prior.map(p=>[p.occurrence,p])),next=new Map(input.next.map(n=>[n.candidate,n]));
 const eligible=[],exceptions=[];
 for(const s of preview.suggestions){
  const p=prior.get(s.occurrence),n=next.get(s.candidate);
  let reason=null;
  if(!p)reason=s.kind;
  else if(targets.get(p.occurrence)!==1)reason="COMPETING_CANDIDATES";
  else if(p.protected)reason="PROTECTED";
  else if(p.semanticDigest!==n.semanticDigest)reason="CHANGED_CONTENT";
  else if(oldDigests.get(p.semanticDigest)!==1||newDigests.get(n.semanticDigest)!==1)reason="REPEATED_CONTENT";
  if(reason)exceptions.push({candidate:s.candidate,reason,suggestedOccurrence:s.occurrence});
  else eligible.push({candidate:s.candidate,occurrence:s.occurrence,kind:s.kind,moved:p.locator!==n.locator});
 }
 const sort=(a,b)=>a.candidate<b.candidate?-1:a.candidate>b.candidate?1:0;
 eligible.sort(sort);exceptions.sort(sort);
 const challenge=JSON.stringify([preview.snapshot,eligible,exceptions]);
 const base={status:"REVIEW_REQUIRED",authority:"none",eligible,exceptions,challenge,counts:{total:input.next.length,bulkEligible:eligible.length,individual:exceptions.length,priorNotSuggested:input.prior.filter(p=>!targets.has(p.occurrence)).length},bindings:[],assignmentAuthorized:false,persistenceAuthorized:false};
 if(approval===null)return base;
 if(!exact(approval,["challenge","confirm","individual"])||approval.challenge!==challenge||!Array.isArray(approval.confirm)||!Array.isArray(approval.individual)||approval.confirm.length+approval.individual.length!==input.next.length)return hold("stale or incomplete batch review");
 const allowed=new Map(eligible.map(e=>[e.candidate,e])),confirmed=new Set(),choices=[];
 for(const c of approval.confirm){
  if(!allowed.has(c)||confirmed.has(c))return hold("bulk selection contains ineligible or duplicate item");
  confirmed.add(c);choices.push({candidate:c,action:"link",occurrence:allowed.get(c).occurrence});
 }
 choices.push(...approval.individual);
 const result=occurrenceReview(input,{snapshot:preview.snapshot,choices});
 if(result.status!=="REVIEWED_DRAFT_ONLY")return hold(result.reason||"individual review incomplete");
 return {...base,status:"REVIEWED_DRAFT_ONLY",bindings:result.bindings,missing:result.missing,confirmedCount:confirmed.size};
}
function batchTests(occurrenceReview){
 const h=x=>x.repeat(64),p=(occurrence,locator,nativeKey,semanticDigest,locked=false)=>({occurrence,locator,nativeKey,semanticDigest,protected:locked}),n=(candidate,locator,nativeKey,semanticDigest)=>({candidate,locator,nativeKey,semanticDigest});
 const f=()=>({tenant:"fictional",program:"plan",lineage:"lineage",baseRevision:"r1",baseFingerprint:h("a"),nextFingerprint:h("b"),prior:[p("old1","A2","k1",h("c")),p("old2","A3","k2",h("d")),p("old3","A4",null,h("e"),true),p("old4","A5","k4",h("f"))],next:[n("new1","A8","k1",h("c")),n("new2","A9","k2",h("d")),n("new3","A10",null,h("e")),n("new4","A11","k4",h("a")),n("new5","A12",null,h("b"))]});
 const run=(x,a=null)=>batchOccurrenceReview(x,a,occurrenceReview);
 const individual=[{candidate:"new3",action:"link",occurrence:"old3"},{candidate:"new4",action:"link",occurrence:"old4"},{candidate:"new5",action:"new",occurrence:null}];
 const confirm=(x,ids=["new1","new2"],choices=individual)=>run(x,{challenge:run(x).challenge,confirm:ids,individual:choices});
 const cases=[
 ["two unchanged matches eligible",()=>run(f()).counts.bulkEligible===2],
 ["moved row eligible",()=>run(f()).eligible.every(x=>x.moved)],
 ["locked individual",()=>run(f()).exceptions.some(x=>x.reason==="PROTECTED")],
 ["edited individual",()=>run(f()).exceptions.some(x=>x.reason==="CHANGED_CONTENT")],
 ["unknown individual",()=>run(f()).exceptions.some(x=>x.reason==="UNRESOLVED")],
 ["complete review draft",()=>confirm(f()).bindings.length===5],
 ["new not assigned",()=>confirm(f()).bindings.find(x=>x.candidate==="new5").disposition==="NEEDS_NEW_ID"],
 ["locked preserved",()=>confirm(f()).bindings.find(x=>x.candidate==="new3").disposition==="KEEP_PROTECTED"],
 ["bulk edited rejected",()=>confirm(f(),["new1","new2","new4"],individual.filter(x=>x.candidate!=="new4")).status==="HOLD"],
 ["bulk locked rejected",()=>confirm(f(),["new1","new2","new3"],individual.filter(x=>x.candidate!=="new3")).status==="HOLD"],
 ["unchecked needs review",()=>confirm(f(),["new1"]).status==="HOLD"],
 ["unchecked can defer",()=>confirm(f(),["new1"],[...individual,{candidate:"new2",action:"defer",occurrence:null}]).status==="REVIEWED_DRAFT_ONLY"],
 ["duplicate bulk rejected",()=>confirm(f(),["new1","new1"]).status==="HOLD"],
 ["stale rejected",()=>{const x=f(),s=run(x).challenge;x.nextFingerprint=h("c");return run(x,{challenge:s,confirm:["new1","new2"],individual}).status==="HOLD"}],
 ["repeated next content excludes key hint",()=>{const x=f();x.next.push(n("new6","A13",null,h("c")));return !run(x).eligible.some(e=>e.candidate==="new1"||e.candidate==="new6")}],
 ["repeated prior content excludes key hint",()=>{const x=f();x.prior.push(p("old5","B13",null,h("c")));return run(x).exceptions.some(e=>e.candidate==="new1"&&e.reason==="REPEATED_CONTENT")}],
 ["competing hints held",()=>{const x=f();x.next[0].semanticDigest=h("a");x.next.push(n("new6","A13",null,h("c")));return run(x).exceptions.filter(e=>e.reason==="COMPETING_CANDIDATES").length===2}],
 ["no authorization",()=>{const x=confirm(f());return x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized}],
 ["cross scope rejected",()=>{const x=f(),s=run(x).challenge;x.lineage="other";return run(x,{challenge:s,confirm:["new1","new2"],individual}).status==="HOLD"}],
 ["double link blocked",()=>confirm(f(),["new1","new2"],individual.map(x=>x.candidate==="new5"?{candidate:"new5",action:"link",occurrence:"old1"}:x)).status==="HOLD"],
 ["invalid input held",()=>run({}).status==="HOLD"]
 ];return cases.map(([name,test])=>({name,pass:!!test()}));
}
export {batchOccurrenceReview,batchTests};
