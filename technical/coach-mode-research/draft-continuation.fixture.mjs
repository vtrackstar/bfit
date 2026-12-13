// Fictional continuation rehearsal: exact existing compiler/authoring + structured import candidate. Not an authoritative importer, persistence or assignment path.
function continuationTests({createAuthor,structuredDraft,previewImport,reviewManifest,compile}){
 const header="id,date,session,exercise,sets,reps,metric,target,target unit";
 const source=header+"\na,2027-01-04,Session 1,Squat,4,5,load,100,kg\nb,2027-01-06,Session 1,Bench press,3,8,load,60,kg";
 const candidate=structuredDraft({text:source,sourceFingerprint:"a".repeat(64),delimiter:",",basis:"total",basisReviewed:true},{previewImport,reviewManifest,compile});
 const plan={id:"fixture-continuation",label:"Partial fictional plan",mode:"cycle",start:"2027-01-04",end:"2027-01-17",cycles:[{id:"fixture-week-one",label:"Week 1",kind:"week",start:"2027-01-04",end:"2027-01-10"},{id:"fixture-week-two",label:"Week 2",kind:"week",start:"2027-01-11",end:"2027-01-17"}]};
 const make=()=>{
  if(candidate.status!=="REVIEW_REQUIRED"||candidate.days.length!==2||candidate.authority!=="none")throw Error("import candidate invalid");
  const a=createAuthor();if(!a.setup(plan).ok)throw Error("setup");
  for(const d of candidate.days)if(!a.save({localDate:d.date,raw:d.raw,expectedVersion:a.view().version}).ok)throw Error("save");
  return a;
 };
 const save=(a,date,raw)=>a.save({localDate:date,raw,expectedVersion:a.view().version});
 const review=(a,date)=>{const p=a.preview(date);return a.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw:p.raw,confirmed:true})};
 const cases=[
 ["imported two days preserved exactly",()=>{const a=make();return candidate.days.every(d=>a.preview(d.date).raw===d.raw)&&a.view().days.length===2}],
 ["missing day stays unplanned",()=>make().preview("2027-01-05").status==="unplanned"],
 ["future unfilled week stays unplanned",()=>make().preview("2027-01-11").status==="unplanned"],
 ["add a new workout in existing horizon",()=>{const a=make();return save(a,"2027-01-11","Session 1: Track\n4 x 10m flat sprint").ok&&a.preview("2027-01-11").candidate.status==="candidate"}],
 ["rest explicit not guessed",()=>{const a=make();return save(a,"2027-01-05","off").ok&&a.preview("2027-01-05").candidate.dayType==="rest"}],
 ["incomplete authored day retained but unreviewable",()=>{const a=make();return save(a,"2027-01-07","Session 1: Track\nSprint hard").ok&&a.preview("2027-01-07").candidate.status==="review"&&!review(a,"2027-01-07").ok}],
 ["resolve incomplete day with deliberate edit",()=>{const a=make();save(a,"2027-01-07","Session 1: Track\nSprint hard");return save(a,"2027-01-07","Session 1: Track\n4 x 10m flat sprint").ok&&review(a,"2027-01-07").ok}],
 ["edit invalidates prior interpretation review",()=>{const a=make();if(!review(a,"2027-01-04").ok)return false;const old=a.preview("2027-01-04");save(a,"2027-01-04","Session 1\nSquat 4x5 @105 kg total");const n=a.preview("2027-01-04");return !n.review&&n.dayId===old.dayId&&n.dayRevision===old.dayRevision+1}],
 ["copy to future does not copy review",()=>{const a=make();review(a,"2027-01-04");return a.copyDays({sourceDates:["2027-01-04"],offsetDays:7,expectedVersion:a.view().version}).ok&&!a.preview("2027-01-11").review&&a.preview("2027-01-11").dayId!==a.preview("2027-01-04").dayId}],
 ["copy cannot overwrite imported date",()=>{const a=make();return !a.copyDays({sourceDates:["2027-01-04"],offsetDays:2,expectedVersion:a.view().version}).ok&&a.preview("2027-01-06").raw===candidate.days[1].raw}],
 ["stale edit denied",()=>{const a=make();return !a.save({localDate:"2027-01-11",raw:"off",expectedVersion:1}).ok}],
 ["outside original planning horizon denied",()=>!save(make(),"2027-01-18","off").ok],
 ["source candidate immutable during edits",()=>{const a=make();const before=JSON.stringify(candidate);save(a,"2027-01-04","off");return JSON.stringify(candidate)===before}],
 ["no invented actuals or assignment",()=>{const a=make();return a.preview("2027-01-04").candidate.sessions.every(s=>s.actual===null)&&!a.view().assignmentAuthorized&&!a.view().persisted}]
 ];
 return cases.map(([name,f])=>{try{return {name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {continuationTests};
