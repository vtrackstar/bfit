// Research-only pure extension proposal and pinned authoring patch rehearsal. Not deployed or a separate writer; exact pin required by caller.
function proposeExtension(current,request){
 const reject=reason=>({ok:false,reason,authority:"none"});
 const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,50}$/.test(x);
 const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=120;
 if(!exact(current,["plan","version"])||!exact(current.plan,["id","label","mode","start","end","cycles"])||!Number.isSafeInteger(current.version)||current.version<1||current.version>=Number.MAX_SAFE_INTEGER||!exact(request,["expectedVersion","end","cycles","confirmed"])||request.expectedVersion!==current.version||request.confirmed!==true)return reject("review current draft version and confirm extension");
 const p=current.plan;
 if(!id(p.id)||!label(p.label)||!["season","cycle"].includes(p.mode)||!date(p.start)||!date(p.end)||p.start>p.end||!date(request.end)||request.end<=p.end||(Date.parse(request.end)-Date.parse(p.start))/86400000>=366||!Array.isArray(p.cycles)||!Array.isArray(request.cycles)||p.cycles.length+request.cycles.length>100)return reject("invalid dates or bounded draft horizon");
 const seen=new Set(),cycles=[];
 for(const [isNew,items] of [[false,p.cycles],[true,request.cycles]]){
  for(const c of items){
   if(!exact(c,["id","label","start","end","kind"])||!id(c.id)||seen.has(c.id)||!label(c.label)||!["week","microcycle"].includes(c.kind)||!date(c.start)||!date(c.end)||c.start>c.end||c.start<p.start||c.end>(isNew?request.end:p.end)||(isNew&&c.start<=p.end)||cycles.some(x=>c.start<=x.end&&x.start<=c.end))return reject("new blocks must be distinct and entirely beyond old horizon");
   seen.add(c.id);cycles.push({...c});
  }
 }
 return {ok:true,authority:"none",previousEnd:p.end,plan:{...p,end:request.end,cycles:cycles.sort((x,y)=>x.start.localeCompare(y.start))},version:current.version+1,assignmentAuthorized:false,persistenceAuthorized:false};
}
function researchAuthoringPatch(source){
 const start=" function view(){",end=" return {setup,save,copyDays,preview,review,view};";
 if(source.split(start).length!==2||source.split(end).length!==2)throw Error("unexpected authoring source");
 return source.replace(start,` function extend(request){const next=proposeExtension({plan,version},request);if(!next.ok)return deny(next.reason);plan=next.plan;version=next.version;return {ok:true,version,assignmentAuthorized:false};}\n${start}`).replace(end," return {setup,save,copyDays,preview,review,view,extend};");
}
function extensionTests(create){
 const plan={id:"fixture-plan",label:"Fictional",mode:"cycle",start:"2027-01-04",end:"2027-01-10",cycles:[{id:"fixture-week1",label:"Week 1",start:"2027-01-04",end:"2027-01-10",kind:"week"}]};
 const raw="Session 1\nSquat 4x5 @100 kg total";
 const make=()=>{const a=create();if(!a.setup(plan).ok||!a.save({localDate:"2027-01-04",raw,expectedVersion:1}).ok)throw Error("setup");return a;};
 const newCycle={id:"fixture-week2",label:"Week 2",start:"2027-01-11",end:"2027-01-17",kind:"week"};
 const extend=(a,extra={})=>a.extend({expectedVersion:a.view().version,end:"2027-01-17",cycles:[newCycle],confirmed:true,...extra});
 const cases=[
 ["extend existing horizon",()=>{const a=make();return extend(a).ok&&a.view().plan.end==="2027-01-17"&&a.view().plan.cycles.length===2}],
 ["new dates unplanned",()=>{const a=make();extend(a);return a.preview("2027-01-11").status==="unplanned"}],
 ["write new day with same authoring authority",()=>{const a=make();extend(a);return a.save({localDate:"2027-01-11",raw,expectedVersion:a.view().version}).ok}],
 ["prior day id revision and raw preserved",()=>{const a=make(),p=a.preview("2027-01-04");extend(a);const q=a.preview("2027-01-04");return p.dayId===q.dayId&&p.dayRevision===q.dayRevision&&p.raw===q.raw}],
 ["previous interpretation receipt preserved but not new review",()=>{const a=make(),p=a.preview("2027-01-04");if(!a.review({localDate:p.localDate,expectedVersion:p.version,dayRevision:p.dayRevision,raw:p.raw,confirmed:true}).ok)return false;const old=a.preview(p.localDate).review;extend(a);return JSON.stringify(old)===JSON.stringify(a.preview(p.localDate).review)&&a.preview("2027-01-11").status==="unplanned"}],
 ["stale version rejected unchanged",()=>{const a=make(),p=JSON.stringify(a.view());return !extend(a,{expectedVersion:1}).ok&&JSON.stringify(a.view())===p}],
 ["confirmation required",()=>!extend(make(),{confirmed:false}).ok],
 ["no shortening",()=>!extend(make(),{end:"2027-01-09",cycles:[]}).ok],
 ["overlap old horizon denied",()=>!extend(make(),{cycles:[{...newCycle,start:"2027-01-10"}]}).ok],
 ["duplicate old cycle id denied",()=>!extend(make(),{cycles:[{...newCycle,id:"fixture-week1"}]}).ok],
 ["overlapping new cycles denied",()=>!extend(make(),{cycles:[newCycle,{...newCycle,id:"fixture-week3"}]}).ok],
 ["unplanned gap allowed",()=>{const a=make();return extend(a,{end:"2027-01-24",cycles:[]}).ok&&a.preview("2027-01-21").status==="unplanned"}],
 ["bounded horizon denied",()=>!extend(make(),{end:"2028-02-01",cycles:[]}).ok],
 ["copy to extended week",()=>{const a=make();extend(a);return a.copyDays({sourceDates:["2027-01-04"],offsetDays:7,expectedVersion:a.view().version}).ok&&a.preview("2027-01-11").raw===raw}],
 ["no assignment authority",()=>{const a=make(),r=extend(a);return !r.assignmentAuthorized&&!a.view().assignmentAuthorized&&!a.view().persisted}],
 ["invalid new date",()=>!extend(make(),{end:"2027-02-30",cycles:[]}).ok]
 ];return cases.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {proposeExtension,researchAuthoringPatch,extensionTests};
