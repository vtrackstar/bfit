// Research-only narrow organization week-grid adapter. Explicitly reviewed merged week bands.
// Supports a literal movement column and a Sets/Reps (optional Load) header per band.
// No formula evaluation, athlete inference, merged dose inheritance, persistence or assignment.
function reviewedWeekGrid(input,typedDose){
 const hold=reason=>({status:"HOLD",reason,authority:"none",candidates:[],exceptions:[],assignmentAuthorized:false,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,60}$/.test(x);
 const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const point=s=>{const m=typeof s==="string"&&/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(s);if(!m)return null;let c=0;for(const ch of m[1])c=c*26+ch.charCodeAt(0)-64;return int(+m[2],1,1048576)&&int(c,1,16384)?[+m[2],c]:null;};
 const rect=r=>Array.isArray(r)&&r.length===4&&int(r[0],1,1048576)&&int(r[1],1,16384)&&int(r[2],r[0],1048576)&&int(r[3],r[1],16384);
 const within=(p,r)=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3];
 const overlap=(a,b)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3];
 const col=n=>{let s="";while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
 const addr=(r,c)=>col(c)+r;
 const range=(v,decimal=false)=>{const n=decimal?"(?:[1-9][0-9]{0,4}(?:\\.[0-9]{1,6})?|0\\.[0-9]{1,6})":"[1-9][0-9]{0,2}";const m=new RegExp("^("+n+")(?:[-–]("+n+"))?$").exec(v);return m?[+m[1],+(m[2]??m[1])]:null;};
 const literalText=c=>c&&c.kind==="literal"&&["s","str","inlineStr"].includes(c.type)&&typeof c.value==="string"&&c.value.trim()&&!/^[\s\uFEFF\u200B\u200C\u200D]*[=+@\t\r\n]/u.test(c.value)&&!/_x[0-9a-fA-F]{4}_/.test(c.value);
 if(!exact(input,["tenant","program","sourceFingerprint","sheet","region","sectionAnchor","movementColumn","bands","reviewed"])||![input.tenant,input.program].every(id)||typeof input.sourceFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.sourceFingerprint)||input.reviewed!==true||!rect(input.region)||!point(input.sectionAnchor)||!int(input.movementColumn,input.region[1],input.region[3])||!Array.isArray(input.bands)||!input.bands.length||input.bands.length>52)return hold("explicit bounded section review required");
 const s=input.sheet,r=input.region;
 if((r[2]-r[0]+1)*(r[3]-r[1]+1)>30000||!s||s.state!=="visible"||s.visibility?.complete!==true||!Array.isArray(s.cells)||s.cells.length>200000||!Array.isArray(s.merges)||s.merges.length>5000)return hold("unsupported sheet or region");
 for(const [list,lo,hi,max] of [[s.visibility.rows,r[0],r[2],1048576],[s.visibility.columns,r[1],r[3],16384]]){
  if(!Array.isArray(list)||list.length>5000||list.some((x,i)=>!Array.isArray(x)||x.length!==2||!int(x[0],1,max)||!int(x[1],x[0],max)||(i>0&&list[i-1][1]>=x[0])||x[0]<=hi&&x[1]>=lo))return hold("hidden or uncertain selected dimensions");
 }
 const cells=new Map(),merges=new Map(),covered=new Set(),accounted=new Set();let area=0;
 for(const c of s.cells){
  if(!exact(c,["address","kind","type","value","formula"])||!point(c.address)||cells.has(c.address)||!["literal","formula","error"].includes(c.kind)||!(c.value===null||typeof c.value==="string"))return hold("invalid source cells");cells.set(c.address,c);
 }
 for(const m of s.merges){
  const a=typeof m==="string"?m.split(":"):[],p=point(a[0]),q=point(a[1]);if(a.length!==2||!p||!q||!rect([...p,...q]))return hold("invalid merge");
  const z=[...p,...q];area+=(q[0]-p[0]+1)*(q[1]-p[1]+1);if(area>200000)return hold("merge area bound");
  for(let row=p[0];row<=q[0];row++)for(let c=p[1];c<=q[1];c++){
   const k=addr(row,c);if(covered.has(k))return hold("overlapping merges");covered.add(k);
   if(k!==a[0]&&cells.has(k)&&(cells.get(k).kind!=="literal"||cells.get(k).value!==null&&cells.get(k).value!==""))return hold("populated subordinate merge cell");
  }
  merges.set(a[0],z);
 }
 const section=merges.get(input.sectionAnchor);
 if(!section||!literalText(cells.get(input.sectionAnchor))||section[0]!==r[0]||section[2]!==r[0]||section[1]!==r[1]||section[3]!==r[3])return hold("explicit full-width merged section title required");
 accounted.add(input.sectionAnchor);
 const knownMerges=new Set([input.sectionAnchor]),bandIds=new Set(),weeks=new Set(),usedCols=new Set([input.movementColumn]),daySessions=new Set(),candidates=[],exceptions=[],blankSlots=[];
 const movementHeader=addr(r[0]+2,input.movementColumn);
 if(!literalText(cells.get(movementHeader))||!["movement","exercise","drill"].includes(cells.get(movementHeader).value.trim().toLowerCase()))return hold("movement header not recognized");
 accounted.add(movementHeader);
 for(const b of input.bands){
  if(!exact(b,["id","anchor","week","date","session","role","sideBasis","setsColumn","repsColumn","loadColumn","loadUnit","loadBasis"])||!id(b.id)||bandIds.has(b.id)||!int(b.week,1,999)||weeks.has(b.week)||!date(b.date)||!id(b.session)||daySessions.has(b.date+"/"+b.session)||!["warmup","main","supplemental","cooldown","recovery"].includes(b.role)||!["total","per-side","per-leg","per-arm"].includes(b.sideBasis))return hold("invalid explicit band mapping");
  bandIds.add(b.id);weeks.add(b.week);daySessions.add(b.date+"/"+b.session);
  const m=merges.get(b.anchor),h=cells.get(b.anchor);
  if(!m||m[0]!==r[0]+1||m[2]!==m[0]||m[1]<r[1]||m[3]>r[3]||!literalText(h)||h.value.trim().toLowerCase()!=="week "+b.week)return hold("week label or merge mismatch");
  knownMerges.add(b.anchor);accounted.add(b.anchor);
  const fields=[["sets",b.setsColumn],["reps",b.repsColumn],...(b.loadColumn===null?[]:[["load",b.loadColumn]])];
  if(fields.length!==m[3]-m[1]+1||fields.some(([k,c])=>!int(c,m[1],m[3])||usedCols.has(c))||new Set(fields.map(x=>x[1])).size!==fields.length)return hold("incomplete or overlapping week column mapping");
  if(b.loadColumn===null?(b.loadUnit!==null||b.loadBasis!==null):(!["lb","kg"].includes(b.loadUnit)||!["combined","per-implement"].includes(b.loadBasis)))return hold("explicit load context required");
  for(const [field,c] of fields){
   const a=addr(r[0]+2,c),v=cells.get(a);
   if(!literalText(v)||!({sets:["sets"],reps:["reps"],load:["load","weight"]}[field].includes(v.value.trim().toLowerCase())))return hold("week field header mismatch");
   usedCols.add(c);accounted.add(a);
  }
  for(let row=r[0]+3;row<=r[2];row++){
   const nameAddr=addr(row,input.movementColumn),name=cells.get(nameAddr);
   const raw=fields.map(([field,c])=>{const a=addr(row,c),v=cells.get(a);accounted.add(a);return {field,address:a,value:v?.value??null,kind:v?.kind??"literal",type:v?.type??"n"};});
   accounted.add(nameAddr);
   const meaningful=raw.some(x=>x.kind!=="literal"||x.value!==null&&x.value!=="");
   if(!meaningful){blankSlots.push({band:b.id,row,movementPresent:!!name&&(name.kind!=="literal"||name.value!==null&&name.value!=="")});continue;}
   const get=k=>raw.find(x=>x.field===k)?.value??"";
   const problems=[];
   if(!literalText(name))problems.push("MISSING_OR_NONLITERAL_MOVEMENT");
   if(raw.some(x=>x.kind!=="literal"||!["n","s","str","inlineStr"].includes(x.type)||/_x[0-9a-fA-F]{4}_/.test(x.value??"")))problems.push("NONLITERAL_DOSE");
   const load=get("load");
   const p=typedDose({date:b.date,session:b.session,order:row-r[0]-2,role:b.role,exercise:name?.value??"",kind:"sets-reps",sets:range(get("sets")),dose:range(get("reps")),sideBasis:b.sideBasis,load:load?{range:range(load,true),unit:b.loadUnit,basis:b.loadBasis}:null,notes:""});
   if(!p)problems.push("AMBIGUOUS_OR_UNSUPPORTED_DOSE");
   const provenance={section:input.sectionAnchor,week:b.anchor,movement:nameAddr,dose:raw.map(x=>x.address)};
   if(problems.length){exceptions.push({band:b.id,row,problems,provenance,raw});continue;}
   candidates.push({id:b.id+"-row-"+row,week:b.week,band:b.id,prescription:p,provenance,reviewRequired:true});
  }
 }
 for(const [a,m] of merges)if(overlap(m,r)&&!knownMerges.has(a))return hold("unreviewed merged region intersects selection");
 const unaccounted=[];
 for(const [a,c] of cells)if(within(point(a),r)&&!accounted.has(a)&&(c.kind!=="literal"||c.value!==null&&c.value!==""))unaccounted.push(a);
 // Movement-only rows are not interpreted as a prescribed exercise, but remain visible as exceptions.
 const movementOnly=new Set(blankSlots.filter(x=>x.movementPresent).map(x=>x.row));
 for(const c of candidates)movementOnly.delete(+c.id.split("-row-").pop());
 for(const e of exceptions)movementOnly.delete(e.row);
 for(const row of movementOnly)exceptions.push({row,problems:["MOVEMENT_WITHOUT_ANY_DOSE"],provenance:{movement:addr(row,input.movementColumn)}});
 return {status:exceptions.length||unaccounted.length||!candidates.length?"HOLD":"REVIEW_REQUIRED",authority:"none",sourceFingerprint:input.sourceFingerprint,section:input.sectionAnchor,candidates,exceptions,blankSlots,unaccounted,assignmentAuthorized:false,writeAuthorized:false,persistenceAuthorized:false};
}
function reviewedWeekGridTests(typedDose){
 const c=(address,value,type="inlineStr",kind="literal")=>({address,value,type,kind,formula:kind==="formula"?"1+1":null});
 const band=(id,anchor,week,date,session,setsColumn,repsColumn,loadColumn=null)=>({id,anchor,week,date,session,setsColumn,repsColumn,loadColumn,role:"main",sideBasis:"total",loadUnit:loadColumn===null?null:"lb",loadBasis:loadColumn===null?null:"combined"});
 const f=()=>({tenant:"fixture-org",program:"fixture-sprint",sourceFingerprint:"a".repeat(64),reviewed:true,region:[1,1,5,6],sectionAnchor:"A1",movementColumn:1,bands:[band("fixture-w1","B2",1,"2027-01-04","fixture-am1",2,3),band("fixture-w2","D2",2,"2027-01-11","fixture-am2",4,5,6)],sheet:{state:"visible",visibility:{complete:true,rows:[],columns:[]},merges:["A1:F1","B2:C2","D2:F2"],cells:[c("A1","Group A"),c("B2","Week 1"),c("D2","Week 2"),c("A3","Movement"),c("B3","Sets"),c("C3","Reps"),c("D3","Sets"),c("E3","Reps"),c("F3","Load"),c("A4","Squat"),c("B4","3","n"),c("C4","5","n"),c("D4","4","n"),c("E4","6","n"),c("F4","100","n"),c("A5","Press"),c("B5","2","n"),c("C5","8","n")]}});
 const run=x=>reviewedWeekGrid(x,typedDose);
 const cases=[
 ["three prescriptions across two merged weeks",()=>{const x=run(f());return x.status==="REVIEW_REQUIRED"&&x.candidates.length===3}],
 ["week 2 load preserved",()=>run(f()).candidates[2].prescription.load.range[0]===100],
 ["blank dose not copied from earlier week",()=>run(f()).blankSlots.length===1],
 ["explicit calendar and session retained",()=>run(f()).candidates[2].prescription.date==="2027-01-11"],
 ["all source addresses retained",()=>run(f()).candidates[0].provenance.dose.join()==="B4,C4"],
 ["missing current review held",()=>run({...f(),reviewed:false}).status==="HOLD"],
 ["missing date held",()=>{const x=f();x.bands[0].date=null;return run(x).status==="HOLD"}],
 ["duplicate week held",()=>{const x=f();x.bands[1].week=1;return run(x).status==="HOLD"}],
 ["label disagreement held",()=>{const x=f();x.bands[1].week=3;return run(x).status==="HOLD"}],
 ["subordinate populated merge cell held",()=>{const x=f();x.sheet.cells.push(c("C2","PRIVATE"));return run(x).status==="HOLD"}],
 ["hidden week column held",()=>{const x=f();x.sheet.visibility.columns=[[3,3]];return run(x).status==="HOLD"}],
 ["overlapping merge held",()=>{const x=f();x.sheet.merges.push("A2:B2");return run(x).status==="HOLD"}],
 ["additional merged body held",()=>{const x=f();x.sheet.merges.push("D5:E5");return run(x).status==="HOLD"}],
 ["formula dose held even with cache",()=>{const x=f();x.sheet.cells.find(c=>c.address==="B4").kind="formula";return run(x).exceptions[0].problems.includes("NONLITERAL_DOSE")}],
 ["unknown note in region not discarded",()=>{const x=f();x.sheet.cells.push(c("A2","note"));return run(x).unaccounted.includes("A2")}],
 ["incomplete mapping held",()=>{const x=f();x.bands[1].loadColumn=null;return run(x).status==="HOLD"}],
 ["unknown load unit held",()=>{const x=f();x.bands[1].loadUnit=null;return run(x).status==="HOLD"}],
 ["movement-only row held",()=>{const x=f();x.sheet.cells=x.sheet.cells.filter(c=>!["B5","C5"].includes(c.address));return run(x).exceptions.some(e=>e.problems.includes("MOVEMENT_WITHOUT_ANY_DOSE"))}],
 ["formula movement without dose held",()=>{const x=f();x.sheet.cells=x.sheet.cells.filter(c=>!["B5","C5"].includes(c.address));const c=x.sheet.cells.find(c=>c.address==="A5");c.kind="formula";c.value=null;return run(x).exceptions.some(e=>e.problems.includes("MOVEMENT_WITHOUT_ANY_DOSE"))}],
 ["missing exercise held",()=>{const x=f();x.sheet.cells=x.sheet.cells.filter(c=>c.address!=="A4");return run(x).exceptions.length===2}],
 ["zero dose not inferred",()=>{const x=f();x.sheet.cells.find(c=>c.address==="B4").value="0";return run(x).status==="HOLD"}],
 ["duplicate address held",()=>{const x=f();x.sheet.cells.push(x.sheet.cells[0]);return run(x).status==="HOLD"}],
 ["no authority",()=>{const x=run(f());return x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized&&!x.writeAuthorized}],
 ["no input mutation",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,test])=>{try{return {name,pass:!!test()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {reviewedWeekGrid,reviewedWeekGridTests};
