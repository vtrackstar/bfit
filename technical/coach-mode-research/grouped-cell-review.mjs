// Research-only source-cell review. Selected grouped candidates coexist with lossless private original text and unresolved content; no admission.
function groupedCellReview(input,parse,project){
 const hold=reason=>({status:"HOLD",reason,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 try{
 if(!exact(input,["fingerprint","cells","expectedSnapshot"])||typeof input.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.fingerprint)||!Array.isArray(input.cells)||!input.cells.length||input.cells.length>500)return hold("invalid source scope");
 const addresses=new Set(),ids=new Set(),slots=new Set(),cells=[],rows=[],unresolved=[];let chars=0;
 for(const c of input.cells){
  if(!exact(c,["part","address","date","dateBasis","session","raw","selected"])||!id(c.part)||typeof c.address!=="string"||!/^([A-Z]{1,3})([1-9]\d{0,6})$/.test(c.address)||Number(c.address.match(/\d+$/)[0])>1048576||[...c.address.match(/^[A-Z]+/)[0]].reduce((a,b)=>a*26+b.charCodeAt(0)-64,0)>16384||!date(c.date)||!["literal","cached-unverified"].includes(c.dateBasis)||!id(c.session)||typeof c.raw!=="string"||c.raw.length>16000||!Array.isArray(c.selected)||!c.selected.length||c.selected.length>100)return hold("invalid source cell");
  const k=JSON.stringify([c.part,c.address]);if(addresses.has(k))return hold("duplicate source cell");addresses.add(k);chars+=c.raw.length;if(chars>2000000)return hold("source size limit");
  const lines=c.raw.split("\n");
  if(lines.length>200||lines[1]!=="*"||lines.at(-1)!=="*"||!lines[0].trim())return hold("explicit framed source required");
  const selected=new Map();
  for(const s of c.selected){
   if(!exact(s,["line","id"])||!Number.isSafeInteger(s.line)||s.line<3||s.line>=lines.length||selected.has(s.line)||!id(s.id)||ids.has(s.id))return hold("invalid line identity");
   ids.add(s.id);selected.set(s.line,s.id);
  }
  const coverage=[];
  for(const [i,raw] of lines.entries()){
   const line=i+1;
   if(selected.has(line)){
    const x=parse(raw,lines[0],{date:c.date,session:c.session,order:line,role:"unknown"});
    if(!x)return hold("selected line unsupported");
    const slot=JSON.stringify([c.date,c.session,line]);if(slots.has(slot))return hold("duplicate placement");slots.add(slot);
    const r={id:selected.get(line),state:"active",prescription:x.prescription};rows.push(r);
    coverage.push({line,raw,kind:x.unresolvedTail===null?"candidate":"partial-candidate",id:r.id,projection:project(r.prescription)});
    if(x.unresolvedTail!==null)unresolved.push({part:c.part,address:c.address,line,text:x.unresolvedTail,reason:"compound-tail"});
   }else if(i===0||i===1||i===lines.length-1)coverage.push({line,raw,kind:"framing"});
   else{coverage.push({line,raw,kind:"unresolved"});unresolved.push({part:c.part,address:c.address,line,text:raw,reason:"unselected-line"});}
  }
  if(coverage.map(x=>x.raw).join("\n")!==c.raw)return hold("source loss");
  cells.push({part:c.part,address:c.address,date:c.date,dateBasis:c.dateBasis,session:c.session,raw:c.raw,coverage});
 }
 const snapshot=JSON.stringify([input.fingerprint,input.cells]);
 if(input.expectedSnapshot!==null&&input.expectedSnapshot!==snapshot)return hold("source review stale");
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot,snapshotMatched:input.expectedSnapshot===snapshot,rows,cells,unresolved,unverifiedDates:cells.filter(c=>c.dateBasis==="cached-unverified").length,completeProgram:false,assignmentAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid source review")}
}
function groupedCellTests(parse,project){
 const cell={part:"fixture-sheet",address:"F3",date:"2027-01-04",dateBasis:"cached-unverified",session:"fixture-session",raw:"Acceleration\n*\n4x20sec Isometric Circuit, Extra work\n4x15m, 2x25m\nOther instruction\n*",selected:[{line:3,id:"fixture-iso"},{line:4,id:"fixture-sprint"}]};
 const run=(extra={})=>groupedCellReview({fingerprint:"a".repeat(64),cells:[cell],expectedSnapshot:null,...extra},parse,project);
 const tests=[
 ["two candidates from same cell",()=>run().rows.length===2],
 ["source text lossless",()=>run().cells[0].coverage.map(x=>x.raw).join("\n")===cell.raw],
 ["compound tail and unselected line retained",()=>run().unresolved.length===2],
 ["cached date unverified",()=>run().unverifiedDates===1],
 ["no role inferred",()=>run().rows.every(r=>r.prescription.role==="unknown")],
 ["snapshot exact",()=>run({expectedSnapshot:run().snapshot}).snapshotMatched],
 ["stale source held",()=>run({cells:[{...cell,raw:cell.raw.replace("Other instruction","New instruction")}],expectedSnapshot:run().snapshot}).status==="HOLD"],
 ["selected unsupported line held",()=>run({cells:[{...cell,selected:[{line:5,id:"fixture-unknown"}]}]}).status==="HOLD"],
 ["duplicate source cell held",()=>run({cells:[cell,cell]}).status==="HOLD"],
 ["duplicate identity held",()=>run({cells:[{...cell,selected:[cell.selected[0],{...cell.selected[1],id:cell.selected[0].id}]}]}).status==="HOLD"],
 ["missing explicit framing held",()=>run({cells:[{...cell,raw:cell.raw.replace("\n*\n","\n-\n")}]}).status==="HOLD"],
 ["invalid address held",()=>run({cells:[{...cell,address:"XFE3"}]}).status==="HOLD"],
 ["no complete program or assignment",()=>!run().completeProgram&&!run().assignmentAuthorized&&!run().writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {groupedCellReview,groupedCellTests};
