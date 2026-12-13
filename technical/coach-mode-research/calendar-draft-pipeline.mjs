// Research-only weekday-grid bridge. Caller must supply independently reviewed exact visible source and date mapping. No formula execution, actual-history inference, write or assignment authority.
function calendarDraft(input,{reviewWeek,reviewManifest,compile}){
 const hold=(reason,issues=[],coverage=null)=>({status:"HOLD",reason,issues,coverage,days:[],authority:"none",assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const pos=s=>{const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(s);if(!m)throw Error("address");const c=[...m[1]].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0),r=Number(m[2]);if(r>1048576||c>16384)throw Error("address");return [r,c]};
 const validRanges=(xs,max)=>Array.isArray(xs)&&xs.length<=5000&&xs.every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isSafeInteger)&&a[0]>=1&&a[1]>=a[0]&&a[1]<=max);
 const hidden=(p,v)=>v.rows.some(([a,b])=>p[0]>=a&&p[0]<=b)||v.columns.some(([a,b])=>p[1]>=a&&p[1]<=b);
 const weekdays=["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
 try{
  if(!exact(input,["sheet","visibility","sourceFingerprint","weekStarts","scopeReviewed"])||input.scopeReviewed!==true||typeof input.sourceFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.sourceFingerprint)||!exact(input.visibility,["complete","rows","columns"])||input.visibility.complete!==true||!validRanges(input.visibility.rows,1048576)||!validRanges(input.visibility.columns,16384)||!Array.isArray(input.weekStarts)||input.weekStarts.length>366||!input.sheet||!Array.isArray(input.sheet.cells)||input.sheet.cells.length>200000||input.sheet.state!=="visible")return hold("explicit reviewed scope and visibility inventory required");
  const dates=new Map();
  for(const x of input.weekStarts){if(!exact(x,["row","monday","reviewed"])||!Number.isSafeInteger(x.row)||x.row<2||x.row>1048576||!date(x.monday)||new Date(x.monday).getUTCDay()!==1||x.reviewed!==true||dates.has(x.row))return hold("invalid or ambiguous reviewed week date");dates.set(x.row,x.monday);}
  const cells=input.sheet.cells,byAddress=new Map(cells.map(c=>[c.address,c]));
  if(byAddress.size!==cells.length)return hold("duplicate cell");
  // Independently locate the exact weekday axis to account for every nonempty weekday cell.
  const hs=new Map();for(const c of cells){const [r,k]=pos(c.address);if(r<=5&&c.kind==="literal"&&weekdays.includes(String(c.value??"").trim().toLowerCase())){if(!hs.has(r))hs.set(r,[]);hs.get(r).push(c);}}
  const axes=[...hs].filter(([r,cs])=>cs.length===7&&new Set(cs.map(c=>String(c.value).trim().toLowerCase())).size===7);
  if(axes.length!==1)return hold("complete unique seven-day axis required");
  const [hr,headers]=axes[0],colMap=new Map(headers.map(c=>[pos(c.address)[1],String(c.value).trim().toLowerCase()]));
  if(headers.some(c=>hidden(pos(c.address),input.visibility)))return hold("hidden weekday header");
  const expected=cells.filter(c=>{const [r,k]=pos(c.address);return r>hr&&colMap.has(k)&&(c.kind!=="literal"||c.value!==null&&c.value!=="")});
  if(expected.length>512)return hold("manifest region limit; no silent truncation");
  const p=reviewWeek(input.sheet);
  if(!Array.isArray(p.candidates))return hold("calendar recognition failed");
  const found=new Map(p.candidates.map(c=>[c.address,c]));
  if(found.size!==p.candidates.length||p.candidates.some(c=>!expected.some(x=>x.address===c.address)))return hold("calendar source coverage mismatch");
  const regions=[],candidates=[],issues=[],entries=[],dayMap=new Map();
  for(const c of expected){
   const xy=pos(c.address),x=found.get(c.address),id="cell-"+c.address;
   const flags=[];
   if(!x)flags.push("missing-parser-candidate");
   if(c.kind!=="literal"||typeof c.value!=="string"||!["s","str","inlineStr"].includes(c.type))flags.push("nonliteral-or-nontext");
   if(hidden(xy,input.visibility)||x?.context.some(z=>hidden(pos(z.address),input.visibility)))flags.push("hidden-source-or-context");
   // Existing weekday adapter flags cached context, missing hierarchy and merged workout scope; never remove those flags.
   if(x?.flags.some(f=>f!=="rest designation, not workout"))flags.push("layout-context-review");
   if(x?.days.length!==1||x?.days[0]!==colMap.get(xy[1]))flags.push("ambiguous-day");
   const monday=dates.get(xy[0]);let localDate=null;if(monday){const z=new Date(monday);z.setUTCDate(z.getUTCDate()+weekdays.indexOf(colMap.get(xy[1])));localDate=z.toISOString().slice(0,10);}else flags.push("missing-reviewed-date");
   const rest=typeof c.value==="string"&&/^(off|rest day|rest)$/i.test(c.value.trim());
   // Only explicitly headed workout text may go to compiler; no guessed sessions, sets, or references.
   if(!rest&&typeof c.value==="string"&&!/^(?:session\s+[1-9]\d{0,2}(?:\s*\((?:am|pm)\))?|am|pm)\s*(?::|[-–—]|\r?\n|$)/i.test(c.value.trim()))flags.push("explicit-session-mapping-required");
   regions.push({id,part:"calendar-source",range:[xy[0],xy[1],xy[0],xy[1]],visibility:flags.includes("hidden-source-or-context")?"hidden":"visible",role:"program",roleReviewed:true});
   candidates.push({id,region:id,position:xy,kind:rest?"instruction":"prescription",raw:typeof c.value==="string"?c.value:"",valueOrigin:c.kind==="literal"?"literal":c.value==null?"formula-missing":"formula-cache",criticalIssues:flags});
   if(flags.length)issues.push({address:c.address,flags,layoutFlags:x?.flags??[]});
   entries.push({id,address:c.address,date:localDate,rest,context:x?.context??[],merge:x?.merge??null,flags});
  }
  const coverage={weekdayCells:expected.length,parserCandidates:found.size,accountedCells:entries.length,heldCells:issues.length};
  if(!expected.length)return hold("empty calendar",issues,coverage);
  const m=reviewManifest({version:1,source:{fingerprint:input.sourceFingerprint,format:"xlsx",parserVersion:"calendar-draft-v1"},requestedDomains:["training"],regions,candidates});
  if(m.status!=="REVIEW_REQUIRED"||m.candidates.length!==expected.length)return hold("calendar exceptions require review; no partial draft",issues,coverage);
  const records=new Map(m.candidates.map(c=>[c.id,c.raw]));
  for(const x of entries){if(dayMap.has(x.date))return hold("multiple cells map to one date; explicit grouping required",[{address:x.address,flags:["date-collision"]}],coverage);dayMap.set(x.date,x);}
  const days=[];
  for(const [localDate,x] of [...dayMap].sort(([a],[b])=>a.localeCompare(b))){
   const raw=records.get(x.id),result=compile({dayId:"fixture-calendar-"+localDate,localDate,raw});
   if(result.status!=="candidate"||result.warnings.length||result.assignmentAuthorized!==false||result.dayType!==(x.rest?"rest":"training-candidate"))return hold("compiler review required",[{address:x.address,flags:["compiler-hold"]}],coverage);
   days.push({date:localDate,raw,compiled:result,provenance:{address:x.address,context:x.context,merge:x.merge,dateOrigin:"explicit reviewed week mapping"}});
  }
  return {status:"REVIEW_REQUIRED",authority:"none",assignmentAuthorized:false,persistenceAuthorized:false,coverage,days};
 }catch{return hold("bounded calendar extraction or compilation failed")}
}
function calendarTests(deps){
 const c=(address,value,kind="literal",type="s")=>({address,value,kind,type});
 const hdr=["Phase","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((v,i)=>c(String.fromCharCode(65+i)+"1",v));
 const base=[c("A2","Base"),c("B2","Session 1: Track\n4 x 10m flat sprint"),c("C2","Off")];
 const run=(cells=base,extra={},sheetExtra={})=>calendarDraft({sheet:{cells:[...hdr,...cells],merges:[],state:"visible",...sheetExtra},visibility:{complete:true,rows:[],columns:[]},sourceFingerprint:"a".repeat(64),weekStarts:[{row:2,monday:"2027-01-04",reviewed:true}],scopeReviewed:true,...extra},deps);
 const cases=[
 ["weekday and rest preserved",()=>{const x=run();return x.status==="REVIEW_REQUIRED"&&x.days.length===2&&x.days[1].compiled.dayType==="rest"&&x.coverage.accountedCells===2}],
 ["exact sprint semantics",()=>{const x=run().days[0].compiled.sessions[0].blocks[0].lines[0].interpretation;return x.planned.distanceM===40&&x.actual===null}],
 ["explicit multiple sessions",()=>run([c("A2","Base"),c("B2","Session 1: Track\n4 x 10m flat sprint\nSession 2: Lift\nSquat 4x5 @100 kg total")]).days[0].compiled.sessions.length===2],
 ["blank not rest",()=>run().days.length===2],
 ["missing date held",()=>run(base,{weekStarts:[]}).status==="HOLD"],
 ["non-Monday held",()=>run(base,{weekStarts:[{row:2,monday:"2027-01-05",reviewed:true}]}).status==="HOLD"],
 ["hidden workout cell held",()=>run(base,{visibility:{complete:true,rows:[],columns:[[2,2]]}}).status==="HOLD"],
 ["hidden row held",()=>run(base,{visibility:{complete:true,rows:[[2,2]],columns:[]}}).status==="HOLD"],
 ["hidden context held",()=>run(base,{visibility:{complete:true,rows:[],columns:[[1,1]]}}).status==="HOLD"],
 ["unknown visibility held",()=>run(base,{visibility:{complete:false,rows:[],columns:[]}}).status==="HOLD"],
 ["formula context held",()=>run([c("A2","Base","formula"),base[1]]).status==="HOLD"],
 ["formula without cache accounted",()=>{const x=run([c("A2","Base"),c("B2",null,"formula","n")]);return x.status==="HOLD"&&x.coverage.accountedCells===1}],
 ["merged workout no duplicate",()=>run([c("A2","Base"),base[1]],{}, {merges:["B2:C2"]}).status==="HOLD"],
 ["hidden sheet held",()=>run(base,{}, {state:"hidden"}).status==="HOLD"],
 ["unstructured title held",()=>run([c("A2","Base"),c("B2","Track day")]).status==="HOLD"],
 ["compiler ambiguity held",()=>run([c("A2","Base"),c("B2","Session 1\nSprint hard")]).status==="HOLD"],
 ["no partial draft",()=>run([...base,c("D2","Unclear")]).days.length===0],
 ["same dates across rows held",()=>run([...base,c("A3","Base"),c("B3","Off")],{weekStarts:[{row:2,monday:"2027-01-04",reviewed:true},{row:3,monday:"2027-01-04",reviewed:true}]}).status==="HOLD"],
 ["source provenance",()=>run().days[0].provenance.address==="B2"&&run().days[0].provenance.context[0].address==="A2"],
 ["no assignment",()=>!run().assignmentAuthorized&&!run().persistenceAuthorized&&run().authority==="none"],
 ["empty calendar held",()=>run([c("A2","Base")]).status==="HOLD"],
 ["scope explicit",()=>run(base,{scopeReviewed:false}).status==="HOLD"]
 ];return cases.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {calendarDraft,calendarTests};
