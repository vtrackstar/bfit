// Research-only append-only corrections. Never mutate or replace the original event.
// Accepted manifest, execution log, correction log and actor authority must be independently
// retrieved by the eventual service; neither a count nor this challenge is a server CAS.
function actualCorrectionPreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 try{
 if(!exact(input,["ledger","accepted","incoming","baseCorrectionCount","baseWorkoutCount"])||!Array.isArray(input.accepted)||!Array.isArray(input.incoming)||input.accepted.length+input.incoming.length>100||!int(input.baseCorrectionCount,0,input.accepted.length))return hold("bounded correction batch required");
 const l=input.ledger;
 if(!l||!Array.isArray(l.accepted)||!Array.isArray(l.incoming)||l.incoming.length||l.baseCount!==l.accepted.length||!int(input.baseWorkoutCount,0,l.accepted.length)||(input.accepted.length+input.incoming.length)*Math.max(1,l.accepted.length)>20000)return hold("accepted workout log required or validation budget exceeded");
 const replay=ledger=>{
  const a=deps.sidedLedgerPreview(ledger,null,deps);
  if(a.status!=="REVIEW_REQUIRED")throw Error("workout ledger held");
  const b=deps.sidedLedgerPreview(ledger,{challenge:a.challenge,confirm:true},deps);
  if(b.status!=="REVIEWED_DRAFT_ONLY"||!b.draft)throw Error("workout draft held");
  return b.draft;
 };
 const original=replay(l),heads=new Map(),events=new Map(),corrections=[],executionIds=new Set(original.events.map(e=>e.id));
 const indexByEvent=new Map(l.accepted.map((e,i)=>[e.id,i]));
 for(const a of original.actuals)heads.set(a.step,{step:a.step,status:a.status,originalEvent:a.event,head:a.event,originalResult:a.result,effectiveResult:a.result,correctionCount:0});
 function shape(e){
  if(!exact(e,["id","step","previous","actor","reason","result"])||![e.id,e.previous,e.actor].every(id)||typeof e.step!=="string"||e.step.length>1200||!["entry-error","measurement-review","unit-label-error","other-reviewed"].includes(e.reason)||executionIds.has(e.id))throw Error("invalid correction identity");
  return e;
 }
 function append(raw){
  const e=shape(raw),h=heads.get(e.step);
  if(events.has(e.id)||!h||h.status!=="recorded"||h.head!==e.previous)throw Error("stale result head or non-recorded step");
  // Validate with the very same measured-result rules as the normal ledger. This
  // temporary replay is validation only; the accepted original log is never replaced.
  const i=indexByEvent.get(h.originalEvent);
  if(i===undefined||l.accepted[i].action!=="complete")throw Error("missing original completion");
  const changed=l.accepted.map((v,j)=>j===i?{...v,result:e.result}:v);
  const validated=replay({...l,accepted:changed});
  const r=validated.actuals.find(a=>a.step===e.step)?.result;
  if(!r||eq(r,h.effectiveResult))throw Error("invalid or unchanged result");
  const normalized={id:e.id,step:e.step,previous:e.previous,actor:e.actor,reason:e.reason,result:r};
  // Require canonical form so exact duplicate retries have one unambiguous representation.
  if(!eq(e,normalized))throw Error("noncanonical correction");
  events.set(e.id,{event:normalized,index:corrections.length});corrections.push(normalized);
  heads.set(e.step,{...h,head:e.id,effectiveResult:r,correctionCount:h.correctionCount+1});
 }
 for(const e of input.accepted)append(e);
 const batch=new Set();let fresh=0,retries=0,last=-1;
 for(const raw of input.incoming){
  const e=shape(raw);if(batch.has(e.id))return hold("duplicate incoming correction");batch.add(e.id);
  const old=events.get(e.id);
  if(old){
   if(fresh||old.index>=input.accepted.length||old.index<=last||!eq(old.event,e))return hold("correction identity collision");
   retries++;last=old.index;
  }else{
   if(input.baseCorrectionCount!==input.accepted.length||input.baseWorkoutCount!==l.accepted.length)return hold("stale correction writer");
   append(e);fresh++;
  }
 }
 const effective=[...heads.values()],challenge=JSON.stringify(["bfit-actual-correction-v1",l.acceptedManifest,l.accepted,input.accepted,input.baseCorrectionCount,input.baseWorkoutCount,input.incoming]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,cursor:original.cursor,counts:{retries,proposed:fresh,correctedSteps:effective.filter(a=>a.correctionCount>0).length},draft:null,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true)return hold("stale correction review");
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{scope:original.scope,originalEvents:original.events,corrections,effective,cursor:original.cursor},idempotent:fresh===0};
 }catch{return hold("invalid correction replay");}
}
function actualCorrectionTests(deps){
 const scope={tenant:"fixture-org",subject:"fixture-athlete",program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-block",revision:1,attempt:"fixture-attempt"};
 const result=n=>({kind:"reps",amount:n,sideBasis:"per-leg",load:{value:20,unit:"kg",basis:"combined"}});
 const f=()=>{
  const manifestInput={mode:"typed-or-sprint",input:{scope:{...scope},prescription:{date:"2027-01-04",session:"fixture-am",order:1,role:"main",exercise:"Split squat",kind:"sets-reps",sets:[1,1],dose:[6,8],sideBasis:"per-leg",load:null,notes:""},setCount:1,betweenSetsSeconds:null}};
  const b=deps.multimodalManifest(manifestInput,deps),m={manifestInput,policies:[{step:b.steps[0].key,order:["left","right"],betweenSidesSeconds:15}]},acceptedManifest=deps.sidedManifest(m,deps),steps=acceptedManifest.steps;
  const accepted=[{id:"fixture-start",step:steps[0].key,action:"start",result:null},{id:"fixture-result",step:steps[0].key,action:"complete",result:result(6)},{id:"fixture-rest-skip",step:steps[1].key,action:"skip",result:null}];
  return {ledger:{manifestInput:m,acceptedManifest,accepted,baseCount:accepted.length,incoming:[]},accepted:[],incoming:[],baseCorrectionCount:0,baseWorkoutCount:accepted.length};
 };
 const c=(x,n=1,previous="fixture-result",amount=8)=>({id:"fixture-correction-"+n,step:x.ledger.acceptedManifest.steps[0].key,previous,actor:"fixture-athlete",reason:"entry-error",result:result(amount)});
 const run=(x,a=null)=>actualCorrectionPreview(x,a,deps);
 const confirm=x=>run(x,{challenge:run(x).challenge,confirm:true});
 const tests=[
 ["original result preserved alongside correction",()=>{const x=f();x.incoming=[c(x)];const r=confirm(x);return r.draft.originalEvents[1].result.amount===6&&r.draft.effective[0].effectiveResult.amount===8&&r.draft.effective[0].originalResult.amount===6}],
 ["correction chain advances exact head",()=>{const x=f();x.incoming=[c(x),c(x,2,"fixture-correction-1",7)];const r=confirm(x);return r.draft.effective[0].correctionCount===2&&r.draft.effective[0].effectiveResult.amount===7}],
 ["stale competing same-step correction held",()=>{const x=f();x.incoming=[c(x),c(x,2,"fixture-result",7)];return run(x).status==="HOLD"}],
 ["accepted retry no duplicate",()=>{const x=f();x.accepted=[c(x)];x.incoming=x.accepted;const r=confirm(x);return r.idempotent&&r.draft.corrections.length===1}],
 ["same event ID changed payload held",()=>{const x=f();x.accepted=[c(x)];x.incoming=[c(x,1,"fixture-result",9)];return run(x).status==="HOLD"}],
 ["stale correction writer held",()=>{const x=f();x.accepted=[c(x)];x.incoming=[c(x,2,"fixture-correction-1",7)];return run(x).status==="HOLD"}],
 ["stale workout writer held",()=>{const x=f();x.baseWorkoutCount--;x.incoming=[c(x)];return run(x).status==="HOLD"}],
 ["cannot correct skipped step",()=>{const x=f(),e=c(x);e.step=x.ledger.acceptedManifest.steps[1].key;e.previous="fixture-rest-skip";x.incoming=[e];return run(x).status==="HOLD"}],
 ["cannot correct unrecorded opposite side",()=>{const x=f(),e=c(x);e.step=x.ledger.acceptedManifest.steps[2].key;x.incoming=[e];return run(x).status==="HOLD"}],
 ["original workout event ID cannot be reused",()=>{const x=f();x.incoming=[{...c(x),id:"fixture-start"}];return run(x).status==="HOLD"}],
 ["wrong counting basis rejected",()=>{const x=f(),e=c(x);e.result.sideBasis="total";x.incoming=[e];return run(x).status==="HOLD"}],
 ["wrong result modality rejected",()=>{const x=f(),e=c(x);e.result.kind="hold";x.incoming=[e];return run(x).status==="HOLD"}],
 ["unchanged result not a correction",()=>{const x=f();x.incoming=[c(x,1,"fixture-result",6)];return run(x).status==="HOLD"}],
 ["measured zero remains recorded not skipped",()=>{const x=f();x.incoming=[c(x,1,"fixture-result",0)];return confirm(x).draft.effective[0].status==="recorded"&&confirm(x).draft.effective[0].effectiveResult.amount===0}],
 ["future cursor unchanged",()=>{const x=f();x.incoming=[c(x)];return confirm(x).draft.cursor.step===x.ledger.acceptedManifest.steps[2].key}],
 ["foreign attempt held",()=>{const x=f();x.ledger.manifestInput.manifestInput.input.scope.attempt="fixture-other";x.incoming=[c(x)];return run(x).status==="HOLD"}],
 ["stale review rejected",()=>{const x=f(),p=run(x);x.incoming=[c(x)];return run(x,{challenge:p.challenge,confirm:true}).status==="HOLD"}],
 ["no actual or assignment writes",()=>{const x=f();x.incoming=[c(x)];const r=confirm(x);return !r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}],
 ["immutable input",()=>{const x=f();x.incoming=[c(x)];const s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {actualCorrectionPreview,actualCorrectionTests};
