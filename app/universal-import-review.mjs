import {readBrowserXlsxFile} from "../shared/workout-import/browser-xlsx-reader.mjs";
import {readBrowserDocxFile} from "../shared/workout-import/browser-docx-reader.mjs";
import {readBrowserXlsxSourceIR,readBrowserDocxSourceIR} from "../shared/workout-import/browser-universal-source-intake.mjs";
import {reviseWorkoutSourceIRCells,ignoreWorkoutSourceIRRow} from "../shared/workout-import/workout-source-ir-candidate.mjs";
import {projectWorkoutSourceIRForReview} from "../shared/workout-import/workout-review-projection-candidate.mjs";
import {projectWorkoutReviewIntoProgramCandidate} from "../shared/workout-import/workout-review-projection-to-program-candidate.mjs";
import {prepareBrowserPersonalImportFromCandidate,savePreparedBrowserPersonalImport} from "../shared/workout-import/browser-personal-import.mjs";
import {inspectAuthority,mutateAuthority} from "../runtime/common-transaction.fixture.mjs";

const $=id=>document.getElementById(id);
const button=$("universal-review"),panel=$("universal-review-panel"),setup=$("universal-setup"),cellsNode=$("universal-cells"),rowsNode=$("universal-rows"),statusNode=$("status");
const nameInput=$("program-name"),fileInput=$("workout-file"),sheetSelect=$("sheet-name");
const savePanel=$("universal-save-panel"),summary=$("universal-summary"),saveButton=$("universal-save");
const fieldOptions=[
 ["movement.name","Movement name"],["movement.metric","Movement metric"],["movement.role","Movement role"],["movement.kind","Movement kind"],["movement.group","Superset/group"],
 ["prescription.sets","Sets"],["prescription.reps","Reps"],["prescription.load.value","Load value"],["prescription.load.unit","Load unit"],["prescription.loadBasis","Load basis"],["prescription.sideBasis","Side basis"],
 ["prescription.distance.value","Distance value"],["prescription.distance.unit","Distance unit"],["prescription.target.value","Target value"],["prescription.target.unit","Target unit"],
 ["prescription.hold.value","Hold value"],["prescription.hold.unit","Hold unit"],["prescription.rest.value","Rest value"],["prescription.rest.unit","Rest unit"],
 ["prescription.tempo","Tempo"],["prescription.surface","Surface"],["prescription.protocol","Protocol"],["prescription.notes","Protocol notes"]
];
const metricOptions=["repetitions","loaded-repetitions","distance","elapsed-time","hold-duration","sprint-time"];
const numericFields=new Set(["prescription.sets","prescription.reps","prescription.load.value","prescription.distance.value","prescription.target.value","prescription.hold.value","prescription.rest.value","prescription.effort"]);
let file=null,inventory=null,doc=null,ir=null,prepared=null,headerControls=new Map(),cellControls=new Map(),rowControls=new Map(),busy=false;

function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;}
function fieldSelect(value=""){const s=el("select");const empty=el("option","Choose field");empty.value="";s.append(empty);for(const [v,label] of fieldOptions){const o=el("option",label);o.value=v;s.append(o);}s.value=value;return s;}
function labelWrap(text,control){const l=el("label",text);l.append(control);return l;}
function invalidatePrepared(){prepared=null;window.__bfitUniversalCandidate=null;savePanel.classList.add("hidden");$("prepare-universal-program")?.remove();}
function invalidateCellReview(){invalidatePrepared();rowsNode.replaceChildren();rowControls=new Map();}
function sourceLabel(row){const p=row.locator??{};return p.sheet?String(p.sheet)+" · row "+p.row:p.sourceBlock!==undefined?"block "+(p.sourceBlock+1)+(p.tableRow?" · row "+p.tableRow:""):"source "+row.id;}
function rawValue(cell,type){if(type==="number"){const n=Number(cell.valueInput.value.trim());if(!Number.isFinite(n))throw Error("A mapped numeric cell must contain a valid number.");return n;}if(type==="range"){if(!["prescription.sets","prescription.reps"].includes(cell.field.value))throw Error("Integer ranges can only map to sets or reps.");const match=/^(\d+)\s*[-–—]\s*(\d+)$/.exec(cell.valueInput.value.trim());if(!match)throw Error("Enter an integer range such as 3-5.");const min=Number(match[1]),max=Number(match[2]);if(min<1||max<min)throw Error("Range values must be positive integers with minimum no greater than maximum.");return [min,max];}if(type==="boolean"){const v=cell.valueInput.value.trim().toLowerCase();if(!["true","false"].includes(v))throw Error("A mapped boolean cell must be true or false.");return v==="true";}return cell.valueInput.value;}
function renderCellReview(){
 cellsNode.replaceChildren();cellControls=new Map();
 cellsNode.append(el("p","For every populated source cell, choose a destination field, retain it as a note, or explicitly ignore it. Original values and coordinates remain in provenance. Formula text is never executed.","muted"));
 for(const row of ir.rows)for(const cell of row.cells){
  const wrap=el("div","","movement");
  wrap.append(el("strong",(cell.header||"Unlabeled cell")+" · "+sourceLabel(row)));
  wrap.append(el("p","Original: "+(cell.raw===""?"[blank]":cell.raw)+" · "+cell.id,"source"));
  if(cell.formula)wrap.append(el("p","Formula (inert): "+cell.formula+(cell.formulaCachedValue?" · cached "+cell.formulaCachedValue:""),"source"));
  const disposition=el("select");disposition.dataset.cellDisposition=cell.id;for(const [v,t] of [["","Choose disposition"],["mapped","Map to a BFit field"],["note","Keep as coach note/context"],["held","Leave unresolved (held)"],["ignored","Ignore this cell"]]){const o=el("option",t);o.value=v;disposition.append(o);}
  disposition.value=["mapped","note","held","ignored"].includes(cell.disposition)?cell.disposition:"";
  const field=fieldSelect(cell.field??"");field.dataset.cellField=cell.id;
  const type=el("select");type.dataset.cellValueType=cell.id;for(const [v,t] of [["string","Text"],["number","Number"],["range","Integer range (e.g. 3-5)"],["boolean","True/false"]]){const o=el("option",t);o.value=v;type.append(o);}
  type.value=cell.rawType==="number"||numericFields.has(cell.field)?"number":"string";
  const value=el("input");value.dataset.cellValue=cell.id;value.type="text";value.value=cell.raw;value.maxLength=8192;
  const reason=el("input");reason.type="text";reason.maxLength=240;reason.placeholder="Reason for note/ignore";reason.value=cell.reason??(cell.disposition==="note"?"Retained as source context":"");
  const details=el("div");details.append(labelWrap("Disposition",disposition),labelWrap("BFit field",field),labelWrap("Value to map (editable; original remains preserved)",value),labelWrap("Value type",type),labelWrap("Note/ignore reason",reason));
  const sync=()=>{const mapped=disposition.value==="mapped";field.disabled=!mapped;value.disabled=!mapped;type.disabled=!mapped;reason.disabled=mapped;};
  disposition.addEventListener("change",()=>{sync();invalidateCellReview();});
  for(const control of [field,type,value,reason])control.addEventListener("input",invalidateCellReview);
  field.addEventListener("change",invalidateCellReview);sync();wrap.append(details);cellsNode.append(wrap);
  cellControls.set(cell.id,{disposition,field,type,valueInput:value,reason});
 }
}
function renderRowDecisions(){
 rowsNode.replaceChildren();rowControls=new Map();
 rowsNode.append(el("p","Classify every source row. Session boundaries are never inferred from row order. Use the same session label for rows that belong together; use AM/PM labels where needed.","muted"));
 for(const row of ir.rows){
  const wrap=el("div","","movement");wrap.append(el("strong",sourceLabel(row)+" · "+row.id));
  wrap.append(el("p",row.cells.map(c=>(c.header||"Cell")+": "+c.raw).join(" · ").slice(0,900),"source"));
  const type=el("select");type.dataset.rowType=row.id;for(const [v,t] of [["","Choose row type"],["movement","Movement"],["rest","Rest day"],["incomplete","Note/incomplete session"],["blank","Blank row"],["ignore","Ignore entire row"]]){const o=el("option",t);o.value=v;type.append(o);}
  const session=el("input");session.dataset.rowSession=row.id;session.type="text";session.maxLength=120;session.placeholder="Required for movement/rest/incomplete rows";
  const phase=el("input");phase.placeholder="Phase (optional)";phase.maxLength=80;
  const week=el("input");week.placeholder="Week (optional)";week.maxLength=40;
  const day=el("input");day.placeholder="Day (optional)";day.maxLength=80;
  const date=el("input");date.type="date";
  const metric=el("select");metric.dataset.rowMetric=row.id;const empty=el("option","Choose execution tracking");empty.value="";metric.append(empty);for(const v of metricOptions){const o=el("option",v);o.value=v;metric.append(o);}
  const sync=()=>{const active=["movement","rest","incomplete"].includes(type.value);session.disabled=!active;phase.disabled=!active;week.disabled=!active;day.disabled=!active;date.disabled=!active;metric.disabled=type.value!=="movement";};
  type.addEventListener("change",()=>{sync();invalidatePrepared();});
  for(const c of [session,phase,week,day,date,metric])c.addEventListener("input",invalidatePrepared);
  sync();
  wrap.append(labelWrap("Classification",type),labelWrap("Session label",session),labelWrap("Phase",phase),labelWrap("Week",week),labelWrap("Day",day),labelWrap("Date",date),labelWrap("Execution metric (movement rows only)",metric));
  rowsNode.append(wrap);rowControls.set(row.id,{type,session,phase,week,day,date,metric,row});
 }
}
function renderHeaderMapping(headers,onBuild){
 setup.replaceChildren();
 setup.append(el("p","Map repeated column headings once. Unmapped columns stay held and can be resolved cell by cell. Numeric BFit fields are converted only after you explicitly choose the field.","muted"));
 const unique=[...new Set(headers.map(value=>String(value??"").trim()).filter(Boolean))];
 const mappings=new Map();
 for(const header of unique){
  const select=fieldSelect();select.dataset.headerField=header.toLowerCase();
  setup.append(labelWrap("Column: "+header,select));mappings.set(header.toLowerCase(),select);
 }
 const build=el("button","Read source into Universal Review");build.type="button";
 build.addEventListener("click",()=>{
  const fieldByHeader={};
  for(const [header,select] of mappings)if(select.value)fieldByHeader[header]=select.value;
  onBuild(fieldByHeader);
 });
 setup.append(build);
}
async function setupSource(){
 if(busy)return;file=fileInput.files?.[0]??null;invalidatePrepared();panel.classList.remove("hidden");setup.replaceChildren();cellsNode.replaceChildren();rowsNode.replaceChildren();savePanel.classList.add("hidden");ir=null;
 if(!file){statusNode.textContent="Choose an XLSX, XLSM or DOCX file for Universal Review.";return;}
 const ext=file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
 if(!["xlsx","xlsm","docx"].includes(ext)){statusNode.textContent="Universal Review currently supports XLSX, XLSM and DOCX. CSV/TSV continue through the existing importer.";return;}
 busy=true;button.disabled=true;
 try{
  if(ext==="xlsx"||ext==="xlsm"){
   inventory=await readBrowserXlsxFile(file,{inventoryOnly:true});
   if(inventory.status!=="REVIEW_REQUIRED")throw Error(inventory.reason??"Workbook inventory failed.");
   const sheets=inventory.sheets.filter(s=>!s.hidden),selected=sheetSelect.value|| (sheets.length===1?sheets[0].name:"");
   const sheet=el("select");for(const s of sheets){const o=el("option",s.name);o.value=s.name;sheet.append(o);}sheet.value=selected;
   let full=null;
   const header=el("select");const blank=el("option","Choose header row");blank.value="";header.append(blank);
   const populateHeaders=()=>{
    header.replaceChildren(blank);
    for(const row of full?.sheets.find(s=>s.name===sheet.value)?.rows??[]){
     const option=el("option","Row "+row.row+" · "+row.cells.map(cell=>String(cell.value??"")).filter(Boolean).slice(0,5).join(" | ").slice(0,90));
     option.value=String(row.row);if(row.hidden)option.disabled=true;header.append(option);
    }
   };
   const loadSelectedSheet=async()=>{
    if(!sheet.value){full=null;populateHeaders();return;}
    const next=await readBrowserXlsxFile(file,{sheetName:sheet.value});
    if(next.status!=="REVIEW_REQUIRED"){full=null;statusNode.textContent=next.reason??"Selected worksheet could not be read.";populateHeaders();return;}
    full=next;populateHeaders();
   };
   if(sheet.value)await loadSelectedSheet();
   sheet.addEventListener("change",loadSelectedSheet);
   setup.append(labelWrap("Visible worksheet",sheet),labelWrap("Explicit header row",header));
   const build=el("button","Choose column mappings");build.type="button";
   build.addEventListener("click",async()=>{
    if(!sheet.value||!header.value||!full){statusNode.textContent="Choose a visible worksheet and explicit header row.";return;}
    const selectedSheet=full.sheets.find(s=>s.name===sheet.value);
    const selectedHeader=selectedSheet?.rows.find(r=>r.row===Number(header.value));
    if(!selectedHeader){statusNode.textContent="The selected header row is unavailable.";return;}
    renderHeaderMapping(selectedHeader.cells.map(cell=>cell.value),fieldByHeader=>buildXlsx(sheet.value,Number(header.value),fieldByHeader));
   });
   setup.append(build);
  }else{
   doc=await readBrowserDocxFile(file);if(doc.status!=="REVIEW_REQUIRED")throw Error(doc.reason??"Word document extraction failed.");
   headerControls=new Map();const tables=doc.blocks.filter(b=>b.kind==="table");
   setup.append(el("p","Choose a header row for every table. Paragraphs and preamble rows remain visible for explicit classification.","muted"));
   for(const block of tables){const s=el("select");const empty=el("option","Choose header row");empty.value="";s.append(empty);for(let i=1;i<=block.table.rows.length;i++){const o=el("option","Table row "+i+" · "+block.table.rows[i-1].cells.map(c=>c.text).join(" | ").slice(0,90));o.value=String(i);s.append(o);}setup.append(labelWrap("Table "+(block.order+1)+" header row",s));headerControls.set(String(block.order),s);}
   const build=el("button","Choose column mappings");build.type="button";
   build.addEventListener("click",async()=>{
    const choices={},headers=[];
    for(const [key,control] of headerControls){
     if(!control.value){statusNode.textContent="Choose a header row for every table.";return;}
     choices[key]=Number(control.value);
     const block=doc.blocks.find(item=>item.kind==="table"&&String(item.order)===key);
     for(const cell of block.table.rows[Number(control.value)-1]?.cells??[])headers.push(cell.text);
    }
    renderHeaderMapping(headers,fieldByHeader=>buildDocx(choices,fieldByHeader));
   });
   setup.append(build);
  }
  statusNode.textContent="Universal Review setup ready. Choose the worksheet/header row or each DOCX table header.";
 }catch(error){statusNode.textContent="Universal Review stopped safely: "+String(error?.message??error);}
 finally{busy=false;button.disabled=false;}
}
async function buildXlsx(sheetName,headerRow,fieldByHeader){
 const result=await readBrowserXlsxSourceIR(file,{sheetName,headerRow,fieldByHeader});
 acceptIntake(result);
}
async function buildDocx(headerRowByBlock,fieldByHeader){
 const result=await readBrowserDocxSourceIR(file,{headerRowByBlock,fieldByHeader});
 acceptIntake(result);
}
function acceptIntake(result){
 if(!result.ir){statusNode.textContent=result.reason??"Source intake needs correction.";return;}
 ir=result.ir;setup.replaceChildren();renderCellReview();rowsNode.replaceChildren();
 statusNode.textContent="Source inventory loaded. Resolve every held cell, then classify every row before building the Personal candidate. Source archive: "+result.sourceArchiveStatus+".";
 const resolve=el("button","Apply cell decisions and continue to row classification");resolve.type="button";resolve.id="resolve-universal-cells";
 resolve.addEventListener("click",applyCellDecisions);cellsNode.append(resolve);
}
function applyCellDecisions(){
 try{
  const decisions={};
  for(const row of ir.rows)for(const cell of row.cells){
   const c=cellControls.get(cell.id);if(!c)continue;
   const disposition=c.disposition.value;
   if(!["mapped","note","held","ignored"].includes(disposition))throw Error("Choose an explicit disposition for every source cell.");
   if(disposition==="mapped"){
    if(!c.field.value)throw Error("Choose a BFit field for every mapped cell.");
    decisions[cell.id]={disposition,field:c.field.value,value:rawValue(c,c.type.value)};
   }else if(disposition==="note"||disposition==="ignored"||disposition==="held"){
    const reason=c.reason.value.trim()||(disposition==="note"?"Retained as source context":"");
    if(!reason)throw Error("Every note, ignored or held cell needs an explicit reason.");
    decisions[cell.id]={disposition,reason};
   }
  }
  const revised=reviseWorkoutSourceIRCells(ir,decisions);
  if(!revised.ir)throw Error(revised.reason??"Cell decisions failed validation.");
  ir=revised.ir;
  renderRowDecisions();
  const build=el("button","Build reviewed Personal program candidate");build.type="button";build.id="build-universal-candidate";
  build.addEventListener("click",buildCandidate);rowsNode.append(build);
  statusNode.textContent="Cell decisions applied. Review the row classifications and explicit session labels, then build the candidate.";
 }catch(error){statusNode.textContent="Cell review incomplete: "+String(error?.message??error);}
}
function buildCandidate(){
 try{
  if(!nameInput.value.trim())throw Error("Enter a program name first.");
  const rowDecisions={},executionMetricBySourceRow={};
  for(const [index,row] of ir.rows.entries()){
   const c=rowControls.get(row.id);if(!c?.type.value)throw Error("Choose a classification for every source row.");
   const type=c.type.value;
   if(type==="ignore"){
    const ignored=ignoreWorkoutSourceIRRow(ir,row.id,"User explicitly excluded this complete source row.");
    if(!ignored.ir)throw Error(ignored.reason??"Row could not be ignored.");
    ir=ignored.ir;rowDecisions[row.id]={type:"ignore"};continue;
   }
   if(type==="blank"&&row.cells.some(cell=>cell.raw.trim()!==""))throw Error("A row with source content cannot be classified as blank.");
   const decision={type};
   if(["movement","rest","incomplete"].includes(type)){
    if(!c.session.value.trim())throw Error("Every nonblank row needs an explicit session label.");
    decision.sessionLabel=c.session.value.trim();
    decision.context={phase:c.phase.value.trim()||null,week:c.week.value.trim()||null,day:c.day.value.trim()||null,date:c.date.value||null};
   }
   rowDecisions[row.id]=decision;
   if(type==="movement"){
    if(!c.metric.value)throw Error("Choose an explicit execution metric for every movement row.");
    executionMetricBySourceRow[String(index+2)]=c.metric.value;
   }
  }
  const projection=projectWorkoutSourceIRForReview(ir);
  if(!projection.projection)throw Error(projection.reason??"Review projection failed.");
  const candidate=projectWorkoutReviewIntoProgramCandidate(projection.projection,{name:nameInput.value.trim(),rowDecisions});
  if(candidate.status!=="REVIEW_REQUIRED"||!candidate.candidate)throw Error(candidate.reason??JSON.stringify(candidate.details??[]));
  window.__bfitUniversalCandidate={candidate,executionMetricBySourceRow};
  const prep=el("button","Prepare this Personal program");prep.type="button";prep.id="prepare-universal-program";
  prep.addEventListener("click",prepareCandidate);rowsNode.append(prep);
  statusNode.textContent="Universal source review passed. "+candidate.candidate.sessions.length+" session(s) mapped. This is still review-only; press Prepare, then Save separately.";
 }catch(error){statusNode.textContent="Candidate blocked: "+String(error?.message??error);}
}
async function prepareCandidate(){
 try{
  const data=window.__bfitUniversalCandidate;if(!data)throw Error("Build the reviewed candidate first.");
  const result=prepareBrowserPersonalImportFromCandidate(data.candidate,{name:nameInput.value.trim(),idFactory:()=>"bfit_import_"+crypto.randomUUID(),executionMetricBySourceRow:data.executionMetricBySourceRow});
  if(result.status!=="READY_FOR_EXPLICIT_SAVE")throw Error(result.reason??"Personal record validation failed.");
  prepared=result;summary.textContent=result.program.name+" · "+result.program.sessions.length+" session(s) · "+result.program.sessions.reduce((n,s)=>n+s.movements.length,0)+" movement(s). Nothing has been saved.";
  savePanel.classList.remove("hidden");statusNode.textContent="Personal record validation passed. Saving remains a separate action.";
 }catch(error){statusNode.textContent="Preparation blocked: "+String(error?.message??error);}
}
async function save(){
 if(!prepared||busy)return;busy=true;saveButton.disabled=true;
 try{
  const authority=await inspectAuthority(indexedDB);if(authority.status!=="ready"||!authority.snapshot)throw Error("Personal local storage is not ready; nothing was saved.");
  const result=await savePreparedBrowserPersonalImport(prepared,{idb:indexedDB,expectedRevision:authority.snapshot.revision,inspectAuthority,mutateAuthority});
  if(!result.ok)throw Error(result.error??"Save readback did not confirm the program.");
  prepared=null;savePanel.classList.add("hidden");statusNode.textContent="Saved to this device's Personal library. Open My imported workouts in Personal to start the program.";
 }catch(error){statusNode.textContent="Save stopped safely: "+String(error?.message??error);}
 finally{busy=false;saveButton.disabled=false;}
}
button?.addEventListener("click",setupSource);
saveButton?.addEventListener("click",save);
nameInput?.addEventListener("input",invalidatePrepared);
fileInput?.addEventListener("change",()=>{invalidatePrepared();panel.classList.add("hidden");ir=null;});
sheetSelect?.addEventListener("change",()=>{invalidatePrepared();panel.classList.add("hidden");ir=null;});
rowsNode?.addEventListener("input",invalidatePrepared);
