// Research-only discovery and complete coverage gate for a private native inventory.
function nativeReviewPipeline(source, request, deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 if(!exact(source,["sourceFingerprint","inventory"])||!hash(source.sourceFingerprint))return hold("invalid native extraction");
 if(!request||!["discover","review"].includes(request.mode)||![request.tenant,request.coach].every(id)||!hash(request.sourceFingerprint)||request.sourceFingerprint!==source.sourceFingerprint)return hold("request does not match current workbook bytes");
 if(request.mode==="discover"){
  if(!exact(request,["mode","tenant","coach","sourceFingerprint","profiles"]))return hold("invalid discovery request");
  const d=deps.suggestWorkbookProfiles({tenant:request.tenant,coach:request.coach,inventory:source.inventory,profiles:request.profiles});
  return {status:d.status,authority:"none",sourceFingerprint:source.sourceFingerprint,discovery:d,assignmentAuthorized:false,persistenceAuthorized:false};
 }
 if(!exact(request,["mode","tenant","coach","sourceFingerprint","regions","excluded"])||!Array.isArray(request.regions)||!Array.isArray(request.excluded))return hold("invalid review request");
 const selected=request.regions.map(r=>({id:r?.id,sheet:r?.sheet,range:r?.range}));
 const coverage=deps.reviewWorkbookCoverage({sourceFingerprint:source.sourceFingerprint,inventory:source.inventory,selected,excluded:request.excluded});
 if(coverage.status!=="REVIEW_REQUIRED"||coverage.authority!=="none")return {...hold("complete source boundary review required"),coverage};
 const draft=deps.workbookProfilePreview({tenant:request.tenant,coach:request.coach,sourceFingerprint:source.sourceFingerprint,inventory:source.inventory,regions:request.regions},{previewProfile:deps.previewProfile,typedDose:deps.typedDose});
 if(draft.authority!=="none"||draft.assignmentAuthorized!==false||draft.persistenceAuthorized!==false)return hold("unexpected draft authority");
 return {status:draft.status,authority:"none",sourceFingerprint:source.sourceFingerprint,coverage,draft,assignmentAuthorized:false,persistenceAuthorized:false};
}
function nativePipelineTests(deps){
 const headers=["Date","Session","Movement","Sets","Reps"];
 const p=deps.createProfile({tenant:"org",coach:"coach",profileId:"layout",revision:1,headers,mapping:{date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"},approved:true}).profile;
 const c=(address,value,kind="literal")=>({address,value,kind,type:"inlineStr",formula:kind==="formula"?"1+1":null});
 const s=()=>({sourceFingerprint:"a".repeat(64),inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[{state:"visible",visibility:{complete:true,rows:[],columns:[]},merges:[],cells:[...headers.map((h,i)=>c("ABCDE"[i]+"1",h)),...["2027-01-01","AM","Squat","3","5"].map((v,i)=>c("ABCDE"[i]+"2",v)),c("F1","Actual reps"),c("F2","0")]}]}});
 const r=()=>({mode:"review",tenant:"org",coach:"coach",sourceFingerprint:"a".repeat(64),regions:[{id:"plan",sheet:0,range:[1,1,2,5],program:"plan",lineage:"lineage",audience:"group-template",reviewed:true,profile:p,fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}}],excluded:[{id:"history",sheet:0,range:[1,6,2,6],reason:"history-separate",reviewed:true}]});
 const run=(source=s(),request=r())=>nativeReviewPipeline(source,request,deps);
 const cases=[
 ["discovery before review",()=>run(s(),{mode:"discover",tenant:"org",coach:"coach",sourceFingerprint:"a".repeat(64),profiles:[p]}).discovery.suggestions.length===1],
 ["stale workbook bytes held",()=>run({...s(),sourceFingerprint:"b".repeat(64)}).status==="HOLD"],
 ["adjacent data omission prevents draft",()=>{const x=r();x.excluded=[];const y=run(s(),x);return y.status==="HOLD"&&!Object.hasOwn(y,"draft")&&y.coverage.counts.unaccounted===2}],
 ["explicit separately reviewed history allows plan preview",()=>{const x=run();return x.status==="REVIEW_REQUIRED"&&x.draft.regions[0].candidates.length===1}],
 ["excluded data not disclosed",()=>!JSON.stringify(run()).includes("Actual reps")],
 ["expanded range retains actual field in exception",()=>{const x=r();x.excluded=[];x.regions[0].range[3]=6;const y=run(s(),x);return y.status==="HOLD"&&y.draft.regions[0].exceptions[0].raw[5].text==="0"}],
 ["covered but formula still held",()=>{const x=s();x.inventory.sheets[0].cells.find(c=>c.address==="D2").kind="formula";return run(x).draft.regions[0].status==="HOLD"}],
 ["foreign coach still held",()=>{const x=r();x.coach="foreign";return run(s(),x).status==="HOLD"}],
 ["no approval authority",()=>{const x=run();return x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized}],
 ["source unchanged",()=>{const x=s(),y=r(),before=JSON.stringify([x,y]);run(x,y);return JSON.stringify([x,y])===before}],
 ["invalid discovery extra fields held",()=>run(s(),{mode:"discover",tenant:"org",coach:"coach",sourceFingerprint:"a".repeat(64),profiles:[p],assign:true}).status==="HOLD"]
 ];return cases.map(([name,fn])=>({name,pass:!!fn()}));
}
export {nativeReviewPipeline,nativePipelineTests};
