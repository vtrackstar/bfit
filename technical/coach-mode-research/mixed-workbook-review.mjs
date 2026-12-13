// Research-only integrated mixed-layout review. No authority or identity allocation.
// Retains the original coverage report; only resolves SELECTED_MERGE issues through a successful
// specialized adapter on the exact same source sheet/rectangle. Never strips merges from inventory.
function mixedWorkbookReview(source,request,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",regions:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
 const rect=r=>Array.isArray(r)&&r.length===4&&int(r[0],1,1048576)&&int(r[1],1,16384)&&int(r[2],r[0],1048576)&&int(r[3],r[1],16384);
 const inside=(a,b)=>a[0]>=b[0]&&a[1]>=b[1]&&a[2]<=b[2]&&a[3]<=b[3];
 try{
 if(!exact(source,["sourceFingerprint","inventory"])||!hash(source.sourceFingerprint)||!exact(request,["mode","tenant","coach","sourceFingerprint","regions","excluded"])||request.mode!=="review-mixed"||![request.tenant,request.coach].every(id)||request.sourceFingerprint!==source.sourceFingerprint)return hold("invalid scope or stale source");
 const inv=source.inventory;
 if(!exact(inv,["kind","sheets","authority","external_parts"])||inv.kind!=="xlsx"||inv.authority!=="none"||inv.external_parts!==0||!Array.isArray(inv.sheets)||!inv.sheets.length||inv.sheets.length>200)return hold("unsupported inventory");
 if(!Array.isArray(request.regions)||!request.regions.length||request.regions.length>64||!Array.isArray(request.excluded))return hold("bounded region review required");
 const common=["kind","id","sheet","range","program","lineage","audience","reviewed"],flat=[],week=[],ids=new Set(),programs=new Set(),lineages=new Set();
 let area=0,work=0;
 for(const r of request.regions){
  if(!r||!["flat","week-grid"].includes(r.kind)||!exact(r,[...common,...(r.kind==="flat"?["profile","fileContext"]:["sectionAnchor","movementColumn","bands"])])||![r.id,r.program,r.lineage].every(id)||ids.has(r.id)||programs.has(r.program)||lineages.has(r.lineage)||!int(r.sheet,0,inv.sheets.length-1)||!rect(r.range)||!["group-template","individual-template","organization-template"].includes(r.audience)||r.reviewed!==true)return hold("invalid, overlapping identity or unreviewed region");
  ids.add(r.id);programs.add(r.program);lineages.add(r.lineage);
  area+=(r.range[2]-r.range[0]+1)*(r.range[3]-r.range[1]+1);
  const sheet=inv.sheets[r.sheet];
  if(!sheet||!Array.isArray(sheet.cells)||!Array.isArray(sheet.merges))return hold("malformed sheet");
  work+=sheet.cells.length+sheet.merges.length;
  if(area>250000||work>1000000)return hold("mixed region work bound");
  (r.kind==="flat"?flat:week).push(r);
 }
 const coverage=deps.reviewWorkbookCoverage({sourceFingerprint:source.sourceFingerprint,inventory:inv,selected:request.regions.map(({id,sheet,range})=>({id,sheet,range})),excluded:request.excluded});
 if(coverage.authority!=="none"||!coverage.counts||coverage.counts.unaccounted||coverage.counts.scopeIssues||!coverage.counts.selected)return {...hold("complete source boundary review required"),coverage};
 // If the original gate holds for anything other than selected merge issues, do not proceed.
 if(coverage.status!=="REVIEW_REQUIRED"&&!(coverage.status==="HOLD"&&coverage.counts.mergeIssues>0))return {...hold("coverage held"),coverage};
 const issues=coverage.sheets.flatMap(s=>s.issues.map(i=>({...i,sheet:s.sheet})));
 if(issues.length!==coverage.counts.mergeIssues||issues.some(i=>i.code!=="SELECTED_MERGE"||!rect(i.range)))return {...hold("unexpected coverage issues"),coverage};
 const matched=issues.map(i=>({issue:i,regions:week.filter(r=>r.sheet===i.sheet&&inside(i.range,r.range))}));
 if(matched.some(x=>x.regions.length!==1))return {...hold("selected merge not contained in a reviewed specialized region"),coverage};
 const output=new Map();
 if(flat.length){
  const d=deps.workbookProfilePreview({tenant:request.tenant,coach:request.coach,sourceFingerprint:source.sourceFingerprint,inventory:inv,regions:flat.map(({kind,...r})=>r)},{previewProfile:deps.previewProfile,typedDose:deps.typedDose});
  if(d.authority!=="none"||d.assignmentAuthorized!==false||d.persistenceAuthorized!==false||!Array.isArray(d.regions)||d.regions.length!==flat.length)return {...hold("flat adapter held"),coverage};
  for(const r of d.regions){if(output.has(r.region)||!flat.some(x=>x.id===r.region))return {...hold("unexpected flat region"),coverage};output.set(r.region,{...r,kind:"flat"});}
 }
 for(const r of week){
  const d=deps.reviewedWeekGrid({tenant:request.tenant,program:r.program,sourceFingerprint:source.sourceFingerprint,sheet:inv.sheets[r.sheet],region:r.range,sectionAnchor:r.sectionAnchor,movementColumn:r.movementColumn,bands:r.bands,reviewed:r.reviewed},deps.typedDose);
  if(d.authority!=="none"||d.assignmentAuthorized!==false||d.writeAuthorized!==false)return {...hold("unexpected week adapter authority"),coverage};
  output.set(r.id,{region:r.id,kind:"week-grid",sheet:r.sheet,range:r.range,audience:r.audience,scope:{tenant:request.tenant,program:r.program,lineage:r.lineage},status:d.status,reason:d.reason??null,candidates:d.candidates.map(c=>({...c,localCandidate:c.id,id:r.id+"-"+c.id})),exceptions:d.exceptions,unaccounted:d.unaccounted??[],blankSlots:d.blankSlots??[],assignmentAuthorized:false,persistenceAuthorized:false});
 }
 const regions=request.regions.map(r=>output.get(r.id));
 if(regions.some(r=>!r))return {...hold("missing adapter region"),coverage};
 const resolvedMerges=matched.filter(x=>output.get(x.regions[0].id)?.status==="REVIEW_REQUIRED").map(x=>({...x.issue,region:x.regions[0].id}));
 const unresolvedMergeCount=issues.length-resolvedMerges.length;
 const ready=regions.every(r=>r.status==="REVIEW_REQUIRED"&&r.candidates.length>0)&&unresolvedMergeCount===0;
 return {status:ready?"REVIEW_REQUIRED":"HOLD",authority:"none",sourceFingerprint:source.sourceFingerprint,coverage,mergeReview:{resolved:resolvedMerges,unresolvedCount:unresolvedMergeCount},regions,counts:{regions:regions.length,reviewable:regions.reduce((n,r)=>n+r.candidates.length,0),heldRegions:regions.filter(r=>r.status!=="REVIEW_REQUIRED").length},assignmentAuthorized:false,persistenceAuthorized:false};
 }catch{return hold("invalid mixed review request or unsupported adapter result");}
}
function mixedWorkbookTests(deps){
 const h=["Date","Session","Movement","Sets","Reps"];
 const p=deps.createProfile({tenant:"fixture-org",coach:"fixture-coach",profileId:"fixture-layout",revision:1,headers:h,mapping:{date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"},approved:true}).profile;
 const c=(address,value,type="inlineStr",kind="literal")=>({address,value,type,kind,formula:kind==="formula"?"1+1":null});
 const sheet=(cells,merges=[])=>({state:"visible",visibility:{complete:true,rows:[],columns:[]},cells,merges});
 const band=(id,anchor,week,date,session,setsColumn,repsColumn)=>({id,anchor,week,date,session,setsColumn,repsColumn,loadColumn:null,loadUnit:null,loadBasis:null,role:"main",sideBasis:"total"});
 const f=()=>({source:{sourceFingerprint:"a".repeat(64),inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[sheet([...h.map((v,i)=>c("ABCDE"[i]+"1",v)),...["2027-01-04","AM","Squat","3","5"].map((v,i)=>c("ABCDE"[i]+"2",v)),c("F1","Actual"),c("F2","0")]),sheet([c("A1","Group"),c("B2","Week 1"),c("D2","Week 2"),...["Movement","Sets","Reps","Sets","Reps"].map((v,i)=>c("ABCDE"[i]+"3",v)),...["Squat","3","5","4","6"].map((v,i)=>c("ABCDE"[i]+"4",v))],["A1:E1","B2:C2","D2:E2"]),sheet([c("A1","PRIVATE ARCHIVE")])]}},request:{mode:"review-mixed",tenant:"fixture-org",coach:"fixture-coach",sourceFingerprint:"a".repeat(64),regions:[{kind:"flat",id:"flat",sheet:0,range:[1,1,2,5],program:"fixture-individual",lineage:"fixture-flat-lineage",audience:"individual-template",reviewed:true,profile:p,fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}},{kind:"week-grid",id:"week",sheet:1,range:[1,1,4,5],program:"fixture-team",lineage:"fixture-week-lineage",audience:"group-template",reviewed:true,sectionAnchor:"A1",movementColumn:1,bands:[band("fixture-w1","B2",1,"2027-01-04","fixture-am1",2,3),band("fixture-w2","D2",2,"2027-01-11","fixture-am2",4,5)]}],excluded:[{id:"history",sheet:0,range:[1,6,2,6],reason:"history-separate",reviewed:true},{id:"archive",sheet:2,range:null,reason:"archive",reviewed:true}]}});
 const run=x=>mixedWorkbookReview(x.source,x.request,deps);
 const cases=[
 ["mixed workbook two formats three candidates",()=>{const r=run(f());return r.status==="REVIEW_REQUIRED"&&r.counts.reviewable===3&&r.regions.length===2}],
 ["original coverage retains merge issues",()=>{const r=run(f());return r.coverage.status==="HOLD"&&r.coverage.counts.mergeIssues===3&&r.mergeReview.resolved.length===3}],
 ["whole inventory accounted",()=>{const r=run(f()).coverage.counts;return r.unaccounted===0&&r.material===r.selected+r.excluded}],
 ["separate program and lineage",()=>{const r=run(f());return r.regions[0].scope.program!==r.regions[1].scope.program&&r.regions[0].scope.lineage!==r.regions[1].scope.lineage}],
 ["exact original merged source reference",()=>run(f()).regions[1].candidates[1].provenance.dose.join()==="D4,E4"],
 ["private excluded archive not disclosed",()=>!JSON.stringify(run(f())).includes("PRIVATE ARCHIVE")],
 ["missing outside selection blocks all adapters",()=>{const x=f();x.request.excluded.pop();const r=run(x);return r.status==="HOLD"&&!r.regions.length}],
 ["additional adjacent actual value blocks coverage",()=>{const x=f();x.source.inventory.sheets[0].cells.push(c("G2","0"));return run(x).coverage.counts.unaccounted===1}],
 ["merge crosses region boundary held",()=>{const x=f();x.source.inventory.sheets[1].merges.push("E4:F4");return run(x).reason==="selected merge not contained in a reviewed specialized region"}],
 ["flat merge never waived",()=>{const x=f();x.source.inventory.sheets[0].merges.push("A1:B1");return run(x).status==="HOLD"&&!run(x).regions.length}],
 ["unsupported merged body held by adapter",()=>{const x=f();x.source.inventory.sheets[1].merges.push("B4:C4");const r=run(x);return r.status==="HOLD"&&r.mergeReview.unresolvedCount===4}],
 ["unmapped populated note not waived",()=>{const x=f();x.source.inventory.sheets[1].cells.push(c("A2","note"));return run(x).regions[1].unaccounted.includes("A2")&&run(x).status==="HOLD"}],
 ["formula cell held by specialized adapter",()=>{const x=f();x.source.inventory.sheets[1].cells.find(c=>c.address==="B4").kind="formula";return run(x).status==="HOLD"}],
 ["hidden selected week column held",()=>{const x=f();x.source.inventory.sheets[1].visibility.columns=[[2,2]];return run(x).status==="HOLD"}],
 ["wrong source fingerprint held",()=>{const x=f();x.request.sourceFingerprint="b".repeat(64);return run(x).status==="HOLD"&&!run(x).coverage}],
 ["foreign coach profile held",()=>{const x=f();x.request.coach="fixture-other";return run(x).status==="HOLD"}],
 ["duplicate target program held",()=>{const x=f();x.request.regions[1].program=x.request.regions[0].program;return run(x).status==="HOLD"&&!run(x).coverage}],
 ["duplicate target lineage held",()=>{const x=f();x.request.regions[1].lineage=x.request.regions[0].lineage;return run(x).status==="HOLD"&&!run(x).coverage}],
 ["unreviewed region held",()=>{const x=f();x.request.regions[1].reviewed=false;return run(x).status==="HOLD"}],
 ["overlapping exclusion held",()=>{const x=f();x.request.excluded[0].range=[1,5,2,6];return run(x).status==="HOLD"}],
 ["no authority",()=>{const r=run(f());return r.authority==="none"&&!r.assignmentAuthorized&&!r.persistenceAuthorized&&r.regions.every(r=>!r.assignmentAuthorized&&!r.persistenceAuthorized)}],
 ["input not mutated",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return {name,pass:!!fn()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {mixedWorkbookReview,mixedWorkbookTests};
