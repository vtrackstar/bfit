// Research-only weekday document table review. Preserve exact text; never invent doses, dates or repeated sessions.
// Inputs are local review snapshots, not authenticated provider records.
function weekdayDocumentReview(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",cells:[],assignmentAuthorized:false,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const weekdays=["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
 const key=(r,c)=>r+":"+c;
 try{
 if(!exact(input,["table","headerRow","labelColumn","columns","rowRoles"])||!exact(input.table,["number","rows","columns","cells"])||!int(input.table.number,1,100)||!int(input.table.rows,2,100)||!int(input.table.columns,2,30)||!Array.isArray(input.table.cells)||input.table.cells.length!==input.table.rows*input.table.columns||!int(input.headerRow,1,input.table.rows)||!int(input.labelColumn,1,input.table.columns))return hold("bounded rectangular source table required");
 const t=input.table,byCell=new Map();let chars=0;
 for(const c of t.cells){
  if(!exact(c,["row","column","text","start","end"])||!int(c.row,1,t.rows)||!int(c.column,1,t.columns)||typeof c.text!=="string"||c.text.length>17000||c.text.includes("\0")||!int(c.start,0,10000000)||!int(c.end,c.start,10000000)||c.end-c.start!==c.text.length||byCell.has(key(c.row,c.column))||(chars+=c.text.length)>500000)return hold("invalid cell inventory");
  byCell.set(key(c.row,c.column),c);
 }
 const spans=[...byCell.values()].sort((a,b)=>a.start-b.start);
 if(spans.some((c,i)=>i&&spans[i-1].end>c.start))return hold("overlapping source spans");
 if(!Array.isArray(input.columns)||input.columns.length!==t.columns-1||!Array.isArray(input.rowRoles)||input.rowRoles.length!==t.rows-1)return hold("explicit column and row review required");
 const cols=new Map(),roles=new Map(),usedDays=new Set();
 for(const c of input.columns){
  if(!exact(c,["column","weekdays","reviewed"])||!int(c.column,1,t.columns)||c.column===input.labelColumn||cols.has(c.column)||c.reviewed!==true||!Array.isArray(c.weekdays)||!c.weekdays.length||c.weekdays.length>7||c.weekdays.some(x=>!weekdays.includes(x)||usedDays.has(x))||new Set(c.weekdays).size!==c.weekdays.length)return hold("ambiguous weekday mapping");
  const header=byCell.get(key(input.headerRow,c.column)).text.trim().toLowerCase().split(/\s*\/\s*/);
  if(JSON.stringify(header)!==JSON.stringify(c.weekdays))return hold("weekday header mismatch");
  for(const d of c.weekdays)usedDays.add(d);cols.set(c.column,c.weekdays);
 }
 for(const r of input.rowRoles){
  if(!exact(r,["row","role","reviewed"])||!int(r.row,1,t.rows)||r.row===input.headerRow||roles.has(r.row)||r.reviewed!==true||!["session-outline","training-detail","reference"].includes(r.role))return hold("unreviewed row role");
  roles.set(r.row,r.role);
 }
 const cells=[],groups=new Map(),exceptions=[];let nonempty=0,lines=0;
 for(const c of [...byCell.values()].sort((a,b)=>a.row-b.row||a.column-b.column)){
  const context=c.row===input.headerRow?"header":c.column===input.labelColumn?"row-label":roles.get(c.row);
  const days=cols.get(c.column)??[];
  // Keep line breaks, whitespace and exact source strings; offset is within cell text, not provider index.
  const parts=c.text.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g).filter(x=>x.length);
  const lineRecords=[];let offset=0;
  for(const raw of parts){const body=raw.replace(/(?:\r\n|\r|\n)$/,"");const material=!!body.trim();lineRecords.push({offset,raw,material});offset+=raw.length;if(material)lines++;}
  if(lineRecords.map(x=>x.raw).join("")!==c.text)return hold("source reconstruction mismatch");
  if(c.text.trim())nonempty++;
  const cell={row:c.row,column:c.column,sourceSpan:[c.start,c.end],context,weekdays:[...days],raw:c.text,lines:lineRecords};
  cells.push(cell);
  if(context==="session-outline"&&c.text.trim()){
   if(!groups.has(c.text))groups.set(c.text,[]);groups.get(c.text).push({row:c.row,column:c.column});
  }
  if(["session-outline","training-detail"].includes(context)&&c.text.trim()){
   if(days.length>1)exceptions.push({row:c.row,column:c.column,reason:"SHARED_WEEKDAY_SCOPE_REVIEW"});
   if(context==="training-detail")exceptions.push({row:c.row,column:c.column,reason:"DETAILED_PRESCRIPTION_REVIEW"});
  }
 }
 // Suggest only exact contiguous line bodies within reviewed outline rows; no trimming,
 // case folding, cross-row joining, or automatic routine definition. Maximal matches only.
 const blocks=new Map();let windows=0;
 for(const c of cells.filter(x=>x.context==="session-outline")){
  const l=c.lines;
  if(l.length>100)continue;
  for(let i=0;i<l.length;i++)for(let n=3;n<=12&&i+n<=l.length;n++){
   if(++windows>100000)return hold("outline comparison limit");
   const w=l.slice(i,i+n);if(w.some(x=>!x.material))break;
   const k=JSON.stringify([c.row,w.map(x=>x.raw.replace(/(?:\r\n|\r|\n)$/,""))]);
   if(!blocks.has(k))blocks.set(k,{lineCount:n,occurrences:[]});
   blocks.get(k).occurrences.push({row:c.row,column:c.column,firstLine:i+1,lastLine:i+n,offset:w[0].offset,length:w.reduce((a,x)=>a+x.raw.length,0)});
  }
 }
 const repeated=[...blocks.values()].filter(x=>new Set(x.occurrences.map(y=>y.column)).size>=2&&x.occurrences.length===new Set(x.occurrences.map(y=>y.column)).size).sort((a,b)=>b.lineCount-a.lineCount);
 const maximal=[];
 for(const b of repeated){
  if(maximal.some(m=>b.occurrences.length===m.occurrences.length&&b.occurrences.every(o=>m.occurrences.some(p=>o.row===p.row&&o.column===p.column&&o.firstLine>=p.firstLine&&o.lastLine<=p.lastLine))))continue;
  if(maximal.length>=100)return hold("outline suggestion limit");
  maximal.push(b);
 }
 return {status:"REVIEW_REQUIRED",authority:"none",cells,exceptions,sharedOutlineBlocks:maximal,counts:{cells:cells.length,nonempty,materialLines:lines,sharedWeekdayColumns:[...cols.values()].filter(x=>x.length>1).length},exactRepeatedOutlines:[...groups.values()].filter(x=>x.length>1),assignedDates:[],prescriptions:[],assignmentAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid document table");}
}
function weekdayDocumentTests(){
 const f=()=>({table:{number:1,rows:3,columns:3,cells:["D","Monday","Wednesday/Saturday","W","Warm up\nMain","Warm up\nMain","","3x5","Complex circuit\nUnknown timing"].map((text,i)=>({row:Math.floor(i/3)+1,column:i%3+1,text,start:i*100,end:i*100+text.length}))},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:["monday"],reviewed:true},{column:3,weekdays:["wednesday","saturday"],reviewed:true}],rowRoles:[{row:2,role:"session-outline",reviewed:true},{row:3,role:"training-detail",reviewed:true}]});
 const run=x=>weekdayDocumentReview(x);
 const cases=[
 ["all nine cells retained",()=>run(f()).counts.cells===9],
 ["exact line reconstruction",()=>run(f()).cells.every(c=>c.lines.map(l=>l.raw).join("")===c.raw)],
 ["shared weekday not duplicated",()=>{const r=run(f());return r.counts.sharedWeekdayColumns===1&&r.assignedDates.length===0&&r.prescriptions.length===0}],
 ["shared scope explicitly held for review",()=>run(f()).exceptions.filter(x=>x.reason==="SHARED_WEEKDAY_SCOPE_REVIEW").length===2],
 ["detail retained not guessed",()=>run(f()).exceptions.filter(x=>x.reason==="DETAILED_PRESCRIPTION_REVIEW").length===2],
 ["identical outline suggestion only",()=>run(f()).exactRepeatedOutlines.length===1],
 ["header mismatch held",()=>{const x=f();x.columns[1].weekdays=["saturday"];return run(x).status==="HOLD"}],
 ["duplicate weekdays held",()=>{const x=f();x.columns[1].weekdays=["monday"];return run(x).status==="HOLD"}],
 ["unknown role held",()=>{const x=f();x.rowRoles[1].role="actual";return run(x).status==="HOLD"}],
 ["missing cell held",()=>{const x=f();x.table.cells.pop();return run(x).status==="HOLD"}],
 ["overlapping spans held",()=>{const x=f();x.table.cells[1].start=0;return run(x).status==="HOLD"}],
 ["unreviewed role held",()=>{const x=f();x.rowRoles[0].reviewed=false;return run(x).status==="HOLD"}],
 ["whitespace and CRLF preserved",()=>{const x=f();x.table.cells[4].text="  Warm up\r\n\nMain ";x.table.cells[4].end=x.table.cells[4].start+x.table.cells[4].text.length;return run(x).cells[4].lines.map(l=>l.raw).join("")===x.table.cells[4].text}],
 ["empty source span valid",()=>run(f()).cells.find(c=>c.row===3&&c.column===1).raw===""],
 ["nonempty span mismatch held",()=>{const x=f();x.table.cells[4].end++;return run(x).status==="HOLD"}],
 ["common contiguous outline found without full-cell equality",()=>{const x=f();for(const [i,t] of [[4,"Warm up\nA\nB\nC\nStrength"],[5,"Other warm up\nA\nB\nC\nRecovery"]]){x.table.cells[i].text=t;x.table.cells[i].end=x.table.cells[i].start+t.length;}const r=run(x);return r.exactRepeatedOutlines.length===0&&r.sharedOutlineBlocks.length===1&&r.sharedOutlineBlocks[0].lineCount===3&&r.sharedOutlineBlocks[0].occurrences.length===2}],
 ["nonidentical whitespace not normalized",()=>{const x=f();for(const [i,t] of [[4,"A\nB\nC"],[5,"A\n B\nC"]]){x.table.cells[i].text=t;x.table.cells[i].end=x.table.cells[i].start+t.length;}return run(x).sharedOutlineBlocks.length===0}],
 ["no authority",()=>{const r=run(f());return !r.assignmentAuthorized&&!r.writeAuthorized&&r.authority==="none"}],
 ["no source mutation",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>({name,pass:!!fn()}));
}
export {weekdayDocumentReview,weekdayDocumentTests};
