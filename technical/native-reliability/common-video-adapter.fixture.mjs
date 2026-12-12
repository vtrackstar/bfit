// Fixed fictional order; no provider calls, authentic identity, real clips, messages, or payments.
import {createVideoFixture} from "../app-integration/video-review-lifecycle.fixture.mjs";
import {mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
import {createRecoveryFixture} from "./pistol-action-recovery.fixture.mjs";
export const VIDEO_KEY="bfit-fixture-video-v1";
const model=createVideoFixture(),copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
export const request=Object.freeze({tenant:"fixture-video-tenant",owner:"fixture-video-client",order:"fixture-video-order",asOf:"2026-12-07"});
const b={tenant:request.tenant,owner:request.owner,order:request.order};
const client={actor:b.owner,tenant:b.tenant,role:"client",verified:true,fresh:true,online:true},coach={...client,actor:"fixture-video-coach",role:"coach",assignedClients:[b.owner],humanApproved:true};
const order={...b,service:"fixture-video-service",kind:"video-review",terms:"fixture-video-terms",quote:"fixture-video-quote",accepted:true,status:"accepted",total:8000,currency:"USD",acceptedDay:"2026-12-01"};
const payment={...b,provider:"stripe",verified:true,fresh:true,reference:"fixture-video-payment",status:"paid",uniqueOrder:true,quote:order.quote,amount:order.total,currency:"USD",refund:"none",dispute:"none",paidDay:"2026-12-02"};
const agreement={...b,verified:true,terms:order.terms,service:order.service,schedule:"fixture-video-schedule",scheduleAccepted:true,type:"exercise",count:3,firstDay:"2026-12-04",lastDay:"2026-12-31",followups:1,maxAngles:2,maxSeconds:60,refundRule:"fixture-video-refund"};
const initialCredits=["a","b","c"].map(x=>({id:"fixture-video-credit-"+x,state:"available",task:null,followupsUsed:0}));
const evidence=credits=>({identity:client,order,payment,agreement,credits});
const roles={client,coach};
const fail=error=>({ok:false,error});
export function pointer(kind,id,task){return {...b,kind,id,task,restricted:true,verified:true,recipient:b.owner};}
function empty(){return {schema:1,order:b.order,events:[]};}
function decision(state,role,args){if(!Object.hasOwn(roles,role)||!exact(args,["expected","action","credit","task","confirmed","data"])||!id(args.credit)||!id(args.task))return fail("Invalid fictional action");return model.act(state,request,evidence(state.credits),roles[role],args);}
export function decodeVideo(raw){
 try{
  const j=raw===null?empty():JSON.parse(raw);
  if(!exact(j,["schema","order","events"])||j.schema!==1||j.order!==b.order||!Array.isArray(j.events)||j.events.length>300||JSON.stringify(j).length>512000||raw!==null&&JSON.stringify(j)!==raw)return fail("Video records require review");
  let state=model.initial(request,evidence(initialCredits));
  for(const event of j.events){if(!exact(event,["role","args"]))return fail("Invalid event");const next=decision(state,event.role,event.args);if(!next.ok)return fail("Invalid historical transition");state=next.state;}
  return {ok:true,journal:j,state};
 }catch{return fail("Video records require review");}
}
export function openVideoFixture({idb,L,role,online=()=>true,confirmed=false}){
 if(confirmed!==true||!Object.hasOwn(roles,role)||!L?.createStore)throw Error("Fictional local review only");
 const recovery=createRecoveryFixture(idb,"video-review"),tx=(rev,stale,decide,receipt=null)=>mutateFixture(idb,{expectedRevision:rev,allowStaleSafety:stale,decide,receipt});
 const read=s=>decodeVideo(s.getItem(VIDEO_KEY));
 const safety=s=>L.createStore(s).inspect("paid-tracker-preview");
 const projection=(q,h)=>({ok:true,state:copy(q.state),safety:h,queue:role==="coach"?model.queue(q.state,coach):[],sent:false});
 const actionAllowed=(args,h)=>h.ok&&(h.blocked!==true||["record-delivery","reconcile-delivery"].includes(args.action)); // no new filming or feedback approval under a safety hold; evidence-only reconciliation remains possible
 function decide(s,args,write){
  const q=read(s),h=safety(s);if(!q.ok||!h.ok||online()!==true||!actionAllowed(args,h))return fail("Review saved records and safety");
  const n=decision(q.state,role,args);if(!n.ok)return fail(n.reason||"Review action");
  const journal={...q.journal,events:[...q.journal.events,{role,args}]},raw=JSON.stringify(journal),replayed=decodeVideo(raw);
  if(!replayed.ok||!same(n.state,replayed.state))return fail("Historical verification failed");
  if(write)s.setItem(VIDEO_KEY,raw);
  return projection(replayed,h);
 }
 function inspect(){return tx(null,true,s=>{const q=read(s),h=safety(s);return q.ok&&h.ok?projection(q,h):fail("Review saved records");});}
 async function preflight(args,revision){if(await recovery.read())return fail("Review unfinished save");return tx(revision,false,s=>decide(s,args,false));}
 async function prepare(args,revision){return recovery.prepare({method:"video-transition",role,args},revision);}
 async function commit(draft){const d=await recovery.read();if(!d||!same(d,draft)||d.action.role!==role)return fail("Review prepared action");return tx(d.revision,false,s=>decide(s,d.action.args,true),{id:d.id,action:JSON.stringify(d.action)});}
 const exportEvidence=()=>exportFixture(idb,true);
 async function review(){const d=await recovery.read();return d?{...recovery.classify(d,await exportEvidence()),role:d.action.role}:{status:"no-draft"};}
 async function acknowledge(confirmed){const d=await recovery.read();if(!d||d.action.role!==role)throw Error("Review with the originating fictional role");return recovery.acknowledge(d,await exportEvidence(),confirmed);}
 return Object.freeze({inspect,preflight,prepare,commit,review,acknowledge});
}
