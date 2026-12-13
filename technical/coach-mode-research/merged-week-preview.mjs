// Isolated research. Explicit merge provenance and conservative prescription candidates; no persistence or publish authority.
function reviewWeek(sheet){
 const limit=200000; if(!sheet||!Array.isArray(sheet.cells)||sheet.cells.length>limit||!Array.isArray(sheet.merges)||sheet.merges.length>5000)throw Error("bounded sheet required");
 const dayNames=["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
 const colNum=s=>[...s].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
 const colName=n=>{let s="";for(;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
 const address=s=>{const m=/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(s);if(!m)throw Error("address");const c=colNum(m[1]),r=Number(m[2]);if(c>16384||r>1048576)throw Error("address bound");return [c,r]};
 const cells=new Map(), rows=new Map(), merges=[];
 for(const cell of sheet.cells){const [c,r]=address(cell.address);if(cells.has(cell.address))throw Error("duplicate cell");cells.set(cell.address,cell);if(!rows.has(r))rows.set(r,new Map());rows.get(r).set(c,cell)}
 let area=0;const coverage=new Map();
 for(const raw of sheet.merges){const parts=raw.split(":");if(parts.length!==2)throw Error("merge range");const [a,b]=parts.map(address);if(a[0]>b[0]||a[1]>b[1])throw Error("merge order");area+=(b[0]-a[0]+1)*(b[1]-a[1]+1);if(area>limit)throw Error("merge coverage bound");const m={raw,a,b,anchor:parts[0]};merges.push(m);for(let c=a[0];c<=b[0];c++)for(let r=a[1];r<=b[1];r++){const key=colName(c)+r;if(coverage.has(key))throw Error("overlap");if(key!==m.anchor&&cells.has(key)&&cells.get(key).value!==null&&cells.get(key).value!=="")throw Error("merge subordinate value");coverage.set(key,m)}}
 const value=c=>c?.kind==="literal"?String(c.value??"").trim().toLowerCase():"";
 const headers=[];
 for(const [r,cs] of rows){if(r>5)continue;const ds=[...cs].filter(([_,c])=>dayNames.includes(value(c)));if(ds.length>=5&&new Set(ds.map(([_,c])=>value(c))).size===ds.length)headers.push({r,ds})}
 if(headers.length!==1)return {authority:"none",disposition:"HOLD",reason:"weekday header absent or ambiguous",candidates:[]};
 const {r:h,ds}=headers[0],dayCols=new Map(ds.map(([c,x])=>[c,value(x)])), first=Math.min(...dayCols.keys());
 const ctxColumns=[...rows.get(h)].filter(([c,x])=>c<first&&value(x)).map(([c,x])=>[c,x.value]);
 const implicitLabel=ctxColumns.length===0&&first>1?first-1:null;
 const issues=[],candidates=[];
 for(const [r,cs] of [...rows].sort((a,b)=>a[0]-b[0])){if(r<=h)continue;
  for(const [c,x] of cs){if(!dayCols.has(c)||x.value===null||x.value==="")continue;
   const m=coverage.get(x.address);const days=m?[...dayCols].filter(([j])=>j>=m.a[0]&&j<=m.b[0]).map(([_,d])=>d):[dayCols.get(c)];
   const ctx=[];for(const [j,label] of [...ctxColumns,...(implicitLabel===null?[]:[[implicitLabel,"row label"]])]){const target=colName(j)+r,merge=coverage.get(target),cell=cells.get(merge?.anchor??target);if(cell&&cell.value!==null&&cell.value!=="")ctx.push({label,address:cell.address,kind:cell.kind,value:cell.value,inherited:cell.address!==target,merge:merge?.raw??null});}
   const flags=[];if(sheet.state!=="visible")flags.push("hidden sheet");if(x.kind!=="literal"||!["s","inlineStr","str"].includes(x.type))flags.push("nonliteral or nontext");
   if(m&&(m.a[0]!==m.b[0]||m.a[1]!==m.b[1]))flags.push("merged workout scope requires coach review");
   if(ctx.some(v=>v.kind!=="literal"))flags.push("formula or nonliteral context");
   if(ctxColumns.some(([_,label])=>!ctx.some(x=>x.label===label)))flags.push("missing explicit context");
   if(/^(off|rest day|recovery day)$/i.test(String(x.value).trim()))flags.push("rest designation, not workout");
   if(flags.length)issues.push({address:x.address,flags});
   candidates.push({address:x.address,days,raw:x.value,context:ctx,merge:m?.raw??null,flags,reviewRequired:true});
  }
 }
 return {authority:"none",disposition:issues.length?"HOLD":"REVIEW_REQUIRED",candidates,issues};
}
function reviewPrescription(raw){
 if(typeof raw!=="string"||raw.length>8192)throw Error("bounded text required");
 const items=[],issues=[];
 const unitMap={m:"m",yd:"yd",sec:"s",s:"s",min:"min",reps:"reps"};
 for(const [i,line] of raw.split(/\r?\n/).entries()){
  const text=line.replace(/^\s*[•*-]\s+/,"").trim();if(!text||text==="*")continue;
  const flags=[];
  if(/\b(?:or|either|as needed|by feel|adjust|choice)\b/i.test(text)||text.includes("/"))flags.push("alternative or unspecified context");
  if(/\b(?:circuit|ladder|superset|rounds?|stations?|laps?)\b/i.test(text)||/\d\s*x\s*\(/i.test(text))flags.push("group or nested prescription");
  if(/(?:\d\s*x\s*\d[^\n]*,\s*\d\s*x\s*\d)/i.test(text))flags.push("multiple doses");
  if(/[@%]|\b(?:per leg|per arm|each side|per side|rest|tempo|rpe|rm)\b/i.test(text))flags.push("additional prescription qualifiers");
  let dose=null,exercise=null;
  const m=/^(.+?)\s+[—–-]\s+([1-9]\d{0,2})\s*[x×]\s*([1-9]\d{0,3})(?:\s*[-–]\s*([1-9]\d{0,3}))?(?:\s*(reps|sec|min|yd|m|s))?$/i.exec(text);
  if(m&&!flags.length){
   const [,name,sets,lo,hi,u]=m;const min=Number(lo),max=Number(hi??lo);
   if(max<min)flags.push("reversed dose range");
   else {exercise=name;dose={sets:Number(sets),min,max,unit:u?unitMap[u.toLowerCase()]:"reps",unitBasis:u?"explicit":"conventional rep notation; confirm"};}
  }
  if(!dose&&!flags.length)flags.push("unresolved text");
  if(flags.length)issues.push({line:i+1,flags});
  items.push({line:i+1,raw:line,exercise,dose,flags,reviewRequired:true});
 }
 return {authority:"none",disposition:issues.length||!items.length?"HOLD":"REVIEW_REQUIRED",items,issues};
}
function runTests(){
 const c=(address,value,kind="literal",type="s")=>({address,value,kind,type});
 const hdr=["Phase","Microcycle","Week","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((v,i)=>c(String.fromCharCode(65+i)+"1",v));
 const sh=(data,merges=[],state="visible")=>({cells:[...hdr,...data],merges,state});
 const cases=[
 ["vertical explicit merge",()=>{const r=reviewWeek(sh([c("A2","Base"),c("B2","1"),c("C2","1"),c("D3","Lift"),c("C3","2")],["A2:A3","B2:B3"]));return r.candidates[0].context[0].inherited&&r.candidates[0].context[0].address==="A2"&&r.disposition==="REVIEW_REQUIRED"}],
 ["no unmarked forward-fill",()=>reviewWeek(sh([c("A2","Base"),c("D3","Lift")])).candidates[0].flags.includes("missing explicit context")],
 ["merged days not duplicated",()=>{const r=reviewWeek(sh([c("D2","Recovery")],["D2:I2"]));return r.candidates.length===1&&r.candidates[0].days.length===6&&r.disposition==="HOLD"}],
 ["formula context held",()=>reviewWeek(sh([c("A2","Base"),c("B2","1"),c("C2","2","formula","n"),c("D2","Run")])).issues[0].flags.includes("formula or nonliteral context")],
 ["hidden held",()=>reviewWeek(sh([c("D2","Run")],[],"hidden")).disposition==="HOLD"],
 ["rest is not workout",()=>reviewWeek(sh([c("D2","Off")])).issues[0].flags.includes("rest designation, not workout")],
 ["invalid overlap rejected",()=>{try{reviewWeek(sh([],["A2:A4","A3:A5"]));return false}catch{return true}}],
 ["nonempty subordinate rejected",()=>{try{reviewWeek(sh([c("A3","Other")],["A2:A4"]));return false}catch{return true}}],
 ["bounded merge area",()=>{try{reviewWeek(sh([],["A2:XFD1048576"]));return false}catch{return true}}],
 ["AM/PM label preserved",()=>{const s={state:"visible",merges:[],cells:[...hdr.slice(3).map((x,i)=>({...x,address:String.fromCharCode(66+i)+"1"})),c("A2","AM Workout"),c("B2","Run"),c("A3","PM Workout"),c("B3","Lift")]};const r=reviewWeek(s);return r.candidates.map(x=>x.context[0].value).join("|")==="AM Workout|PM Workout"}],
 ["explicit rep range",()=>{const x=reviewPrescription("• Squat — 4x8–10").items[0];return x.exercise==="Squat"&&x.dose.min===8&&x.dose.max===10&&x.dose.sets===4}],
 ["time unit",()=>reviewPrescription("Hold — 3x20 sec").items[0].dose.unit==="s"],
 ["distance unit",()=>reviewPrescription("Sprint — 5x20m").items[0].dose.unit==="m"],
 ["alternatives not silently chosen",()=>reviewPrescription("Squat or lunge — 4x6").items[0].dose===null],
 ["nested circuit held",()=>reviewPrescription("3x (2xFly 10m)").items[0].flags.includes("group or nested prescription")],
 ["multi-dose held",()=>reviewPrescription("5x10m, 4x20m, 3x30m").items[0].flags.includes("multiple doses")],
 ["side qualifier held",()=>reviewPrescription("Split squat — 3x8 each side").items[0].dose===null],
 ["no inferred volume",()=>reviewPrescription("Easy Run").items[0].dose===null],
 ["reversed range held",()=>reviewPrescription("Lift — 4x10–8").items[0].flags.includes("reversed dose range")],
 ["raw provenance preserved",()=>{const r=reviewPrescription("• Squat — 4x8\n\n• Run by feel");return r.items[1].line===3&&r.items[1].raw==="• Run by feel"&&r.authority==="none"}]
 ];
 return cases.map(([name,check])=>({name,pass:!!check()}))
}
export {reviewWeek,reviewPrescription,runTests};
if(typeof process!=='undefined'&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith('/'+process.argv[1].split('/').pop())){const r=runTests();console.log(JSON.stringify(r,null,2));if(r.some(t=>!t.pass))process.exitCode=1;}
