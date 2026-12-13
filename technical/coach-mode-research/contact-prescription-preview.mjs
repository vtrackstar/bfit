// Research-only explicit workbook-specific prescription interpretation and future draft edits. No automatic selection, observed contacts, persistence or authority.
function parseContactLine(raw){
 if(typeof raw!=="string"||!raw.trim()||raw.length>2000)return null;
 const parts=raw.split(" • "),out=[];
 for(const [index,part] of parts.entries()){
  const m=/^(In-place pogos?|F\/B line pogos?|Forward\/back line pogos?|Side-to-side line pogos?|FFE supported SL pogo (?:F\/B|lateral)|FFE supported single-leg pogos?|Countermovement jump|Standing broad jump|Box jump|Low unsupported single-leg hop → stick|Repeated low single-leg pogos?|Low single-leg elasticity) ([1-9]\d{0,2})×([1-9]\d{0,2})(\/side)?( @ ~?\d{1,3}(?:–\d{1,3})?%)?( — [^\n]+)?$/i.exec(part);
  if(!m)return null;
  const label=m[1],unilateral=/^(FFE|Low unsupported|Repeated low|Low single-leg)/i.test(label);
  if(unilateral!==Boolean(m[4]))return null;
  const category=/^(Countermovement|Standing broad|Box jump)/i.test(label)?"power":/^FFE|^In-place|^F\/B|^Forward\/back|^Side-to-side/i.test(label)?"primer":"reactive";
  const sets=+m[2],reps=+m[3],sideFactor=unilateral?2:1;
  out.push({index:index+1,raw:part,label,sets,reps,sideBasis:unilateral?"per-side":"total",sideFactor,category,plannedCount:sets*reps*sideFactor,cue:m[6]??null,intensityText:m[5]??null});
 }
 return out;
}
function contactPrescriptionPreview(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const nonneg=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000000;
 try{
 if(!exact(input,["fingerprint","convention","days"])||typeof input.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.fingerprint)||input.convention!=="fixture-elastic-reactive-reset-v1"||!Array.isArray(input.days)||!input.days.length||input.days.length>364||input.days.length%7!==0)return hold("bounded selected source required");
 const sourceIds=new Set(),rows=[],daily=[],conflicts=[];
 for(const [i,d] of input.days.entries()){
  if(!exact(d,["date","week","lines","expected","selectionReviewed"])||!date(d.date)||d.week!==Math.floor(i/7)+1||i>0&&Date.parse(d.date)-Date.parse(input.days[i-1].date)!==86400000||!Array.isArray(d.lines)||d.lines.length>100||!Array.isArray(d.expected)||d.expected.length!==3||!d.expected.every(nonneg)||d.selectionReviewed!==true)return hold("invalid selected day or incomplete source review");
  const count=[0,0,0];
  for(const l of d.lines){
   if(!exact(l,["source","text"])||!id(l.source)||sourceIds.has(l.source))return hold("duplicate source line");
   sourceIds.add(l.source);
   const parsed=parseContactLine(l.text);
   if(!parsed)return hold("unsupported selected prescription: "+l.source);
   for(const p of parsed){
    const j=["primer","reactive","power"].indexOf(p.category);count[j]+=p.plannedCount;
    rows.push({id:l.source+"/"+p.index,source:l.source,date:d.date,week:d.week,...p});
   }
  }
  if(count.some((n,j)=>n!==d.expected[j]))conflicts.push({date:d.date,expected:[...d.expected],derived:count});
  daily.push({date:d.date,week:d.week,primer:count[0],reactive:count[1],power:count[2],plyometric:count[0]+count[1],explosive:count.reduce((a,b)=>a+b,0)});
 }
 if(conflicts.length)return {...hold("prescription and source summary disagree"),conflicts};
 const sum=records=>Object.fromEntries(["primer","reactive","power","plyometric","explosive"].map(k=>[k,records.reduce((n,r)=>n+r[k],0)]));
 const weekly=Array.from({length:daily.length/7},(_,i)=>({week:i+1,...sum(daily.slice(i*7,i*7+7))}));
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot:JSON.stringify(input),rows,daily,weekly,totals:sum(daily),actualContacts:null,sourceSelectionVerified:false,writeAuthorized:false};
 }catch{return hold("invalid prescription preview")}
}
function editContactDraft(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 try{
 if(!exact(input,["original","expectedSnapshot","changes","editableFrom"])||!Array.isArray(input.changes)||!input.changes.length||input.changes.length>100||typeof input.editableFrom!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(input.editableFrom)||!Number.isFinite(Date.parse(input.editableFrom))||new Date(input.editableFrom).toISOString().slice(0,10)!==input.editableFrom)return hold("explicit draft edits required");
 const base=contactPrescriptionPreview(input.original);
 if(base.status!=="REVIEW_REQUIRED"||base.snapshot!==input.expectedSnapshot)return hold("stale source review");
 const rows=base.rows.map(r=>({...r})),seen=new Set(),changes=[];
 for(const c of input.changes){
  if(!exact(c,["id","sets","reps"])||seen.has(c.id)||![c.sets,c.reps].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=999))return hold("invalid change");
  const r=rows.find(x=>x.id===c.id);
  if(!r||r.date<input.editableFrom)return hold("missing or locked past prescription");
  seen.add(c.id);changes.push({id:r.id,originalCount:r.plannedCount,newCount:c.sets*c.reps*r.sideFactor});
  r.sets=c.sets;r.reps=c.reps;r.plannedCount=c.sets*c.reps*r.sideFactor;r.editedDraft=true;
 }
 const daily=base.daily.map(d=>{const v=rows.filter(r=>r.date===d.date),count=k=>v.filter(r=>r.category===k).reduce((n,r)=>n+r.plannedCount,0),primer=count("primer"),reactive=count("reactive"),power=count("power");return {date:d.date,week:d.week,primer,reactive,power,plyometric:primer+reactive,explosive:primer+reactive+power};});
 const sum=rs=>Object.fromEntries(["primer","reactive","power","plyometric","explosive"].map(k=>[k,rs.reduce((n,r)=>n+r[k],0)]));
 return {status:"REVIEW_REQUIRED",authority:"none",sourceSnapshot:base.snapshot,rows,daily,weekly:Array.from({length:daily.length/7},(_,i)=>({week:i+1,...sum(daily.slice(i*7,i*7+7))})),totals:sum(daily),changes,originalTotals:base.totals,actualContacts:null,writeAuthorized:false};
 }catch{return hold("invalid draft edit")}
}
function contactPrescriptionTests(){
 const day=(i,lines,expected)=>({date:"2027-01-"+String(i+4).padStart(2,"0"),week:1,lines:lines.map((text,j)=>({source:"fixture-line-"+i+"-"+j,text})),expected,selectionReviewed:true});
 const src={fingerprint:"a".repeat(64),convention:"fixture-elastic-reactive-reset-v1",days:[day(0,["In-place pogo 1×10 • FFE supported SL pogo F/B 1×6/side","Countermovement jump 2×2 — full reset"],[22,0,4]),day(1,["Repeated low single-leg pogos 2×5/side"],[0,20,0]),...Array.from({length:5},(_,i)=>day(i+2,[],[0,0,0]))]};
 const run=(extra={})=>contactPrescriptionPreview({...src,...extra});
 const edit=(extra={})=>editContactDraft({original:src,expectedSnapshot:run().snapshot,editableFrom:"2027-01-05",changes:[{id:"fixture-line-1-0/1",sets:2,reps:6}],...extra});
 const tests=[
 ["compound line splits into independent occurrences",()=>run().rows.length===4],
 ["per side multiplier explicit",()=>run().rows[1].plannedCount===12&&run().rows[1].sideFactor===2],
 ["reset jumps separate from plyometric",()=>run().totals.plyometric===42&&run().totals.power===4&&run().totals.explosive===46],
 ["zero day preserved",()=>run().daily[6].explosive===0],
 ["unsupported source text held",()=>parseContactLine("Fast feet 20/40")==null],
 ["ambiguous bare reps held",()=>parseContactLine("Pogo 10")==null],
 ["missing per-side qualifier held",()=>parseContactLine("Repeated low single-leg pogos 2×5")==null],
 ["incorrect bilateral per-side qualifier held",()=>parseContactLine("Box jump 2×3/side")==null],
 ["optional unrecognized prefix held",()=>parseContactLine("Optional box jump 2×3")==null],
 ["source cue retained",()=>run().rows[2].cue===" — full reset"],
 ["summary disagreement held",()=>run({days:[{...src.days[0],expected:[21,0,4]},...src.days.slice(1)]}).status==="HOLD"],
 ["selection review required",()=>run({days:[{...src.days[0],selectionReviewed:false},...src.days.slice(1)]}).status==="HOLD"],
 ["duplicate source row held",()=>run({days:[src.days[0],{...src.days[1],lines:[src.days[0].lines[0]]},...src.days.slice(2)]}).status==="HOLD"],
 ["future edit recalculates totals",()=>edit().totals.explosive===50&&edit().weekly[0].reactive===24],
 ["original source unchanged",()=>edit().originalTotals.explosive===46&&run().totals.explosive===46],
 ["past date edit held",()=>edit({changes:[{id:"fixture-line-0-0/1",sets:2,reps:10}]}).status==="HOLD"],
 ["old source snapshot required",()=>edit({expectedSnapshot:"stale"}).status==="HOLD"],
 ["duplicate edit held",()=>edit({changes:[{id:"fixture-line-1-0/1",sets:2,reps:6},{id:"fixture-line-1-0/1",sets:3,reps:6}]}).status==="HOLD"],
 ["unknown ID held",()=>edit({changes:[{id:"fixture-missing/1",sets:2,reps:6}]}).status==="HOLD"],
 ["no inferred actual or write",()=>edit().actualContacts===null&&!edit().writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {parseContactLine,contactPrescriptionPreview,editContactDraft,contactPrescriptionTests};
