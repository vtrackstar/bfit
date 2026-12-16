import { readDelimitedWorkoutFile } from "../shared/workout-import/browser-file-intake.mjs";
import { readBrowserXlsxFile } from "../shared/workout-import/browser-xlsx-reader.mjs";
import { assembleBrowserXlsxReviewDraft } from "../shared/workout-import/browser-xlsx-review-bridge.mjs";
import { readBrowserDocxFile } from "../shared/workout-import/browser-docx-reader.mjs";
import { assembleBrowserDocxReviewDraft } from "../shared/workout-import/browser-docx-review-bridge.mjs";
import { prepareBrowserPersonalImport, savePreparedBrowserPersonalImport } from "../shared/workout-import/browser-personal-import.mjs";
import { inspectAuthority, mutateAuthority } from "../runtime/common-transaction.fixture.mjs";

const byId = id => document.getElementById(id);
const fileInput=byId("workout-file"), programName=byId("program-name");
const sheetControls=byId("sheet-controls"), sheetSelect=byId("sheet-name");
const sessionControls=byId("session-controls"), defaultSession=byId("default-session");
const reviewButton=byId("review-file"), prepareButton=byId("prepare-program"), saveButton=byId("save-program");
const reviewPanel=byId("review-panel"), savePanel=byId("save-panel");
const reviewContent=byId("review-content"), statusNode=byId("status"), preparedSummary=byId("prepared-summary");
let selectedFile=null, workbook=null, documentInventory=null, currentDraft=null, currentPrepared=null;
let sessionInputs=new Map(), metricInputs=new Map();

function status(message){statusNode.textContent=String(message??"");}
function element(tag,text,className){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=String(text);
  if(className)node.className=className;
  return node;
}
function extension(file){return file.name.toLowerCase().match(/(\.[a-z0-9]+)$/)?.[1]??"";}
function optionsFor(file){
  const ext=extension(file);
  return ext===".csv"||ext===".tsv"?500_000:ext===".xlsx"||ext===".xlsm"?25_000_000:2_000_000;
}
function clearReview(){
  currentDraft=null;currentPrepared=null;metricInputs=new Map();
  reviewPanel.classList.add("hidden");savePanel.classList.add("hidden");
  reviewContent.replaceChildren();
}
function showSessionInputs(blocks){
  sessionInputs=new Map();sessionControls.replaceChildren();
  const tables=(blocks??[]).filter(b=>b.kind==="table");
  if(!tables.length){sessionControls.classList.add("hidden");return;}
  sessionControls.classList.remove("hidden");
  sessionControls.append(element("p","If a table does not include a session column, give it a clear label. Leave it blank when the table already identifies its session.","muted"));
  for(const block of tables){
    const wrap=element("div");
    const label=element("label","Table "+(block.order+1)+" session label");
    const input=element("input");input.type="text";input.maxLength=120;input.placeholder="e.g. Monday AM";
    label.append(input);wrap.append(label);sessionControls.append(wrap);sessionInputs.set(String(block.order),input);
  }
}
async function inspectSelectedFile(){
  selectedFile=fileInput.files?.[0]??null;workbook=null;documentInventory=null;clearReview();
  sheetControls.classList.add("hidden");sheetSelect.replaceChildren();sessionControls.classList.add("hidden");sessionControls.replaceChildren();
  if(!selectedFile){status("Choose a file to begin.");return;}
  if(selectedFile.size<1||selectedFile.size>optionsFor(selectedFile)){status("File is empty or exceeds the supported size limit.");return;}
  const ext=extension(selectedFile);
  try{
    if(ext===".xlsx"||ext===".xlsm"){
      workbook=await readBrowserXlsxFile(selectedFile);
      if(workbook.status!=="REVIEW_REQUIRED"){status(workbook.reason??"Workbook could not be reviewed.");return;}
      sheetControls.classList.remove("hidden");
      if(workbook.sheets.length>1){
        const placeholder=element("option","Choose a worksheet");placeholder.value="";sheetSelect.append(placeholder);
      }
      for(const sheet of workbook.sheets){
        const option=element("option",sheet.name);option.value=sheet.name;
        if(sheet.hidden)option.textContent += " (hidden)";
        sheetSelect.append(option);
      }
      if(workbook.sheets.length>1){sheetSelect.value="";status("Choose the worksheet you want to review. No sheet is selected automatically.");}
      else {sheetSelect.value=workbook.sheets[0]?.name??"";status("Workbook loaded. Press Review file to inspect its contents.");}
    }else if(ext===".docx"){
      documentInventory=await readBrowserDocxFile(selectedFile);
      if(documentInventory.status!=="REVIEW_REQUIRED"){status(documentInventory.reason??"Document could not be reviewed.");return;}
      showSessionInputs(documentInventory.blocks);
      status("Word document loaded. Add session labels to tables that do not already contain one, then press Review file.");
    }else if(ext===".csv"||ext===".tsv"){
      status("File loaded. Press Review file to inspect its rows.");
    }else{
      status("This browser import screen currently accepts CSV, TSV, XLSX, XLSM and DOCX files.");
    }
  }catch(error){status("File could not be reviewed: "+String(error?.message??error));}
}
function draftForDisplay(result,ext){
  if(result.status!=="REVIEW_REQUIRED")return {draft:null,reason:result.reason??"File needs correction before it can be assembled."};
  if(ext===".csv"||ext===".tsv")return {draft:result.draft?.draft??null,reason:result.reason};
  return {draft:result.draft??null,reason:result.reason};
}
async function reviewSelectedFile(){
  clearReview();
  if(!selectedFile){status("Choose a workout file first.");return;}
  const ext=extension(selectedFile),opts={defaultSessionLabel:defaultSession.value.trim()||undefined};
  try{
    let result;
    if(ext===".csv"||ext===".tsv")result=await readDelimitedWorkoutFile(selectedFile,opts);
    else if(ext===".xlsx"||ext===".xlsm"){
      if(workbook?.sheets?.length>1&&!sheetSelect.value){status("Choose a worksheet before continuing.");return;}
      result=await assembleBrowserXlsxReviewDraft(selectedFile,{...opts,sheetName:sheetSelect.value||undefined});
    }
    else if(ext===".docx"){
      const labels={};for(const [key,input] of sessionInputs)if(input.value.trim())labels[key]=input.value.trim();
      result=await assembleBrowserDocxReviewDraft(selectedFile,{...opts,sessionLabelByBlock:labels});
    }else{status("Unsupported file type.");return;}
    const view=draftForDisplay(result,ext);
    if(!view.draft){status(view.reason??"This file needs more review before it can be assembled.");return;}
    currentDraft=view.draft;
    renderDraft(currentDraft,result.workbook?.warnings??[]);
    reviewPanel.classList.remove("hidden");
    status("Review loaded. Confirm each movement's tracking method before preparing the Personal record.");
  }catch(error){status("Review stopped safely: "+String(error?.message??error));}
}
function movementCanUse(movement){
  const p=movement.prescription??{};
  const sourceMetric=String(movement.metric??"").toLowerCase();
  const supported=["","reps","rep","repetition","repetitions","loaded-reps","loaded-repetitions"].includes(sourceMetric);
  const hasReps=(p.reps!==undefined&&p.reps!==null)||(p.repsRange!==undefined&&p.repsRange!==null);
  const hasLoad=p.load&&typeof p.load==="object"&&Number.isFinite(p.load.value);
  if(!supported||!hasReps)return [];
  return [hasLoad?"loaded-repetitions":"repetitions"];
}
function renderDraft(draft,warnings=[]){
  reviewContent.replaceChildren();metricInputs=new Map();
  if(warnings.length){const warningPanel=element("div","","panel");warningPanel.append(element("strong","Workbook safety notes"));for(const warning of warnings)warningPanel.append(element("p",warning,"source"));reviewContent.append(warningPanel);}
  if(draft.sourceNotes?.length){
    const notes=element("div");notes.append(element("strong","Document notes"));
    for(const note of draft.sourceNotes)notes.append(element("p",note.text,"source"));
    reviewContent.append(notes);
  }
  for(const [sessionIndex,session] of draft.sessions.entries()){
    const section=element("section","", "panel");
    section.append(element("h3",session.sourceSessionLabel??("Session "+(sessionIndex+1))));
    const movementRows=new Set(session.movements.map(m=>m.sourceRow));
    for(const movement of session.movements){
      const item=element("div","","movement");
      item.append(element("strong",movement.exercise??movement.name??"Unnamed movement"));
      item.append(element("div","Source row "+movement.sourceRow+" · "+(movement.metric??"metric not specified"),"source"));
      item.append(element("div",JSON.stringify(movement.prescription??{}),"source"));
      const select=element("select");select.required=true;select.dataset.sourceRow=String(movement.sourceRow);
      const first=element("option","Choose tracking method");first.value="";select.append(first);
      const allowed=movementCanUse(movement);
      if(allowed.length){
        for(const value of allowed){const option=element("option",value==="loaded-repetitions"?"Track loaded reps":"Track repetitions");option.value=value;select.append(option);}
      }else{
        const option=element("option","Unsupported metric: held for later");option.value="";option.disabled=true;select.append(option);
      }
      metricInputs.set(String(movement.sourceRow),select);
      item.append(element("label","BFIT tracking method"));item.append(select);
      section.append(item);
    }
    for(const row of session.sourceRows??[]){
      if(movementRows.has(row.sourceRow))continue;
      const raw=(row.cells??row.source??[]).map(cell=>(cell.header??("Column "+cell.column))+": "+String(cell.raw??"")).join(" · ");
      const held=element("div","","movement");
      held.append(element("strong","Held source row "+row.sourceRow+" · "+row.dayType));
      held.append(element("div",raw||"Source row retained; no executable movement was created.","source"));
      section.append(held);
    }
    reviewContent.append(section);
  }
  if(draft.blankRows?.length)reviewContent.append(element("p",draft.blankRows.length+" blank source row(s) retained in provenance.","muted"));
  if(draft.unassignedRows?.length)reviewContent.append(element("p",draft.unassignedRows.length+" row(s) still need a session boundary.","muted"));
  prepareButton.disabled=false;
}
async function prepareProgram(){
  if(!selectedFile||!currentDraft){status("Review a file before preparing it.");return;}
  if(!programName.value.trim()){status("Enter a program name first.");return;}
  const executionMetricBySourceRow={};
  for(const [row,select] of metricInputs)if(select.value)executionMetricBySourceRow[row]=select.value;
  const ext=extension(selectedFile),opts={
    name:programName.value.trim(),defaultSessionLabel:defaultSession.value.trim()||undefined,
    sheetName:ext===".xlsx"||ext===".xlsm"?sheetSelect.value:undefined,
    sessionLabelByBlock:ext===".docx"?Object.fromEntries([...sessionInputs].filter(([,input])=>input.value.trim()).map(([key,input])=>[key,input.value.trim()])):undefined,
    executionMetricBySourceRow,
    idFactory:()=> "bfit_import_"+crypto.randomUUID()
  };
  try{
    currentPrepared=await prepareBrowserPersonalImport(selectedFile,opts);
    if(currentPrepared.status!=="READY_FOR_EXPLICIT_SAVE"){
      savePanel.classList.add("hidden");status(currentPrepared.reason??"This program still needs review. Unsupported movements have not been converted.");return;
    }
    preparedSummary.textContent=currentPrepared.program.name+" · "+currentPrepared.program.sessions.length+" session(s) · "+currentPrepared.program.sessions.reduce((n,s)=>n+s.movements.length,0)+" movement(s). Saving adds the reviewed program to your Personal library; it does not start a workout.";
    savePanel.classList.remove("hidden");
    status("Personal program record validated. Nothing has been saved yet.");
  }catch(error){status("Program preparation stopped safely: "+String(error?.message??error));}
}
async function saveProgram(){
  if(!currentPrepared||currentPrepared.status!=="READY_FOR_EXPLICIT_SAVE"){status("Prepare and review the program before saving.");return;}
  saveButton.disabled=true;
  try{
    const authority=await inspectAuthority(indexedDB);
    if(authority.status!=="ready"||!authority.snapshot){status("Personal local storage is not ready. No program was saved.");return;}
    const saved=await savePreparedBrowserPersonalImport(currentPrepared,{
      idb:indexedDB,expectedRevision:authority.snapshot.revision,inspectAuthority,mutateAuthority
    });
    if(!saved.ok){status(saved.error??"The save could not be confirmed. Review the program and try again.");return;}
    status("Saved to this device's Personal library. Revision "+saved.revision+". Open Personal to start a supported session.");
    savePanel.classList.add("hidden");
  }catch(error){status("Save failed safely: "+String(error?.message??error));}
  finally{saveButton.disabled=false;}
}
fileInput.addEventListener("change",inspectSelectedFile);
reviewButton.addEventListener("click",reviewSelectedFile);
prepareButton.addEventListener("click",prepareProgram);
saveButton.addEventListener("click",saveProgram);
