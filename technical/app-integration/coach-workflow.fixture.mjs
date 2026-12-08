// Fictional read-only coaching projection and consent/review tests. Not a production service or ledger.
export function createCoachFixture(){
 // Synthetic projection only: no real records, messages, service authority or persistence.
 const ID=/^fixture-[a-z0-9][a-z0-9-]{0,62}$/;
 const isId=x=>typeof x==="string"&&ID.test(x);
 const dayOK=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
 const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const clone=x=>JSON.parse(JSON.stringify(x));
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const minutes=x=>Number.isSafeInteger(x)&&x>=0&&x<=10080;
 const kinds=["check-in","video-review","program-review","message","consultation","reconciliation"];
 const states=["open","draft","approved","closed","uncertain"];
 const flags=["clear","hold","unknown"];
 const periods=["active","ended","unknown"];
 const metrics=["session-count","planned-session-count","training-minutes"];
 const taskKeys=["id","client","kind","state","due","estimate","actual","revision","evidence","safety","origin"];
 const clientKeys=["id","tier","period","start","end","verification","accepted","terms","access"];
 function validate(input){
  if(!exact(input,["asOf","coverage","available","buffer","otherCommitments","clients","tasks"])||!dayOK(input.asOf)||!["complete","partial"].includes(input.coverage)||![input.available,input.buffer,input.otherCommitments].every(x=>x===null||minutes(x))||!Array.isArray(input.clients)||!Array.isArray(input.tasks)||input.clients.length>1000||input.tasks.length>5000)throw Error("invalid fixture snapshot");
  const clients=new Map(),tasks=new Set();
  for(const c of input.clients){
   if(!exact(c,clientKeys)||!isId(c.id)||clients.has(c.id)||!["premium","elite"].includes(c.tier)||!periods.includes(c.period)||!(c.start===null||dayOK(c.start))||!(c.end===null||dayOK(c.end))||c.start&&c.end&&c.start>=c.end||!["verified","unknown","disputed","refunded"].includes(c.verification)||typeof c.accepted!=="boolean"||!(c.terms===null||isId(c.terms))||!flags.includes(c.access))throw Error("invalid fixture client");
   clients.set(c.id,c);
  }
  for(const t of input.tasks){
   if(!exact(t,taskKeys)||!isId(t.id)||tasks.has(t.id)||!clients.has(t.client)||!kinds.includes(t.kind)||!states.includes(t.state)||!(t.due===null||dayOK(t.due))||![t.estimate,t.actual].every(x=>x===null||minutes(x))||!isId(t.revision)||!["verified","unknown","conflict"].includes(t.evidence)||!flags.includes(t.safety)||!["human","automated","none"].includes(t.origin)||t.state==="approved"&&t.origin!=="human")throw Error("invalid fixture task");
   tasks.add(t.id);
  }
  return clients;
 }
 function eligibility(c,asOf){
  if(c.period==="ended")return "ended";
  if(c.period!=="active"||c.verification!=="verified"||!c.accepted||!c.terms||c.access!=="clear"||!c.start||!c.end||asOf<c.start||asOf>=c.end)return "review";
  return "active";
 }
 function project(input){
  const clients=validate(input);
  const open=input.tasks.filter(t=>t.state!=="closed");
  const rows=open.map(t=>{
   const c=clients.get(t.client),access=eligibility(c,input.asOf);
   const hold=t.evidence!=="verified"||t.state==="uncertain"||t.safety!=="clear"||access!=="active";
   return {id:t.id,client:t.client,kind:t.kind,due:t.due,estimate:t.estimate,access,
    disposition:hold?"review":t.state==="approved"?"approved-not-sent":"owner-action",
    deadline:t.due===null?"unknown":t.due<input.asOf?"overdue":t.due===input.asOf?"today":"upcoming"};
  });
  const rank=r=>r.disposition==="review"?0:r.deadline==="overdue"?1:r.deadline==="today"?2:r.deadline==="unknown"?3:4;
  rows.sort((a,b)=>rank(a)-rank(b)||(a.due??"9999-12-31").localeCompare(b.due??"9999-12-31")||a.id.localeCompare(b.id));
  const knownOpenMinutes=open.reduce((n,t)=>n+(t.estimate??0),0),unknownEstimates=open.filter(t=>t.estimate===null).length;
  const knownActualMinutes=input.tasks.reduce((n,t)=>n+(t.actual??0),0);
  const unknownActual=input.tasks.filter(t=>t.state==="closed"&&t.actual===null).length;
  const knownCapacity=input.coverage==="complete"&&unknownEstimates===0&&[input.available,input.buffer,input.otherCommitments].every(minutes);
  return {rows,counts:{open:open.length,overdue:rows.filter(r=>r.deadline==="overdue").length,unknownDeadline:rows.filter(r=>r.deadline==="unknown").length,review:rows.filter(r=>r.disposition==="review").length,activeClients:[...clients.values()].filter(c=>eligibility(c,input.asOf)==="active").length},
   workload:{knownOpenMinutes,unknownEstimates,knownActualMinutes,unknownClosedActual:unknownActual,remainingMinutes:knownCapacity?input.available-input.buffer-input.otherCommitments-knownOpenMinutes:null,coverage:input.coverage},
   canAutomaticallyAccept:false,canSend:false};
 }
 // Export contains aggregate fictional training metrics only. No identifiers except opaque fixture plan/selection.
 function previewShare(data,selection){
  if(!exact(data,["client","plan","revision","metrics"])||![data.client,data.plan,data.revision].every(isId)||!data.metrics||typeof data.metrics!=="object"||Array.isArray(data.metrics)||Object.keys(data.metrics).some(k=>!metrics.includes(k))||Object.values(data.metrics).some(v=>v!==null&&(!Number.isSafeInteger(v)||v<0||v>100000)))throw Error("invalid fixture metrics");
  if(!Array.isArray(selection)||new Set(selection).size!==selection.length||selection.some(k=>!metrics.includes(k)||!Object.hasOwn(data.metrics,k)))throw Error("invalid selection");
  return {client:data.client,plan:data.plan,revision:data.revision,fields:Object.fromEntries(selection.map(k=>[k,data.metrics[k]])),status:"preview-only"};
 }
 function confirmShare(data,selection,preview,context){
  const fresh=previewShare(data,selection);
  if(!context||context.consent!==true||context.recipientVerified!==true||context.online!==true||context.authorizedClient!==data.client||context.eligibility!=="active"||selection.length===0||!same(fresh,preview))return {status:"held",sent:false};
  return {status:"fictional-ready-for-private-review",sent:false,preview:fresh};
 }
 // Approval authorizes a fictional review state only, not a message or a plan change.
 function reviewDecision(input,request){
  const clients=validate(input);
  if(!exact(request,["task","revision","actor","confirmed","decision"])||request.actor!=="fixture-owner"||request.confirmed!==true||request.decision!=="approve-review")return {status:"held",sent:false};
  const t=input.tasks.find(x=>x.id===request.task);
  if(!t||t.revision!==request.revision||t.state!=="draft"||t.evidence!=="verified"||t.safety!=="clear"||eligibility(clients.get(t.client),input.asOf)!=="active")return {status:"held",sent:false};
  const next=clone(input);const target=next.tasks.find(x=>x.id===t.id);target.state="approved";target.origin="human";
  return {status:"fictional-approved-not-sent",sent:false,snapshot:next};
 }
 return Object.freeze({project,previewShare,confirmShare,reviewDecision});
}
function runCoachTests(){
 const f=createCoachFixture(),client={id:"fixture-client-a",tier:"premium",period:"active",start:"2026-12-01",end:"2026-12-31",verification:"verified",accepted:true,terms:"fixture-terms-v1",access:"clear"};
 const task={id:"fixture-task-a",client:client.id,kind:"check-in",state:"draft",due:"2026-12-06",estimate:20,actual:null,revision:"fixture-rev-a",evidence:"verified",safety:"clear",origin:"automated"};
 const base={asOf:"2026-12-07",coverage:"complete",available:300,buffer:30,otherCommitments:90,clients:[client],tasks:[task]};
 const data={client:client.id,plan:"fixture-plan",revision:"fixture-plan-v1",metrics:{"session-count":2,"planned-session-count":null,"training-minutes":45}};
 const selection=["session-count"],preview=f.previewShare(data,selection),ctx={consent:true,recipientVerified:true,online:true,authorizedClient:client.id,eligibility:"active"};
 const decision={task:task.id,revision:task.revision,actor:"fixture-owner",confirmed:true,decision:"approve-review"};
 const tests=[];const t=(name,fn)=>{try{if(fn()!==true)throw Error("assertion");tests.push({name,pass:true})}catch(e){tests.push({name,pass:false,error:String(e)})}};
 const throws=fn=>{try{fn();return false}catch{return true}};
 const withClient=patch=>({...base,clients:[{...client,...patch}]});
 const withTask=patch=>({...base,tasks:[{...task,...patch}]});
 const q=f.project(base);
 t("open obligation",()=>q.counts.open===1&&q.counts.overdue===1);
 t("known capacity",()=>q.workload.remainingMinutes===160);
 t("no auto acceptance or send",()=>!q.canAutomaticallyAccept&&!q.canSend);
 t("actual minutes separate",()=>q.workload.knownActualMinutes===0&&q.workload.knownOpenMinutes===20);
 t("unknown estimate not zero",()=>f.project(withTask({estimate:null})).workload.remainingMinutes===null);
 t("partial coverage",()=>f.project({...base,coverage:"partial"}).workload.remainingMinutes===null);
 for(const key of ["available","buffer","otherCommitments"])t("missing "+key,()=>f.project({...base,[key]:null}).workload.remainingMinutes===null);
 t("over capacity preserved",()=>f.project({...base,available:100}).workload.remainingMinutes===-40);
 t("unknown deadline counted",()=>f.project(withTask({due:null})).counts.unknownDeadline===1);
 t("due today separate",()=>f.project(withTask({due:base.asOf})).rows[0].deadline==="today");
 t("closed work excluded",()=>{const r=f.project(withTask({state:"closed",actual:15}));return r.counts.open===0&&r.workload.knownActualMinutes===15});
 t("unknown closed actual counted",()=>f.project(withTask({state:"closed"})).workload.unknownClosedActual===1);
 for(const [name,patch] of [["ended",{period:"ended"}],["disputed",{verification:"disputed"}],["refund",{verification:"refunded"}],["unverified",{verification:"unknown"}],["unaccepted",{accepted:false}],["missing terms",{terms:null}],["unknown period",{period:"unknown"}],["expired",{end:"2026-12-07"}],["not yet started",{start:"2026-12-08"}],["unknown access",{access:"unknown"}]])t(name+" obligations retained",()=>{const r=f.project(withClient(patch));return r.counts.open===1&&r.counts.review===1&&r.counts.activeClients===0});
 for(const [name,patch] of [["hold",{safety:"hold"}],["unknown safety",{safety:"unknown"}],["conflict",{evidence:"conflict"}],["unknown evidence",{evidence:"unknown"}],["uncertain delivery",{state:"uncertain"}]])t(name+" review",()=>f.project(withTask(patch)).rows[0].disposition==="review");
 t("duplicate task rejected",()=>throws(()=>f.project({...base,tasks:[task,task]})));
 t("duplicate client rejected",()=>throws(()=>f.project({...base,clients:[client,client]})));
 t("orphan task rejected",()=>throws(()=>f.project(withTask({client:"fixture-other"}))));
 t("unknown fields rejected",()=>throws(()=>f.project(withTask({email:"fake@example.invalid"}))));
 t("invalid date rejected",()=>throws(()=>f.project(withTask({due:"2026-02-30"}))));
 t("negative estimate rejected",()=>throws(()=>f.project(withTask({estimate:-1}))));
 t("automated approved label rejected",()=>throws(()=>f.project(withTask({state:"approved"}))));
 t("deterministic priority review before overdue",()=>f.project({...base,tasks:[task,{...task,id:"fixture-task-b",due:"2026-12-20",safety:"hold"}]}).rows[0].id==="fixture-task-b");
 t("no input mutation",()=>base.tasks[0].state==="draft");
 t("explicit fields only",()=>Object.keys(preview.fields).length===1&&preview.fields["session-count"]===2);
 t("missing metric remains null",()=>f.previewShare(data,["planned-session-count"]).fields["planned-session-count"]===null);
 t("empty default shares nothing",()=>Object.keys(f.previewShare(data,[]).fields).length===0);
 t("reject private field",()=>throws(()=>f.previewShare({...data,notes:"fictional"},selection)));
 t("reject unknown field",()=>throws(()=>f.previewShare(data,["notes"])));
 t("reject duplicate selection",()=>throws(()=>f.previewShare(data,["session-count","session-count"])));
 t("reject invalid metric",()=>throws(()=>f.previewShare({...data,metrics:{"session-count":-1}},selection)));
 t("confirmed fictional preview never sends",()=>{const r=f.confirmShare(data,selection,preview,ctx);return r.status==="fictional-ready-for-private-review"&&!r.sent});
 for(const [name,patch] of [["no consent",{consent:false}],["unverified recipient",{recipientVerified:false}],["offline",{online:false}],["wrong client",{authorizedClient:"fixture-other"}],["ended service",{eligibility:"ended"}],["unknown access",{eligibility:"unknown"}]])t(name,()=>f.confirmShare(data,selection,preview,{...ctx,...patch}).status==="held");
 t("empty selection blocked",()=>f.confirmShare(data,[],f.previewShare(data,[]),ctx).status==="held");
 t("changed record after preview",()=>f.confirmShare({...data,revision:"fixture-plan-v2"},selection,preview,ctx).status==="held");
 t("changed selection after preview",()=>f.confirmShare(data,["training-minutes"],preview,ctx).status==="held");
 const approval=f.reviewDecision(base,decision);
 t("human approval not send",()=>approval.status==="fictional-approved-not-sent"&&!approval.sent&&approval.snapshot.tasks[0].origin==="human");
 t("approved queue no implied delivery",()=>f.project(approval.snapshot).rows[0].disposition==="approved-not-sent");
 t("approval idempotency hold",()=>f.reviewDecision(approval.snapshot,decision).status==="held");
 for(const [name,patch] of [["wrong actor",{actor:"fixture-automation"}],["no confirmation",{confirmed:false}],["stale revision",{revision:"fixture-rev-old"}],["unknown task",{task:"fixture-other"}],["unauthorized decision",{decision:"send"}]])t(name,()=>f.reviewDecision(base,{...decision,...patch}).status==="held");
 t("safety changed before approve",()=>f.reviewDecision(withTask({safety:"hold"}),decision).status==="held");
 t("payment changed before approve",()=>f.reviewDecision(withClient({verification:"disputed"}),decision).status==="held");
 t("uncertain send no retry",()=>f.reviewDecision(withTask({state:"uncertain"}),decision).status==="held");
 t("tier does not imply allowance",()=>!Object.hasOwn(f.project(withClient({tier:"elite"})).rows[0],"allowance"));
 return {total:tests.length,passed:tests.filter(x=>x.pass).length,failed:tests.filter(x=>!x.pass)};
}
const result=runCoachTests();console.log(JSON.stringify(result,null,2));if(result.failed.length)process.exitCode=1;
