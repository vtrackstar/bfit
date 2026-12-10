// In-memory fictional draft authoring, no assignment or persistence.
import {compile,summarize} from "./multisession-day.fixture.mjs";
function createAuthoring(compile,summarize){
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,50}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=120;
 const deny=message=>({ok:false,message,assignmentAuthorized:false});
 let plan=null,seq=0,version=0;const days=new Map(),reviews=new Map(),history=[];
 function setup(input){
  if(plan||!exact(input,["id","label","mode","start","end","cycles"])||!id(input.id)||!label(input.label)||!["cycle","season"].includes(input.mode)||!date(input.start)||!date(input.end)||input.start>input.end||!Array.isArray(input.cycles)||input.cycles.length>100)return deny("Review program dates and labels.");
  const seen=new Set(),cycles=[];
  for(const c of input.cycles){
   if(!exact(c,["id","label","start","end","kind"])||!id(c.id)||seen.has(c.id)||!label(c.label)||!date(c.start)||!date(c.end)||c.start>c.end||c.start<input.start||c.end>input.end||!["microcycle","week"].includes(c.kind)||cycles.some(p=>c.start<=p.end&&p.start<=c.end))return deny("Choose distinct, nonoverlapping planning blocks.");
   seen.add(c.id);cycles.push(copy(c));
  }
  plan={...copy(input),cycles:cycles.sort((a,b)=>a.start.localeCompare(b.start))};version=1;return {ok:true,version};
 }
 const inPlan=d=>plan&&date(d)&&d>=plan.start&&d<=plan.end;
 function save({localDate,raw,expectedVersion}={}){
  if(!inPlan(localDate)||typeof raw!=="string"||raw.length>16000||raw.split(/\r?\n/).length>200||expectedVersion!==version)return deny("Review the date, text or latest draft.");
  const old=days.get(localDate);if(old?.raw===raw)return {ok:true,version,unchanged:true};
  if(!old&&days.size>=366)return deny("Sample day limit reached.");
  const dayId=old?.id??`fixture-d-${++seq}`;
  const candidate=compile({dayId,localDate,raw});
  history.push({version:version+1,dayId,previous:old?copy(old):null});
  days.set(localDate,{id:dayId,localDate,raw,revision:(old?.revision??0)+1});
  reviews.delete(dayId);version++;
  return {ok:true,version,dayId,needsReview:candidate.status==="review",assignmentAuthorized:false};
 }
 function copyDays({sourceDates,offsetDays,expectedVersion}={}){
  if(!plan||expectedVersion!==version||!Array.isArray(sourceDates)||!sourceDates.length||sourceDates.length>31||new Set(sourceDates).size!==sourceDates.length||!Number.isSafeInteger(offsetDays)||offsetDays===0||Math.abs(offsetDays)>366)return deny("Select distinct days and a valid destination.");
  const items=[];
  for(const source of sourceDates){
   const d=days.get(source);if(!d)return deny("Choose a saved draft day.");
   const target=new Date(Date.parse(source)+offsetDays*86400000).toISOString().slice(0,10);
   if(!inPlan(target)||days.has(target))return deny("Copy would overwrite an existing draft or leave the program.");
   items.push({target,raw:d.raw});
  }
  if(days.size+items.length>366)return deny("Sample day limit reached.");
  // Preflight all destinations; raw text only, no reviews or previous results copied.
  for(const {target,raw} of items){const dayId=`fixture-d-${++seq}`;days.set(target,{id:dayId,localDate:target,raw,revision:1});history.push({version:version+1,dayId,previous:null});}
  version++;return {ok:true,version,copied:items.length,assignmentAuthorized:false};
 }
 function preview(localDate){
  if(!inPlan(localDate))return deny("Choose a date in this program.");
  const d=days.get(localDate);if(!d)return {ok:true,localDate,raw:"",saved:false,status:"unplanned",version,assignmentAuthorized:false};
  const candidate=compile({dayId:d.id,localDate,raw:d.raw}),totals=candidate.dayId?summarize(candidate):null;
  return copy({ok:true,saved:true,version,dayRevision:d.revision,dayId:d.id,localDate,raw:d.raw,candidate,totals,review:reviews.get(d.id)??null,assignmentAuthorized:false});
 }
 function review({localDate,expectedVersion,dayRevision,raw,confirmed,resolutions=[]}={}){
  const p=preview(localDate);
  if(!p.ok||!p.saved||expectedVersion!==version||dayRevision!==p.dayRevision||raw!==p.raw||confirmed!==true||!Array.isArray(resolutions)||resolutions.length>200)return deny("Resolve the flagged lines and review the current draft.");
  const source=p.raw.split(/\r?\n/),derived=source.slice(),seen=new Set();
  const lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
  for(const r of resolutions){
   if(!exact(r,["line","choice"])||!Number.isSafeInteger(r.line)||seen.has(r.line))return deny("Review each line once.");
   const l=lines.find(x=>x.sourceLine===r.line),q=l?.interpretation;
   if(!q||q.status!=="review"||q.warnings.length!==1)return deny("Unsupported review resolution.");
   const w=q.warnings[0];
   if(q.kind==="loaded-repetitions"&&w==="confirm exercise identity and rep basis"&&r.choice==="total")derived[r.line-1]=source[r.line-1].trim()+" total";
   else if(q.kind==="running-interval"&&w==="confirm whether final recovery is included"&&["include","omit"].includes(r.choice))derived[r.line-1]=source[r.line-1].trim()+"; "+r.choice+" final recovery";
   else if(q.kind==="isometric"&&q.context.basis==="total"&&w==="intensity reference unspecified"&&r.choice==="mvc")derived[r.line-1]=source[r.line-1].trim()+" MVC";
   else return deny("Unsupported review resolution.");
   seen.add(r.line);
  }
  const candidate=compile({dayId:p.dayId,localDate,raw:derived.join("\n")});
  if(candidate.status!=="candidate"||summarize(candidate).status!=="draft-projection")return deny("Resolve all flagged lines before reviewing.");
  const receipt={dayId:p.dayId,dayRevision,raw,resolutions:copy(resolutions),candidate,reviewedVersion:version,kind:"fixture-interpretation-reviewed",assignmentAuthorized:false};
  reviews.set(p.dayId,receipt);return {ok:true,review:copy(receipt),assignmentAuthorized:false};
 }
 function view(){return copy({plan,version,days:[...days.values()].sort((a,b)=>a.localDate.localeCompare(b.localDate)).map(d=>({id:d.id,date:d.localDate,revision:d.revision,reviewed:reviews.has(d.id),dayType:compile({dayId:d.id,localDate:d.localDate,raw:d.raw}).dayType??"review"})),historyCount:history.length,sample:true,persisted:false,assignmentAuthorized:false});}
 return {setup,save,copyDays,preview,review,view};
}
export const createAuthor=()=>createAuthoring(compile,summarize);
function tests(create,compile,summarize){
 const m=create(compile,summarize),plan={id:"fixture-plan",label:"Preparation",mode:"cycle",start:"2027-01-01",end:"2027-02-01",cycles:[{id:"fixture-m1",label:"Microcycle 1",kind:"microcycle",start:"2027-01-01",end:"2027-01-10"},{id:"fixture-m2",label:"Microcycle 2",kind:"microcycle",start:"2027-01-11",end:"2027-01-20"}]};
 let n=0;const ok=x=>{if(!x)throw Error("authoring "+n);n++;};
 ok(!create(compile,summarize).setup({...plan,cycles:[...plan.cycles,{...plan.cycles[0],id:"fixture-overlap"}]}).ok);
 ok(m.setup(plan).ok);ok(m.view().plan.cycles[0].end==="2027-01-10");ok(!m.setup(plan).ok);
 const raw="Session 1: Track\n4 x 10m hill sprint\n4 x 10m sled sprint\nSession 2: Strength\n3x30s ISO total @70% MVC";
 const save=(localDate,raw,expectedVersion=m.view().version)=>m.save({localDate,raw,expectedVersion});
 ok(save("2027-01-02",raw).ok);let p=m.preview("2027-01-02");ok(p.raw===raw&&p.candidate.sessions.length===2);ok(p.totals.metrics.filter(x=>x.metric==="distanceM").length===2);
 const rev=()=>m.review({localDate:p.localDate,expectedVersion:p.version,dayRevision:p.dayRevision,raw:p.raw,confirmed:true});
 ok(rev().ok);ok(m.preview(p.localDate).review.kind==="fixture-interpretation-reviewed");ok(!m.preview(p.localDate).review.assignmentAuthorized);
 ok(!save("2027-01-03","off",1).ok);ok(save("2027-01-03","off").ok);ok(m.preview("2027-01-03").candidate.dayType==="rest");ok(m.preview("2027-01-04").status==="unplanned");
 ok(!rev().ok);ok(save("2027-01-02",raw+"\n5 x 200m @75%").ok);ok(!m.preview(p.localDate).review);ok(m.preview(p.localDate).dayId===p.dayId);p=m.preview(p.localDate);ok(!rev().ok);
 const oldVersion=m.view().version;ok(!m.copyDays({sourceDates:["2027-01-02","2027-01-03"],offsetDays:1,expectedVersion:oldVersion}).ok);ok(m.view().version===oldVersion);
 ok(m.copyDays({sourceDates:["2027-01-02","2027-01-03"],offsetDays:10,expectedVersion:oldVersion}).ok);const cp=m.preview("2027-01-12");ok(cp.raw===p.raw&&cp.dayId!==p.dayId&&cp.review===null);ok(m.preview("2027-01-13").candidate.dayType==="rest");ok(!m.copyDays({sourceDates:["2027-01-02"],offsetDays:50,expectedVersion:m.view().version}).ok);
 ok(save("2027-01-02",raw).ok);p=m.preview(p.localDate);ok(rev().ok);const r=m.view().version;ok(save(p.localDate,raw).unchanged&&m.view().version===r);ok(m.preview(p.localDate).review!==null);
 p.raw="mutated";ok(m.preview(p.localDate).raw===raw);ok(!m.view().assignmentAuthorized);ok(!m.view().persisted);
 const school=create(compile,summarize);ok(school.setup({...plan,mode:"season",cycles:[]}).ok);ok(school.save({localDate:"2027-01-03",raw:"Session 1\nCircuit A: 3 rounds\nPush-up x 8 per round\nEnd circuit",expectedVersion:1}).ok);ok(school.preview("2027-01-03").candidate.status==="review");
 return n;
}
export const runSyntheticTests=()=>tests(createAuthoring,compile,summarize);
