// Research-only document group adapter: explicitly reviewed rounds, membership, slash meaning,
// station order, rest basis, per-round reps and source-to-exercise mappings. No hidden defaults.
function documentGroupDraft(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,assignmentAuthorized:false,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const weekdays=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
 try{
 if(!exact(input,["source","scope","placement","mappings"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!Array.isArray(input.mappings)||!input.mappings.length||input.mappings.length>320||approval===null)return hold("explicit source review and mapping required");
 const p=input.placement;
 if(!exact(p,["row","column","heading","date","session","order","role","traversal","restBasis"])||![p.row,p.column,p.heading].every(x=>int(x,1,10000))||!["round-major","station-major"].includes(p.traversal)||!["station","round","unknown"].includes(p.restBasis)||typeof p.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date)return hold("invalid placement");
 const d=deps.documentDetailReview(input.source,deps.weekdayDocumentReview),q=deps.documentDecisionReview(input.source,approval,deps);
 if(d.status!=="REVIEW_REQUIRED"||q.status!=="REVIEW_REQUIRED")return hold("fresh source review held");
 const a=new Map(q.decisions.map(a=>[a.id,a.value])),prefix=p.row+"-"+p.column,lines=d.lines.filter(l=>l.location.row===p.row&&l.location.column===p.column),heading=lines.find(l=>l.location.line===p.heading&&l.kind==="group-heading");
 if(!heading||heading.weekdays.length!==1||weekdays[new Date(p.date).getUTCDay()]!==heading.weekdays[0])return hold("single weekday heading required");
 const group=a.get("groups-"+prefix)?.find(g=>g.heading===p.heading);
 if(!group||group.retainInstruction||a.get("tokens-"+prefix)!=="confirm")return hold("group membership and tokens unresolved");
 // Preserve any unselected nearby lines; no group boundary inferred. Rest placement is explicit.
 if(group.restSeconds===null?p.restBasis!=="unknown":p.restBasis==="unknown")return hold("rest basis mismatch");
 const mappings=new Map(),optionIds=new Set();
 for(const m of input.mappings){
  if(!exact(m,["line","fragment","station","option","exercise","rounding"])||!int(m.line,1,10000)||!int(m.fragment,1,8)||![m.station,m.option,m.exercise].every(id)||optionIds.has(m.option)||mappings.has(m.line+"-"+m.fragment))return hold("invalid source mapping");
  optionIds.add(m.option);mappings.set(m.line+"-"+m.fragment,m);
 }
 const stations=[],stationIds=new Set(),links=[],used=new Set();
 for(const n of group.members){
  const l=lines.find(l=>l.location.line===n);
  if(!l||!l.fragments.length||l.fragments.length>8)return hold("unsupported group member");
  const slash=l.fragments.length===1?"sequential":a.get("slash-"+prefix+"-"+n);
  if(!["sequential","alternatives"].includes(slash))return hold("nested or unresolved slash semantics");
  let alternativeStation=null;
  for(let i=0;i<l.fragments.length;i++){
   const f=l.fragments[i].proposal,k=n+"-"+(i+1),question=prefix+"-"+k,m=mappings.get(k);
   if(!m||f.kind!=="reps-without-sets"||a.get("dose-"+question)!=="per-round")return hold("explicit per-round repetition count required");
   const side=f.side??a.get("side-"+question);
   if(!side)return hold("side basis unresolved");
   let load=null;
   if(f.load){
    const basis=a.get("load-"+question);
    if(!basis||basis==="retain-instruction"||f.load.kind==="unresolved")return hold("load unresolved");
    if(f.load.kind==="mass"){
     if(m.rounding!==null)return hold("mass does not use relative rounding");
     load={kind:"mass",value:f.load.value,unit:f.load.unit,basis};
    }else{
     if(f.load.kind==="percent"&&basis==="bodyweight")return hold("bodyweight percentage meaning unresolved");
     load={kind:f.load.kind,value:f.load.value,basis,rounding:m.rounding};
    }
   }else if(m.rounding!==null)return hold("unexpected rounding");
   const opt={id:m.option,exercise:m.exercise,label:f.exercise,kind:"reps",amount:f.reps,sideBasis:side,load,notes:""};
   if(slash==="alternatives"&&alternativeStation){
    if(alternativeStation.id!==m.station)return hold("alternatives must share one station");
    alternativeStation.options.push(opt);
   }else{
    if(stationIds.has(m.station))return hold("station identity reused");
    stationIds.add(m.station);const s={id:m.station,options:[opt]};stations.push(s);
    if(slash==="alternatives")alternativeStation=s;
   }
   used.add(k);links.push({station:m.station,option:m.option,row:p.row,column:p.column,line:n,fragment:i+1,sourceStart:l.location.start+l.fragments[i].offset,raw:l.fragments[i].raw});
  }
 }
 if(used.size!==mappings.size)return hold("unused source mapping");
 const prescription=deps.coachBlockDose({date:p.date,session:p.session,order:p.order,role:p.role,kind:"coach-block",dose:{mode:"circuit",rounds:group.rounds,traversal:p.traversal,stationRestSeconds:p.restBasis==="station"?group.restSeconds:null,roundRestSeconds:p.restBasis==="round"?group.restSeconds:null,stations}});
 if(!prescription)return hold("unsupported structured group");
 return {status:"REVIEW_REQUIRED",authority:"none",scope:{...input.scope},draft:prescription,links,heading:{raw:heading.raw,start:heading.location.start,end:heading.location.end},unselectedMaterialLines:d.counts.material-group.members.length-1,remainingDecisions:q.remaining.length,wholeProgramReady:false,executionAuthorized:false,assignmentAuthorized:false,writeAuthorized:false,actualHistoryChanged:false};
 }catch{return hold("invalid group review");}
}
function documentGroupTests(deps){
 const fixture=(body)=>({table:{number:1,rows:2,columns:2,cells:["D","Monday","",body].map((text,i)=>({row:Math.floor(i/2)+1,column:i%2+1,text,start:i*2000,end:i*2000+text.length}))},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:["monday"],reviewed:true}],rowRoles:[{row:2,role:"training-detail",reviewed:true}]});
 const f=()=>({source:fixture("Circuit (3 rounds)\nRow x8 / Press x6 @ 70%"),scope:{tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-link"},placement:{row:2,column:2,heading:1,date:"2027-01-04",session:"fixture-am",order:1,role:"main",traversal:"round-major",restBasis:"unknown"},mappings:[{line:2,fragment:1,station:"fixture-s1",option:"fixture-o1",exercise:"fixture-row",rounding:null},{line:2,fragment:2,station:"fixture-s2",option:"fixture-o2",exercise:"fixture-press",rounding:{mode:"none",increment:null,unit:"kg"}}]});
 const choices=()=>[{id:"groups-2-2",value:[{heading:1,members:[2],rounds:3,restSeconds:null}]},{id:"tokens-2-2",value:"confirm"},{id:"slash-2-2-2",value:"sequential"},{id:"side-2-2-2-1",value:"total"},{id:"side-2-2-2-2",value:"total"},{id:"dose-2-2-2-1",value:"per-round"},{id:"dose-2-2-2-2",value:"per-round"},{id:"load-2-2-2-2",value:"one-rep-max"}];
 const run=(x,decisions=choices())=>documentGroupDraft(x,{challenge:deps.documentDecisionReview(x.source,null,deps).challenge,decisions},deps);
 const change=(key,value)=>choices().map(x=>x.id===key?{...x,value}:x);
 const tests=[
 ["reviewed circuit retains rounds and source options",()=>{const r=run(f());return r.draft.dose.rounds===3&&r.draft.dose.stations.length===2&&r.links.length===2}],
 ["relative formula retained without private benchmark",()=>run(f()).draft.dose.stations[1].options[0].load.value===70],
 ["unknown rest remains unknown",()=>run(f()).draft.dose.stationRestSeconds===null&&run(f()).draft.dose.roundRestSeconds===null],
 ["explicit rest placement",()=>{const x=f();x.placement.restBasis="round";return run(x,change("groups-2-2",[{heading:1,members:[2],rounds:3,restSeconds:90}])).draft.dose.roundRestSeconds===90}],
 ["alternatives one station",()=>{const x=f();x.mappings[1].station=x.mappings[0].station;const r=run(x,change("slash-2-2-2","alternatives"));return r.draft.dose.stations.length===1&&r.draft.dose.stations[0].options.length===2}],
 ["nested superset held",()=>run(f(),change("slash-2-2-2","superset")).status==="HOLD"],
 ["per-set count not treated as per round",()=>run(f(),change("dose-2-2-2-1","per-set")).status==="HOLD"],
 ["missing side held",()=>run(f(),choices().filter(x=>x.id!=="side-2-2-2-1")).status==="HOLD"],
 ["wrong weekday held",()=>{const x=f();x.placement.date="2027-01-05";return run(x).status==="HOLD"}],
 ["unused mapping held",()=>{const x=f();x.mappings.push({...x.mappings[0],line:3,option:"fixture-extra"});return run(x).status==="HOLD"}],
 ["rest scope not guessed",()=>run(f(),change("groups-2-2",[{heading:1,members:[2],rounds:3,restSeconds:90}])).status==="HOLD"],
 ["source links reconstruct fragment",()=>run(f()).links[1].raw.trim()==="Press x6 @ 70%"],
 ["remaining material retained outside partial draft",()=>{const x=f();x.source=fixture("Circuit (3 rounds)\nRow x8 / Press x6 @ 70%\nOther text");return run(x).unselectedMaterialLines===1}],
 ["no authority or execution",()=>{const r=run(f());return !r.wholeProgramReady&&!r.executionAuthorized&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {documentGroupDraft,documentGroupTests};
