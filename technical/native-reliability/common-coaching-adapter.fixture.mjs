// Fixed fictional coaching agreement and summary; no actual client sharing, booking, plan activation, or provider operations.
import {createCoachingServiceFixture} from "../app-integration/coaching-service.fixture.mjs";
import {createCoachFixture} from "../app-integration/coach-workflow.fixture.mjs";
import {mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
import {createRecoveryFixture} from "./pistol-action-recovery.fixture.mjs";
export const COACHING_KEY="bfit-fixture-coaching-v1";
const m=createCoachingServiceFixture(),projection=createCoachFixture(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const b={tenant:"fixture-coaching-tenant",owner:"fixture-coaching-client",agreement:"fixture-coaching-agreement",period:"fixture-coaching-period"},asOf="2026-12-07";
const agreement={...b,tier:"premium",terms:"fixture-coaching-terms",coach:"fixture-coaching-coach",accepted:true,verified:true,start:"2026-12-01",end:"2026-12-31",windows:[{id:"fixture-checkin-window",kind:"check-in",start:"2026-12-07",end:"2026-12-14",limit:1,maxMinutes:null,due:"2026-12-10"},{id:"fixture-clip-window",kind:"video-review",start:"2026-12-07",end:"2026-12-14",limit:2,maxMinutes:null,due:null},{id:"fixture-message-window",kind:"message",start:"2026-12-07",end:"2026-12-14",limit:3,maxMinutes:null,due:null},{id:"fixture-call-window",kind:"consultation",start:"2026-12-01",end:"2026-12-31",limit:1,maxMinutes:20,due:null}]};
const client={actor:b.owner,tenant:b.tenant,role:"client",verified:true,fresh:true,online:true},coach={...client,actor:agreement.coach,role:"coach",assignedClients:[b.owner],humanApproved:true},actors={client,coach};
const plan={schema:1,kind:"coached",planId:"fixture-coaching-plan",instanceId:"fixture-coaching-instance",revision:"fixture-r1",parentRevision:null,adapter:"fixture-coached-adapter"},next={...plan,revision:"fixture-r2",parentRevision:plan.revision};
const currentSummary={client:b.owner,plan:plan.planId,revision:plan.revision,metrics:{"session-count":2,"planned-session-count":null,"training-minutes":45}};
const includedReview={agreement:b.agreement,terms:agreement.terms,window:"fixture-clip-window",verified:true,maxAngles:2,maxSeconds:60,followups:1,schedule:"fixture-included-schedule"};
export const includedReviewExample=()=>structuredClone(includedReview);
export const includedPointer=(kind,id,task)=>({tenant:b.tenant,owner:b.owner,order:b.agreement,id,kind,task,restricted:true,verified:true,recipient:b.owner});
const evidence={agreement,includedReview,payment:{...b,terms:agreement.terms,verified:true,fresh:true,status:"paid",refund:"none",dispute:"none"},fresh:true,service:"active",safety:"clear",currentSummary,currentPlan:JSON.stringify(plan),approvedRevision:JSON.stringify(next)};
const fail=error=>({ok:false,error});
export function exampleShare(selection){return {data:structuredClone(currentSummary),selection:[...selection],preview:projection.previewShare(currentSummary,selection),consent:true,recipient:agreement.coach};}
export const exampleRevision=()=>evidence.approvedRevision;
function decision(state,role,args,e=evidence){return Object.hasOwn(actors,role)?m.act(state,e,asOf,actors[role],args):fail("Unknown role");}
export function decodeCoaching(raw){
 try{
  const j=raw===null?{schema:1,agreement:b.agreement,events:[]}:JSON.parse(raw);
  if(!exact(j,["schema","agreement","events"])||j.schema!==1||j.agreement!==b.agreement||!Array.isArray(j.events)||j.events.length>300||JSON.stringify(j).length>512000||raw!==null&&JSON.stringify(j)!==raw)return fail("Coaching records require review");
  let state=m.initial(evidence,asOf);
  for(const event of j.events){if(!exact(event,["role","args"]))return fail("Unknown event");const n=decision(state,event.role,event.args);if(!n.ok)return fail("Invalid historical action");state=n.state;}
  return {ok:true,journal:j,state};
 }catch{return fail("Coaching records require review");}
}
export function openCoachingFixture({idb,L,role,online=()=>true,confirmed=false}){
 if(confirmed!==true||!Object.hasOwn(actors,role)||!L?.createStore)throw Error("Fictional coaching only");
 const recovery=createRecoveryFixture(idb,"coaching"),tx=(rev,stale,decide,receipt=null)=>mutateFixture(idb,{expectedRevision:rev,allowStaleSafety:stale,decide,receipt});
 function read(s){return decodeCoaching(s.getItem(COACHING_KEY));}
 function health(s){return L.createStore(s).inspect("paid-tracker-preview");}
 function project(q,h){
  const e={...evidence,safety:h.blocked?"hold":"clear"},a=actors[role];
  const service=m.project(q.state,e,asOf,a);
  // Coverage is explicitly partial: a fixed fictional agreement is NOT the whole owner workload.
  const dashboard=role==="coach"?m.dashboard(q.state,e,asOf,a,{coverage:"partial",available:null,buffer:null,otherCommitments:null,estimates:{},actuals:{}}):null;
  return {ok:true,state:q.state,service,dashboard,safety:h,sent:false};
 }
 function decide(s,args,write){
  const q=read(s),h=health(s);
  if(!q.ok||!h.ok||online()!==true||h.blocked&&!["delivery","reconcile"].includes(args.action)&&!(args.action==="included-review"&&["record-delivery","reconcile-delivery"].includes(args.data?.action)))return fail("Review records and safety");
  const n=decision(q.state,role,args,{...evidence,safety:h.blocked?"hold":"clear"});
  if(!n.ok)return fail(n.reason||"Review action");
  const journal={...q.journal,events:[...q.journal.events,{role,args}]},raw=JSON.stringify(journal),replay=decodeCoaching(raw);
  if(!replay.ok||!same(n.state,replay.state))return fail("Historical verification failed");
  if(write)s.setItem(COACHING_KEY,raw);
  return project(replay,h);
 }
 const inspect=()=>tx(null,true,s=>{const q=read(s),h=health(s);return q.ok&&h.ok?project(q,h):fail("Records require review");});
 async function preflight(args,revision){if(await recovery.read())return fail("Review unfinished save");return tx(revision,false,s=>decide(s,args,false));}
 const prepare=(args,revision)=>recovery.prepare({method:"coaching-transition",role,args},revision);
 async function commit(draft){const d=await recovery.read();if(!d||!same(d,draft)||d.action.role!==role)return fail("Review prepared action");return tx(d.revision,false,s=>decide(s,d.action.args,true),{id:d.id,action:JSON.stringify(d.action)});}
 const exportEvidence=()=>exportFixture(idb,true);
 async function review(){const d=await recovery.read();return d?{...recovery.classify(d,await exportEvidence()),role:d.action.role}:{status:"no-draft"};}
 async function acknowledge(confirmed){const d=await recovery.read();if(!d||d.action.role!==role)throw Error("Use originating fictional role");return recovery.acknowledge(d,await exportEvidence(),confirmed);}
 return Object.freeze({inspect,preflight,prepare,commit,review,acknowledge});
}
