// Candidate acceptance logic: fictional offline evaluation only. No provider, Forms, mail,
// PropertiesService, public endpoint, or automatic acceptance of actual customers.
// Use the existing ledger/lock and BFIT canonical catalog in a future reviewed adapter.
// All facts below must come from a trusted adapter, not a browser request or raw form answer.
function bfitAcceptCandidate_(catalog,policy,request,snapshot,now){
 const hold=reason=>({state:'HOLD',reason,checkoutAllowed:false});
 const text=v=>typeof v==='string'&&v.length>0&&v.length<=160;
 const positive=v=>Number.isSafeInteger(v)&&v>0;
 const fresh=(at,max)=>Number.isSafeInteger(at)&&at<=now&&now-at<=max;
 if(!Number.isSafeInteger(now)||!policy||policy.environment!=='sandbox_fixture'||policy.productionEnabled!==false||policy.fixtureEnabled!==true||policy.killSwitch!==false)return hold('DISABLED');
 if(!Array.isArray(catalog)||catalog.length!==36||new Set(catalog.map(e=>e.key)).size!==36)return hold('CATALOG_INVALID');
 const e=catalog.find(x=>x.key===request?.key);
 if(!e||!['program','video','coaching'].includes(e.kind))return hold('UNKNOWN_OFFERING');
 if(e.kind==='coaching'||e.billing!=='one_time')return hold('MANUAL_COACHING_REVIEW');
 if(!request||!text(request.orderRef)||!text(request.screenRef)||!text(request.contactRef)||request.fictional!==true)return hold('REQUEST_IDENTITY');
 const svc=policy.services?.[e.key];
 if(!svc||svc.fixtureServiceReviewed!==true||!text(svc.scopeVersion)||!text(svc.termsVersion)||!text(svc.privacyVersion)||!text(svc.mappingRef)||!positive(svc.workMinutes)||!positive(svc.maxOpenOrders)||!positive(policy.maxOpenOrders)||!positive(policy.maxEvidenceAgeMs)||policy.maxEvidenceAgeMs>3600000)return hold('SERVICE_OR_CAPACITY_NOT_CONFIGURED');
 if(!fresh(request.checkedAt,policy.maxEvidenceAgeMs)||request.contactVerified!==true||request.ageEligible!==true||request.usEligible!==true)return hold('ELIGIBILITY_OR_CONTACT');
 if(request.urgent!=='No'||request.painOrUncertainty!=='No'||request.restrictions!=='No')return hold('SAFETY_REVIEW');
 if(request.fitState!=='MATCHED_BY_REVIEWED_RULES'||request.scopeVersion!==svc.scopeVersion||(e.kind==='video'&&(request.familiarMovement!==true||request.privateSubmissionReviewed!==true)))return hold('SCOPE_REVIEW');
 if(request.quoteCents!==e.cents||request.currency!=='usd'||request.billing!=='one_time'||request.termsVersion!==svc.termsVersion||request.privacyVersion!==svc.privacyVersion||request.termsAccepted!==true||request.privacyAcknowledged!==true||request.mappingRef!==svc.mappingRef||request.providerVerified!==true)return hold('QUOTE_TERMS_OR_MAPPING');
 if(!snapshot||!Number.isSafeInteger(snapshot.revision)||snapshot.revision<0||!fresh(snapshot.checkedAt,policy.maxEvidenceAgeMs)||snapshot.complete!==true||snapshot.coachingCommitmentsIncluded!==true||!Array.isArray(snapshot.orders)||!Array.isArray(snapshot.tasks)||!Array.isArray(snapshot.days))return hold('CAPACITY_UNKNOWN');
 const active=new Set(['RESERVED','CREATING','CREATE_UNCERTAIN','OPEN','PAID','PAID_HOLD','FULFILLING']);
 const terminal=new Set(['EXPIRED_UNPAID_VERIFIED','CANCELLED_UNPAID_VERIFIED','DELIVERED_VERIFIED','REFUNDED_CLOSED_VERIFIED']);
 const seen=new Set(),screens=new Set(),usedOrderTasks=new Set(),tasks=snapshot.tasks.slice(),taskRefs=new Set(tasks.map(t=>t?.ref));
 if(tasks.some(t=>!t||!text(t.ref))||taskRefs.size!==tasks.length)return hold('LEDGER_RECONCILIATION');
 let total=0,perService=0;
 for(const o of snapshot.orders){
  if(!o||!text(o.orderRef)||!text(o.screenRef)||seen.has(o.orderRef)||screens.has(o.screenRef)||!catalog.some(x=>x.key===o.key)||(!active.has(o.state)&&!terminal.has(o.state)))return hold('LEDGER_RECONCILIATION');
  seen.add(o.orderRef);screens.add(o.screenRef);
  if(o.orderRef===request.orderRef||o.screenRef===request.screenRef)return hold('DUPLICATE_REQUEST_RECONCILE');
  if(terminal.has(o.state)){if(o.closureVerified!==true||!text(o.closureEvidenceRef))return hold('UNVERIFIED_CLOSURE');continue;}
  if(o.state==='CREATING'||o.state==='CREATE_UNCERTAIN')return hold('AMBIGUOUS_PROVIDER_OPERATION');
  // Active order work already belongs in the existing due-window task list, exactly once.
  if(!text(o.taskRef)||!taskRefs.has(o.taskRef)||usedOrderTasks.has(o.taskRef)||tasks.filter(t=>t.ref===o.taskRef&&t.remainingMinutes>0).length!==1)return hold('MISSING_ORDER_WORK');
  usedOrderTasks.add(o.taskRef);
  total++;if(o.key===e.key)perService++;
 }
 if(total>=policy.maxOpenOrders||perService>=svc.maxOpenOrders)return hold('CAPACITY_FULL');
 const ref='candidate:'+request.orderRef;
 if(taskRefs.has(ref))return hold('DUPLICATE_TASK');
 const task={ref,readyDay:request.readyDay,dueDay:request.dueDay,remainingMinutes:svc.workMinutes,estimateReviewed:true};
 // Deadlines must be derived by the adapter from approved terms, not supplied by a customer.
 if(request.deadlineVerified!==true||request.readyDay!==snapshot.days[0]?.day)return hold('DEADLINE_REVIEW');
 const plan=bfitOpsDueWindow(snapshot.days,tasks.concat(task));
 if(plan.state!=='WITHIN_MODELED_DUE_WINDOW')return hold('DUE_WINDOW_'+plan.state);
 return {state:'FIXTURE_RESERVABLE',checkoutAllowed:false,expectedRevision:snapshot.revision,reservation:{orderRef:request.orderRef,screenRef:request.screenRef,key:e.key,state:'RESERVED',taskRef:ref},task,remainingModeledMinutes:plan.remainingMinutes};
}
// Fixture adapter contract: one lock covers read, evaluate and atomic compare/append of
// reservation + task in the EXISTING order ledger. No real payment can be issued here.
function bfitAcceptReserveFixture_(catalog,policy,request,store,withLock,clock){
 return withLock(()=>{
  const result=bfitAcceptCandidate_(catalog,policy,request,store.read(),clock());
  if(result.state!=='FIXTURE_RESERVABLE')return result;
  try{if(store.compareAndAppend(result.expectedRevision,result.reservation,result.task)!==true)return {state:'HOLD',reason:'LEDGER_CHANGED_RECONCILE',checkoutAllowed:false};}
  catch(err){return {state:'HOLD',reason:'RESERVATION_WRITE_UNCERTAIN_RECONCILE',checkoutAllowed:false};}
  return {...result,state:'FIXTURE_RESERVED',checkoutAllowed:false};
 });
}
