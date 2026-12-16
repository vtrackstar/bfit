import { readDelimitedWorkoutFile } from "../shared/workout-import/browser-file-intake.mjs";
import { readBrowserXlsxFile } from "../shared/workout-import/browser-xlsx-reader.mjs";
import { assembleBrowserXlsxReviewDraft } from "../shared/workout-import/browser-xlsx-review-bridge.mjs";
import { readBrowserDocxFile } from "../shared/workout-import/browser-docx-reader.mjs";
import { assembleBrowserDocxReviewDraft } from "../shared/workout-import/browser-docx-review-bridge.mjs";
import { prepareBrowserPersonalImport, savePreparedBrowserPersonalImport } from "../shared/workout-import/browser-personal-import.mjs";
import { inspectAuthority, mutateAuthority } from "../runtime/common-transaction.fixture.mjs";
import { approveReviewItem, approveSelectedReviewItems, approveAllEligibleReviewItems, rejectReviewItem, rejectSelectedReviewItems, confirmApprovedReviewSelection } from "../shared/workout-import/review-approval.mjs";

const byId = id => document.getElementById(id);
const fileInput=byId("workout-file"), programName=byId("program-name");
const sheetControls=byId("sheet-controls"), sheetSelect=byId("sheet-name");
const sessionControls=byId("session-controls"), defaultSession=byId("default-session");
const reviewButton=byId("review-file"), prepareButton=byId("prepare-program"), saveButton=byId("save-program");
const reviewPanel=byId("review-panel"), savePanel=byId("save-panel");
const reviewContent=byId("review-content"), statusNode=byId("status"), preparedSummary=byId("prepared-summary");
let selectedFile=null, workbook=null, documentInventory=null, currentDraft=null, currentPrepared=null;
let sessionInputs=new Map(), sessionLabelInputs=new Map(), rowSessionInputs=new Map(), exerciseNameInputs=new Map(), metricInputs=new Map(), reviewItems=[], selectedReviewRows=new Set(), confirmButton=null, currentApprovedRows=[];
let fileSelectionVersion=0, reviewRevision=0, reviewInProgress=false, prepareInProgress=false, saveInProgress=false;

function status(message){statusNode.textContent=String(message??"");}
function invalidatePreparedProgram(message){
  if(!currentPrepared)return;
  currentPrepared=null;savePanel.classList.add("hidden");prepareButton.disabled=!currentApprovedRows.length;
  status(message);
}
function requireFreshReview(message){
  clearReview();reviewButton.disabled=!selectedFile;
  status(message);
}
function setSourceControlsDisabled(disabled){
  for(const control of [fileInput,programName,sheetSelect,defaultSession,reviewButton])control.disabled=disabled;
  for(const control of sessionControls.querySelectorAll("input,select,button"))control.disabled=disabled;
  for(const control of reviewContent.querySelectorAll("input,select,button"))control.disabled=disabled;
}
function element(tag,text,className){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=String(text);
  if(className)node.className=className;
  return node;
}
function extension(file){return file.name.toLowerCase().match(/(\.[a-z0-9]+)$/)?.[1]??"";}
function optionsFor(file){
  const ext=extension(file);
  if(ext===".csv"||ext===".tsv")return 500_000;
  if(ext===".xlsx"||ext===".xlsm")return 2_000_000;
  if(ext===".docx")return 2_000_000;
  return 0;
}
function clearReview(){
  reviewRevision++;
  currentDraft=null;currentPrepared=null;sessionLabelInputs=new Map();rowSessionInputs=new Map();exerciseNameInputs=new Map();metricInputs=new Map();reviewItems=[];selectedReviewRows=new Set();confirmButton=null;currentApprovedRows=[];
  prepareButton.disabled=true;saveButton.disabled=false;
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
    input.addEventListener("input",()=>{if(currentDraft||currentPrepared)requireFreshReview("Table session label changed. Press Review file to rebuild the review with the new grouping.");});
    label.append(input);wrap.append(label);sessionControls.append(wrap);sessionInputs.set(String(block.order),input);
  }
}
async function inspectSelectedFile(){
  const selectionVersion=++fileSelectionVersion;
  reviewButton.disabled=true;
  selectedFile=fileInput.files?.[0]??null;workbook=null;documentInventory=null;clearReview();
  sheetControls.classList.add("hidden");sheetSelect.replaceChildren();sessionControls.classList.add("hidden");sessionControls.replaceChildren();
  if(!selectedFile){status("Choose a file to begin.");return;}
  if(selectedFile.size<1||selectedFile.size>optionsFor(selectedFile)){status("File is empty or exceeds the supported size limit.");return;}
  const ext=extension(selectedFile);
  try{
    if(ext===".xlsx"||ext===".xlsm"){
      const inspectedWorkbook=await readBrowserXlsxFile(selectedFile,{inventoryOnly:true});
      if(selectionVersion!==fileSelectionVersion)return;
      workbook=inspectedWorkbook;
      if(workbook.status!=="REVIEW_REQUIRED"){status(workbook.reason??"Workbook could not be reviewed.");return;}
      sheetControls.classList.remove("hidden");
      const visibleSheets=workbook.sheets.filter(sheet=>!sheet.hidden);
      if(visibleSheets.length>1){const placeholder=element("option","Choose a worksheet");placeholder.value="";sheetSelect.append(placeholder);}
      for(const sheet of workbook.sheets){
        const option=element("option",sheet.name);option.value=sheet.name;
        if(sheet.hidden){option.textContent += " (hidden)";option.disabled=true;}
        sheetSelect.append(option);
      }
      const safetyNotes=workbook.warnings?.join(" ")??"";
      if(visibleSheets.length>1){
        sheetSelect.value="";
        status("Choose the worksheet you want to review. Hidden worksheets are not selected automatically. "+safetyNotes);
        reviewButton.disabled=false;
      }else if(visibleSheets.length===1){
        sheetSelect.value=visibleSheets[0].name;
        status("Workbook loaded. Press Review file to inspect its selected worksheet. "+safetyNotes);
        reviewButton.disabled=false;
      }else{
        status("This workbook has no visible worksheets. Hidden worksheets are not imported automatically. "+safetyNotes);
        reviewButton.disabled=true;
      }
    }else if(ext===".docx"){
      const inspectedDocument=await readBrowserDocxFile(selectedFile);
      if(selectionVersion!==fileSelectionVersion)return;
      documentInventory=inspectedDocument;
      if(documentInventory.status!=="REVIEW_REQUIRED"){status(documentInventory.reason??"Document could not be reviewed.");return;}
      showSessionInputs(documentInventory.blocks);
      status("Word document loaded. You can label whole tables now or assign ungrouped rows individually during review.");
      reviewButton.disabled=false;
    }else if(ext===".csv"||ext===".tsv"){
      status("File loaded. Press Review file to inspect its rows.");
      reviewButton.disabled=false;
    }else{
      status("This browser import screen currently accepts CSV, TSV, XLSX, XLSM and DOCX files.");
    }
  }catch(error){if(selectionVersion===fileSelectionVersion)status("File could not be reviewed: "+String(error?.message??error));}
}
function draftForDisplay(result,ext){
  if(result.status!=="REVIEW_REQUIRED"){
    const normalized=result.details?.normalized??null;
    return {draft:null,reason:normalized?.reason??result.reason??"File needs correction before it can be assembled.",layout:normalized?.layout??null,sourceEvidence:normalized?.sourceEvidence??[]};
  }
  if(ext===".csv"||ext===".tsv")return {draft:result.draft?.draft??null,reason:result.draft?.reason??result.reason};
  return {draft:result.draft??null,reason:result.reason};
}
function renderHeldLayout(view){
  const titles={
    "weekly-phase-calendar":"Weekly training calendar",
    "weekly-am-pm-routine-matrix":"AM/PM weekly routine matrix",
    "dual-table-daily-detail":"Two-table daily plan",
    "multi-population-repeated-workout-blocks":"Multiple population tiers"
  };
  reviewContent.replaceChildren();
  const section=element("section","","panel");
  section.append(element("h3",titles[view.layout]??"Layout-specific review required"));
  section.append(element("p",view.reason??"This workbook layout needs a dedicated review before it can be imported."));
  section.append(element("p","No sessions or movements were created from this worksheet. Its source structure was retained for review, and nothing has been saved.","muted"));
  const allEvidence=view.sourceEvidence??[];
  const evidence=allEvidence.length>12?[...allEvidence.slice(0,5),...allEvidence.slice(-7)]:allEvidence;
  if(evidence.length){
    section.append(element("strong","Sample source cells"));
    const list=element("ul");
    for(const cell of evidence)list.append(element("li",String(cell.address??"Source cell")+" · "+String(cell.value??"").slice(0,180)));
    section.append(list);
  }
  reviewContent.append(section);
  reviewPanel.classList.remove("hidden");
}
async function reviewSelectedFile(){
  if(reviewInProgress||prepareInProgress||saveInProgress)return;
  clearReview();
  const file=selectedFile,selectionVersion=fileSelectionVersion,revision=reviewRevision;
  if(!file){status("Choose a workout file first.");return;}
  reviewInProgress=true;reviewButton.disabled=true;setSourceControlsDisabled(true);
  const ext=extension(file),opts={defaultSessionLabel:defaultSession.value.trim()||undefined};
  try{
    let result;
    if(ext===".csv"||ext===".tsv")result=await readDelimitedWorkoutFile(file,opts);
    else if(ext===".xlsx"||ext===".xlsm"){
      if(workbook?.sheets?.length>1&&!sheetSelect.value){status("Choose a worksheet before continuing.");return;}
      result=await assembleBrowserXlsxReviewDraft(file,{...opts,sheetName:sheetSelect.value||undefined});
    }
    else if(ext===".docx"){
      const labels={};for(const [key,input] of sessionInputs)if(input.value.trim())labels[key]=input.value.trim();
      result=await assembleBrowserDocxReviewDraft(file,{...opts,sessionLabelByBlock:labels});
    }else{status("Unsupported file type.");return;}
    if(selectionVersion!==fileSelectionVersion||file!==selectedFile||revision!==reviewRevision)return;
    const view=draftForDisplay(result,ext);
    if(!view.draft){
      if(view.layout){renderHeldLayout(view);status("This workbook was held safely for layout-specific review. Nothing was saved.");}
      else status(view.reason??"This file needs more review before it can be assembled.");
      return;
    }
    currentDraft=view.draft;
    renderDraft(currentDraft);
    reviewPanel.classList.remove("hidden");
    status("Review loaded. Assign missing session labels, confirm supported tracking methods, then approve or reject each source row.");
  }catch(error){if(selectionVersion===fileSelectionVersion&&file===selectedFile)status("Review stopped safely: "+String(error?.message??error));}
  finally{
    reviewInProgress=false;setSourceControlsDisabled(false);
    if(selectionVersion===fileSelectionVersion&&file===selectedFile)reviewButton.disabled=false;
  }
}
function movementCanUse(movement){
  const p=movement.prescription??{};
  const sourceMetric=String(movement.metric??"").toLowerCase();
  const hasReps=(p.reps!==undefined&&p.reps!==null)||(p.repsRange!==undefined&&p.repsRange!==null);
  const hasLoad=p.load&&typeof p.load==="object"&&Number.isFinite(p.load.value);
  if(["","reps","rep","repetition","repetitions","loaded-reps","loaded-repetitions"].includes(sourceMetric)&&hasReps){
    return [hasLoad?"loaded-repetitions":"repetitions"];
  }
  const hasTarget=p.target&&typeof p.target==="object"&&Number.isFinite(p.target.value)&&typeof p.target.unit==="string";
  const hasDistance=p.distance&&typeof p.distance==="object"&&Number.isFinite(p.distance.value)&&typeof p.distance.unit==="string";
  const hasHold=p.hold&&typeof p.hold==="object"&&Number.isFinite(p.hold.value)&&typeof p.hold.unit==="string";
  const hasSets=(p.sets!==undefined&&p.sets!==null)||(p.setsRange!==undefined&&p.setsRange!==null);
  if(!hasSets)return [];
  const options=[];
  if(sourceMetric==="time"&&hasTarget)options.push(hasDistance?"sprint-time":"elapsed-time");
  if(sourceMetric==="distance"&&hasTarget)options.push("distance");
  if(hasHold)options.push("hold-duration");
  return [...new Set(options)];
}
function syncReviewItems(){
  reviewItems=reviewItems.map(item=>{
    const exerciseInput=exerciseNameInputs.get(String(item.sourceRow));
    const exerciseCorrected=!!exerciseInput?.value.trim();
    const sourceIssues=(item.sourceIssues??[]).filter(issue=>!(item.requiresExercise&&exerciseCorrected&&["MISSING_EXERCISE","MISSING_EXERCISE_OR_EXPLICIT_DAY_TYPE"].includes(issue.code)));
    const blockers=sourceIssues.map(issue=>"Resolve source issue: "+issue.code);
    if(item.requiresExercise&&!exerciseCorrected)blockers.push("Enter an exercise name");
    if(item.requiresMetricMapping&&!metricInputs.get(String(item.sourceRow))?.value)blockers.push("Choose a supported BFit tracking method");
    const sessionInput=rowSessionInputs.get(String(item.sourceRow));
    if(sessionInput&&!sessionInput.value.trim())blockers.push("Assign a session label");
    if(Number.isInteger(item.sessionIndex)&&!sessionLabelInputs.get(String(item.sessionIndex))?.value.trim())blockers.push("Enter a session label for this session");
    return {...item,blockers};
  });
}
function invalidateReviewConfirmation(message,{resetApprovals=false,sourceRow=null,sessionIndex=null}={}){
  reviewRevision++;
  currentApprovedRows=[];
  currentPrepared=null;
  savePanel.classList.add("hidden");
  prepareButton.disabled=true;
  if(resetApprovals){
    reviewItems=reviewItems.map(item=>{
      const affected=sourceRow!==null?item.sourceRow===sourceRow:sessionIndex!==null?item.sessionIndex===sessionIndex:true;
      return affected&&item.status==="approved"?{...item,status:"pending"}:item;
    });
    const statuses=new Map(reviewItems.map(item=>[item.id,item.status]));
    for(const node of reviewContent.querySelectorAll("[data-review-status]")){
      node.textContent="Review status: "+(statuses.get(node.dataset.reviewStatus)??"pending");
    }
  }
  if(message)status(message);
}
function renderDraft(draft){
  const previousMappings=new Map([...metricInputs].map(([row,select])=>[row,select.value]));
  const previousExerciseNames=new Map([...exerciseNameInputs].map(([row,input])=>[row,input.value]));
  const previousStatuses=new Map(reviewItems.map(item=>[item.id,item.status]));
  const previousSessionLabels=new Map([...rowSessionInputs].map(([row,input])=>[row,input.value]));
  const previousSessionGroupLabels=new Map([...sessionLabelInputs].map(([index,input])=>[index,input.value]));
  reviewContent.replaceChildren();sessionLabelInputs=new Map();metricInputs=new Map();rowSessionInputs=new Map();exerciseNameInputs=new Map();reviewItems=[];selectedReviewRows=new Set();
  if(draft.sourceNotes?.length){
    const notes=element("div");notes.append(element("strong","Source notes"));
    for(const note of draft.sourceNotes)notes.append(element("p",note.text,"source"));
    reviewContent.append(notes);
  }
  const renderRow=(movement,container,{requiresSession=false,requiresMetric=true,requiresExercise=false,contextText="",sessionIndex=null}={})=>{
    const sourceRow=movement.sourceRow,rowId="row-"+sourceRow;
    const item=element("div","","movement");
    const title=movement.exercise??movement.name??(requiresExercise?"Movement name needed":movement.dayType==="rest"?"Rest day":movement.dayType==="incomplete"?"Incomplete session row":"Unassigned source row");
    const titleNode=element("strong",title);item.append(titleNode);
    item.append(element("div","Source row "+sourceRow+" · "+(movement.metric??movement.dayType??"metric not specified")+(contextText?" · "+contextText:""),"source"));
    if(movement.prescription&&Object.keys(movement.prescription).length)item.append(element("div",JSON.stringify(movement.prescription),"source"));
    const sourceCells=movement.source??[];const sourceSummary=sourceCells.map(cell=>{const locator=cell.address??(Number.isInteger(cell.sourceTableRow)?"Table "+(Number.isInteger(cell.sourceBlock)?cell.sourceBlock+1:"")+" row "+cell.sourceTableRow+" col "+cell.column:"Column "+cell.column);return locator+" · "+(cell.header||"Source")+": "+String(cell.raw??"");}).filter(x=>!x.endsWith(": ")).join(" · ");
    if(sourceSummary)item.append(element("div","Original cells: "+sourceSummary.slice(0,700),"source"));
    if(movement.reviewIssues?.length)item.append(element("div","Needs correction before approval: "+movement.reviewIssues.map(issue=>issue.code).join(", "),"source"));
    if(requiresSession){
      const label=element("label","Assign this row to a session");
      const input=element("input");input.type="text";input.maxLength=120;input.placeholder="e.g. Monday AM";input.dataset.sessionSourceRow=String(sourceRow);
      if(previousSessionLabels.has(String(sourceRow)))input.value=previousSessionLabels.get(String(sourceRow));
      rowSessionInputs.set(String(sourceRow),input);
      input.addEventListener("input",()=>invalidateReviewConfirmation("Session grouping changed. The affected row needs approval again.",{resetApprovals:true,sourceRow}));
      label.append(input);item.append(label);
    }
    if(requiresExercise){
      const label=element("label","Exercise name");
      const input=element("input");input.type="text";input.maxLength=120;input.placeholder="Enter the movement name";input.dataset.exerciseSourceRow=String(sourceRow);
      if(previousExerciseNames.has(String(sourceRow)))input.value=previousExerciseNames.get(String(sourceRow));
      exerciseNameInputs.set(String(sourceRow),input);
      input.addEventListener("input",()=>{titleNode.textContent=input.value.trim()||"Movement name needed";invalidateReviewConfirmation("Exercise correction changed. The affected row needs approval again.",{resetApprovals:true,sourceRow});});
      label.append(input);item.append(label);
    }
    if(requiresMetric){
      const select=element("select");select.required=true;select.dataset.sourceRow=String(sourceRow);
      const first=element("option","Choose tracking method");first.value="";select.append(first);
      const allowed=movementCanUse(movement);
      if(allowed.length){
        const labels={"repetitions":"Track repetitions","loaded-repetitions":"Track loaded reps","distance":"Track distance","elapsed-time":"Track elapsed time","hold-duration":"Track hold duration","sprint-time":"Track sprint time at the prescribed distance"};
        for(const value of allowed){const option=element("option",labels[value]??value);option.value=value;select.append(option);}
      }else{
        const option=element("option","Unsupported metric: held for later");option.value="";option.disabled=true;select.append(option);
      }
      if(previousMappings.has(String(sourceRow)))select.value=previousMappings.get(String(sourceRow));
      metricInputs.set(String(sourceRow),select);
      select.addEventListener("change",()=>invalidateReviewConfirmation("Tracking method changed. The affected row needs approval again before preparing the program.",{resetApprovals:true,sourceRow}));
      const mappingLabel=element("label","BFIT tracking method");mappingLabel.append(select);item.append(mappingLabel);
    }
    const reviewStatus=element("div","Review status: "+(previousStatuses.get(rowId)??"pending"),"source");reviewStatus.dataset.reviewStatus=rowId;item.append(reviewStatus);
    const rowActions=element("div","","actions");
    const approve=element("button",requiresMetric?"Approve this movement":"Approve this source row");approve.type="button";
    approve.addEventListener("click",()=>{
      syncReviewItems();reviewItems=approveReviewItem(reviewItems,rowId);invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");renderDraft(currentDraft);
    });
    const reject=element("button",requiresMetric?"Reject this movement":"Reject this source row");reject.type="button";reject.className="secondary";
    reject.addEventListener("click",()=>{
      syncReviewItems();reviewItems=rejectReviewItem(reviewItems,rowId);invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");renderDraft(currentDraft);
    });
    rowActions.append(approve,reject);item.append(rowActions);
    const selection=element("label","Select for bulk action");const check=element("input");check.type="checkbox";check.dataset.reviewSelect=String(sourceRow);
    check.addEventListener("change",()=>{if(check.checked)selectedReviewRows.add(sourceRow);else selectedReviewRows.delete(sourceRow);});
    selection.append(check);item.append(selection);
    container.append(item);
    const blockers=[];
    if(requiresMetric)blockers.push("Choose a supported BFit tracking method");
    if(requiresSession)blockers.push("Assign a session label");
    reviewItems.push({id:rowId,sourceRow,sessionIndex,requiresExercise,requiresMetricMapping:requiresMetric,sourceIssues:movement.reviewIssues??[],blockers,status:previousStatuses.get(rowId)??"pending"});
  };
  for(const [sessionIndex,session] of draft.sessions.entries()){
    const section=element("section","","panel");
    const heading=element("h3",session.sourceSessionLabel??("Session "+(sessionIndex+1)));
    section.append(heading);
    const sessionLabel=element("label","Session label");
    const sessionInput=element("input");sessionInput.type="text";sessionInput.maxLength=120;sessionInput.placeholder="e.g. Monday AM";
    sessionInput.value=previousSessionGroupLabels.get(String(sessionIndex))??session.sourceSessionLabel??"";
    sessionInput.dataset.sessionIndex=String(sessionIndex);
    sessionLabelInputs.set(String(sessionIndex),sessionInput);
    sessionInput.addEventListener("input",()=>{heading.textContent=sessionInput.value.trim()||("Session "+(sessionIndex+1));invalidateReviewConfirmation("Session label changed. Every affected row needs approval again.",{resetApprovals:true,sessionIndex});});
    sessionLabel.append(sessionInput);section.append(sessionLabel);
    const sessionActions=element("div","","actions");
    const approveSession=element("button","Approve eligible rows in this session");approveSession.type="button";
    approveSession.addEventListener("click",()=>{
      syncReviewItems();
      const ids=reviewItems.filter(x=>session.sourceRows.some(row=>row.sourceRow===x.sourceRow)&&!x.blockers.length).map(x=>x.id);
      if(ids.length)reviewItems=approveSelectedReviewItems(reviewItems,ids);
      invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");
      renderDraft(currentDraft);
    });
    sessionActions.append(approveSession);section.append(sessionActions);
    const movementRows=new Set(session.movements.map(m=>m.sourceRow));
    for(const movement of session.movements)renderRow(movement,section,{requiresMetric:true,sessionIndex});
    for(const row of session.sourceRows??[]){
      if(movementRows.has(row.sourceRow))continue;
      const raw=(row.cells??row.source??[]).map(cell=>(cell.header??("Column "+cell.column))+": "+String(cell.raw??"")).join(" · ");
      const needsExercise=row.dayType==="incomplete"||(row.reviewIssues??[]).some(issue=>issue.code==="MISSING_EXERCISE");
      renderRow({...row,source:row.source??row.cells??[]},section,{requiresMetric:needsExercise,requiresExercise:needsExercise,contextText:raw,sessionIndex});
    }
    reviewContent.append(section);
  }
  if(draft.unassignedRows?.length){
    const unassigned=element("section","","panel");
    unassigned.append(element("h3","Rows needing a session label"),element("p","These rows were extracted, not discarded. Assign each to a session, choose a supported tracking method when applicable, then approve or reject it.","muted"));
    for(const entry of draft.unassignedRows){
      const context=entry.sourceContext?.day??entry.sourceContext?.date??"Day/date not supplied";
      const needsExercise=entry.item.dayType==="incomplete"||(entry.item.reviewIssues??[]).some(issue=>issue.code==="MISSING_EXERCISE");
      renderRow(entry.item,unassigned,{requiresSession:true,requiresMetric:entry.item.dayType==="training"||needsExercise,requiresExercise:needsExercise,contextText:context});
    }
    reviewContent.append(unassigned);
  }
  const bulk=element("section","","panel");
  const approveSelected=element("button","Approve selected eligible rows");approveSelected.type="button";
  approveSelected.addEventListener("click",()=>{
    syncReviewItems();const ids=reviewItems.filter(x=>selectedReviewRows.has(x.sourceRow)).map(x=>x.id);
    if(ids.length)reviewItems=approveSelectedReviewItems(reviewItems,ids);
    invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");
    renderDraft(currentDraft);
  });
  const rejectSelected=element("button","Reject selected rows");rejectSelected.type="button";rejectSelected.className="secondary";
  rejectSelected.addEventListener("click",()=>{
    syncReviewItems();const ids=reviewItems.filter(x=>selectedReviewRows.has(x.sourceRow)).map(x=>x.id);
    if(ids.length)reviewItems=rejectSelectedReviewItems(reviewItems,ids);
    invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");
    renderDraft(currentDraft);
  });
  const approveAll=element("button","Approve all eligible rows");approveAll.type="button";
  approveAll.addEventListener("click",()=>{syncReviewItems();reviewItems=approveAllEligibleReviewItems(reviewItems);invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");renderDraft(currentDraft);});
  bulk.append(approveSelected,rejectSelected,approveAll);reviewContent.append(bulk);
  if(draft.blankRows?.length)reviewContent.append(element("p",draft.blankRows.length+" blank source row(s) retained in provenance.","muted"));
  confirmButton=element("button","Confirm reviewed selection");confirmButton.type="button";
  confirmButton.addEventListener("click",()=>{
    syncReviewItems();const result=confirmApprovedReviewSelection(reviewItems);
    if(result.status!=="CONFIRMED_FOR_SAVE"){status("Resolve every source row by approving or rejecting it. Assign missing session labels and supported tracking methods; unsupported movements remain blocked.");return;}
    currentApprovedRows=result.approvedIds.map(id=>Number(id.slice(4)));
    status("Review selection confirmed. Approved source rows: "+currentApprovedRows.length+". Rejected: "+result.rejectedIds.length+". Prepare the selected rows when ready.");
    prepareButton.disabled=false;
  });
  reviewContent.append(confirmButton);
  const approveState=element("p","Approve individually, by session, selected rows, or all eligible rows. Reject anything you do not want included. Then confirm the selection.","muted");
  reviewContent.prepend(approveState);
  prepareButton.disabled=true;
}
async function prepareProgram(){
  if(prepareInProgress||reviewInProgress||saveInProgress)return;
  if(!selectedFile||!currentDraft){status("Review a file before preparing it.");return;}
  if(!programName.value.trim()){status("Enter a program name first.");return;}
  const file=selectedFile,selectionVersion=fileSelectionVersion,revision=reviewRevision,name=programName.value.trim();
  currentPrepared=null;savePanel.classList.add("hidden");
  prepareInProgress=true;prepareButton.disabled=true;setSourceControlsDisabled(true);
  const executionMetricBySourceRow={};
  for(const [row,select] of metricInputs)if(select.value)executionMetricBySourceRow[row]=select.value;
  const ext=extension(selectedFile),opts={
    name,defaultSessionLabel:defaultSession.value.trim()||undefined,
    sheetName:ext===".xlsx"||ext===".xlsm"?sheetSelect.value:undefined,
    sessionLabelByBlock:ext===".docx"?Object.fromEntries([...sessionInputs].filter(([,input])=>input.value.trim()).map(([key,input])=>[key,input.value.trim()])):undefined,
    exerciseBySourceRow:Object.fromEntries([...exerciseNameInputs].filter(([,input])=>input.value.trim()).map(([key,input])=>[key,input.value.trim()])),
    sessionBySourceRow:(()=>{
      const mapping=Object.fromEntries([...rowSessionInputs].filter(([,input])=>input.value.trim()).map(([key,input])=>[key,input.value.trim()]));
      for(const [index,input] of sessionLabelInputs){
        const label=input.value.trim(),session=currentDraft.sessions[Number(index)];
        if(label&&session)for(const row of session.sourceRows??[])mapping[String(row.sourceRow)]=label;
      }
      return mapping;
    })(),
    executionMetricBySourceRow,
    approvedSourceRows:currentApprovedRows,
    idFactory:()=> "bfit_import_"+crypto.randomUUID()
  };
  try{
    const prepared=await prepareBrowserPersonalImport(file,opts);
    if(selectionVersion!==fileSelectionVersion||file!==selectedFile||revision!==reviewRevision||name!==programName.value.trim()){
      currentPrepared=null;savePanel.classList.add("hidden");status("Review inputs changed during preparation. Confirm the current review and prepare it again.");return;
    }
    currentPrepared=prepared;
    if(currentPrepared.status!=="READY_FOR_EXPLICIT_SAVE"){
      savePanel.classList.add("hidden");status(currentPrepared.reason??"This program still needs review. Unsupported movements have not been converted.");return;
    }
    preparedSummary.textContent=currentPrepared.program.name+" · "+currentPrepared.program.sessions.length+" session(s) · "+currentPrepared.program.sessions.reduce((n,s)=>n+s.movements.length,0)+" movement(s). After saving, open My imported workouts in Personal to start a session and track your sets.";
    savePanel.classList.remove("hidden");
    status("Personal program record validated. Nothing has been saved yet.");
  }catch(error){status("Program preparation stopped safely: "+String(error?.message??error));}
  finally{prepareInProgress=false;setSourceControlsDisabled(false);if(selectionVersion===fileSelectionVersion&&file===selectedFile&&revision===reviewRevision)prepareButton.disabled=!currentApprovedRows.length;}
}
async function saveProgram(){
  if(saveInProgress||prepareInProgress||reviewInProgress)return;
  if(!currentPrepared||currentPrepared.status!=="READY_FOR_EXPLICIT_SAVE"){status("Prepare and review the program before saving.");return;}
  const prepared=currentPrepared;
  saveInProgress=true;saveButton.disabled=true;setSourceControlsDisabled(true);
  const prepareWasDisabled=prepareButton.disabled;prepareButton.disabled=true;
  try{
    const authority=await inspectAuthority(indexedDB);
    if(authority.status!=="ready"||!authority.snapshot){status("Personal local storage is not ready. No program was saved.");return;}
    const saved=await savePreparedBrowserPersonalImport(prepared,{
      idb:indexedDB,expectedRevision:authority.snapshot.revision,inspectAuthority,mutateAuthority
    });
    if(!saved.ok){status(saved.error??"The save could not be confirmed. Review the program and try again.");return;}
    currentPrepared=null;currentApprovedRows=[];prepareButton.disabled=true;
    status("Saved to this device's Personal library. Open My imported workouts in Personal to start a session and track your sets.");
    savePanel.classList.add("hidden");
  }catch(error){status("Save failed safely: "+String(error?.message??error));}
  finally{saveInProgress=false;setSourceControlsDisabled(false);saveButton.disabled=false;prepareButton.disabled=currentPrepared?prepareWasDisabled:true;}
}
programName.addEventListener("input",()=>invalidatePreparedProgram("Program name changed. Prepare the reviewed program again before saving."));
defaultSession.addEventListener("input",()=>{if(currentDraft||currentPrepared)requireFreshReview("Default session label changed. Press Review file to rebuild the review with the new grouping.");});
fileInput.addEventListener("change",inspectSelectedFile);
sheetSelect.addEventListener("change",()=>{
  fileSelectionVersion++;
  clearReview();
  reviewButton.disabled=!sheetSelect.value;
  status(sheetSelect.value?"Worksheet changed. Press Review file to inspect this worksheet.":"Choose a worksheet before continuing.");
});
reviewButton.addEventListener("click",reviewSelectedFile);
prepareButton.addEventListener("click",prepareProgram);
saveButton.addEventListener("click",saveProgram);
