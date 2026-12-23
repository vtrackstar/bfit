import { attachExerciseLibraryPicker } from "../shared/workout-import/manual-workout-candidate.mjs";
import { readDelimitedWorkoutFile } from "../shared/workout-import/browser-file-intake.mjs";
import { readBrowserXlsxFile } from "../shared/workout-import/browser-xlsx-reader.mjs";
import { assembleBrowserXlsxReviewDraft } from "../shared/workout-import/browser-xlsx-review-bridge.mjs";
import { readBrowserDocxFile } from "../shared/workout-import/browser-docx-reader.mjs";
import { assembleBrowserDocxReviewDraft } from "../shared/workout-import/browser-docx-review-bridge.mjs";
import { assembleBrowserRecreationalRunningDocxReview } from "../shared/workout-import/browser-recreational-running-docx-review.mjs";
import { prepareBrowserPersonalImport, prepareReviewedPersonalProgramCandidate, savePreparedBrowserPersonalImport } from "../shared/workout-import/browser-personal-import.mjs";
import { inspectGuestAuthority as inspectAuthority, mutateGuestAuthority as mutateAuthority } from "../runtime/guest-record-authority.mjs";
import { approveReviewItem, approveSelectedReviewItems, approveAllEligibleReviewItems, rejectReviewItem, rejectSelectedReviewItems, confirmApprovedReviewSelection } from "../shared/workout-import/review-approval.mjs";
import { createTrainingPlanNativeConversionCandidate } from "../shared/workout-import/training-plan-native-conversion-candidate.mjs";
import { createTrainingPlanPersonalProgramCandidate } from "../shared/workout-import/training-plan-personal-program-candidate.mjs";
import { interpretDailyColumnTrainingPlanSheet } from "../shared/workout-import/interpret-daily-column-training-plan-xlsx.mjs";
import { createTrainingPlanProgramCandidate } from "../shared/workout-import/training-plan-program-candidate.mjs";
import { interpretWeeklyCalendarTrainingPlanSheet } from "../shared/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs";
import { interpretSimpleWeeklyScheduleSheet } from "../shared/workout-import/interpret-simple-weekly-schedule-xlsx.mjs";

const byId = id => document.getElementById(id);
const fileInput=byId("workout-file"), programName=byId("program-name"), importProfile=byId("import-profile");
const sheetControls=byId("sheet-controls"), sheetSelect=byId("sheet-name");
const sessionControls=byId("session-controls"), defaultSession=byId("default-session");
const reviewButton=byId("review-file"), prepareButton=byId("prepare-program"), saveButton=byId("save-program");
reviewButton.disabled=true;
const reviewPanel=byId("review-panel"), savePanel=byId("save-panel");
const reviewContent=byId("review-content"), statusNode=byId("status"), preparedSummary=byId("prepared-summary");
const successPanel=byId("import-success"), successSummary=byId("import-success-summary");
let selectedFile=null, workbook=null, documentInventory=null, currentDraft=null, currentPrepared=null, fileInspectionVersion=0;
let sessionInputs=new Map(), sessionLabelInputs=new Map(), rowSessionInputs=new Map(), exerciseNameInputs=new Map(), metricInputs=new Map(), reviewItems=[], selectedReviewRows=new Set(), confirmButton=null, currentApprovedRows=[];
let trainingPlanReviewItems=[], trainingPlanReviewConfirmed=false,trainingPlanMappingItems=[],trainingPlanMappingConfirmed=false,refreshTrainingPlanMappingReview=null;
let trainingPlanProgramCandidate=null,trainingPlanPersonalProgramCandidate=null,trainingPlanExecutionMetricBySourceRow={},trainingPlanNativeNameInputs=new Map(),trainingPlanNativeMetricInputs=new Map(),trainingPlanNativeMappingGroups=new Map();

function status(message){statusNode.textContent=String(message??"");}
function trainingPlanMappingKey(row){
  const label=String(row.label??"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
  return label?label:"source-row:"+String(row.sourceRow);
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
  return 2_000_000;
}
function sizeLimitLabel(file){
  const ext=extension(file);
  return ext===".csv"||ext===".tsv"?"500 KB":(ext===".xlsx"||ext===".xlsm")?"2 MB":"2 MB";
}
function clearReview(){
  currentDraft=null;currentPrepared=null;sessionLabelInputs=new Map();rowSessionInputs=new Map();exerciseNameInputs=new Map();metricInputs=new Map();reviewItems=[];selectedReviewRows=new Set();confirmButton=null;currentApprovedRows=[];trainingPlanReviewItems=[];trainingPlanReviewConfirmed=false;trainingPlanMappingItems=[];trainingPlanMappingConfirmed=false;refreshTrainingPlanMappingReview=null;trainingPlanProgramCandidate=null;trainingPlanPersonalProgramCandidate=null;trainingPlanExecutionMetricBySourceRow={};trainingPlanNativeNameInputs=new Map();trainingPlanNativeMetricInputs=new Map();trainingPlanNativeMappingGroups=new Map();
  reviewPanel.classList.add("hidden");savePanel.classList.add("hidden");successPanel.classList.add("hidden");prepareButton.disabled=false;saveButton.disabled=false;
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
  const inspectionVersion=++fileInspectionVersion;
  reviewButton.disabled=true;
  selectedFile=fileInput.files?.[0]??null;workbook=null;documentInventory=null;clearReview();
  const selectedFileName=byId("selected-file-name");
  if(selectedFileName)selectedFileName.textContent=selectedFile?"Selected file: "+selectedFile.name:"No file selected yet.";
  sheetControls.classList.add("hidden");sheetSelect.replaceChildren();sessionControls.classList.add("hidden");sessionControls.replaceChildren();
  if(!selectedFile){status("Choose a file to begin.");return;}
  if(selectedFile.size<1){status("This file is empty. Choose a file that contains your workout.");return;}
  if(selectedFile.size>optionsFor(selectedFile)){status("This file is larger than the "+sizeLimitLabel(selectedFile)+" limit for this file type. Choose a smaller file or export a smaller version.");return;}
  const ext=extension(selectedFile);
  try{
    if(ext===".xlsx"||ext===".xlsm"){
      const inspectedWorkbook=await readBrowserXlsxFile(selectedFile,{metadataOnly:true});
      if(inspectionVersion!==fileInspectionVersion||selectedFile!==fileInput.files?.[0])return;
      workbook=inspectedWorkbook;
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
      const preferredTrainingPlan=workbook.sheets.find(sheet=>sheet.name==="Training Plan"&&!sheet.hidden);
      if(preferredTrainingPlan){sheetSelect.value=preferredTrainingPlan.name;status("Training Plan worksheet selected. Only this worksheet will be reviewed.");}
      else if(workbook.sheets.length>1){sheetSelect.value="";status("Choose the worksheet you want to review. No sheet is selected automatically.");}
      else {sheetSelect.value=workbook.sheets[0]?.name??"";status("Workbook loaded. Press Review file to inspect its contents.");}
      reviewButton.disabled=false;
    }else if(ext===".docx"){
      const inspectedDocument=await readBrowserDocxFile(selectedFile);
      if(inspectionVersion!==fileInspectionVersion||selectedFile!==fileInput.files?.[0])return;
      documentInventory=inspectedDocument;
      if(documentInventory.status!=="REVIEW_REQUIRED"){status(documentInventory.reason??"Document could not be reviewed.");return;}
      showSessionInputs(documentInventory.blocks);
      status("Word document loaded. You can label whole tables now or assign ungrouped rows individually during review.");
      reviewButton.disabled=false;
    }else if(ext===".csv"||ext===".tsv"){
      status("File loaded. Press Review file to inspect its rows.");
      reviewButton.disabled=false;
    }else{
      status("This browser import screen currently accepts CSV, TSV, XLSX and DOCX files.");
    }
  }catch(error){
    if(inspectionVersion!==fileInspectionVersion||selectedFile!==fileInput.files?.[0])return;
    status("File could not be reviewed: "+String(error?.message??error));
  }
}

function renderRecreationalRunningReview(result){
  currentDraft=null;currentPrepared=null;savePanel.classList.add("hidden");reviewContent.replaceChildren();
  const draft=result?.draft;
  if(result?.status!=="REVIEW_REQUIRED"||!draft||draft.sport!=="recreational-running"){
    status(result?.reason??"This running plan needs manual review before it can be displayed.");return;
  }
  const overview=element("section","","panel");
  overview.append(element("h3","Recreational running plan"));
  overview.append(element("p",draft.events.length+" schedule entries · "+draft.events.filter(x=>x.dayType==="run").length+" run entries · "+draft.events.filter(x=>x.dayType==="rest").length+" rest days · "+draft.events.filter(x=>x.dayType==="other").length+" other activities","source"));
  overview.append(element("p","This is a source-preserving review preview. Pace, distance, duration and effort are kept separate. Held or ambiguous rows are not converted into workouts. Saving and running are disabled for this adapter until the running-specific Personal record and runner are qualified.","muted"));
  reviewContent.append(overview);
  if(draft.scheduleOutline?.length){
    const outline=element("details");outline.append(element("summary","Weekly schedule outline"));
    for(const day of draft.scheduleOutline)if(day.summary)outline.append(element("p",day.day+": "+day.summary,"source"));
    reviewContent.append(outline);
  }
  for(const [index,event] of draft.events.entries()){
    const card=element("article","","movement");
    card.append(element("strong",(event.week?"Week "+event.week+" · ":"")+(event.day??event.date??"Schedule entry")+" · "+(event.runType??(event.dayType==="rest"?"Rest day":event.dayType==="other"?"Other activity":"Run"))));
    card.append(element("p",event.disposition==="HOLD"?"HOLD · manual clarification required":event.dayType==="rest"?"Rest day preserved":"Review required","source"));
    const fields=[
      ["Distance",event.distance?event.distance.raw+" "+event.distance.unit:null],
      ["Duration",event.duration?event.duration.raw+" "+event.duration.unit:null],
      ["Pace",event.pace?[event.pace.raw,event.pace.unit].filter(Boolean).join(" "):null],
      ["Effort",event.effort],["Effort unit",event.effortUnit],["Intervals",event.intervals],
      ["Repetitions",event.repetitions],["Work interval",event.workInterval?[event.workInterval,event.workUnit].filter(Boolean).join(" "):null],
      ["Recovery",event.recoveryInterval?[event.recoveryInterval,event.recoveryUnit].filter(Boolean).join(" "):null],
      ["Warm-up",event.warmup],["Cool-down",event.cooldown],["Cross-training",event.crossTraining],
      ["Mobility",event.mobility],["Notes",event.notes]
    ];
    for(const [label,value] of fields)if(value!==null&&value!==undefined&&String(value).trim())card.append(element("p",label+": "+String(value),"source"));
    if(event.issues?.length)card.append(element("p","Review flags: "+event.issues.join(", "),"source"));
    const source=element("details");source.append(element("summary","Original source cells ("+event.source.length+")"));
    for(const cell of event.source)source.append(element("p",(cell.header??"Unmapped column")+(cell.column?" · column "+cell.column:"")+": "+cell.raw,"source"));
    card.append(source);reviewContent.append(card);
  }
  if(draft.sourceNotes?.length){
    const notes=element("details");notes.append(element("summary","Document notes ("+draft.sourceNotes.length+")"));
    for(const note of draft.sourceNotes)notes.append(element("p",note.text,"source"));
    reviewContent.append(notes);
  }
  reviewPanel.classList.remove("hidden");
  for(const button of [prepareButton,saveButton])button.disabled=true;
  status("Running plan preview loaded. Review the preserved source entries below. This adapter does not save or start workouts.");
}

function draftForDisplay(result,ext){
  if(result.status!=="REVIEW_REQUIRED")return {draft:null,reason:result.reason??"File needs correction before it can be assembled."};
  if(ext===".csv"||ext===".tsv")return {draft:result.draft?.draft??null,reason:result.reason};
  return {draft:result.draft??null,reason:result.reason};
}

function syncTrainingPlanMappingBlockers(){
  if(!trainingPlanMappingItems.length)return;
  trainingPlanMappingItems=trainingPlanMappingItems.map(row=>{
    const source=trainingPlanReviewItems.find(item=>item.sourceRow===row.sourceRow);
    if(source?.status==="rejected")return {...row,blockers:["Source row rejected from preservation; mapping excluded"],status:"rejected",sourceExcluded:true,manualBlockAccepted:false};
    const classificationBlockers=row.requiresExplicitUnclassifiedDisposition&&row.status==="pending"?["Explicitly confirm that this content stays unclassified"]:[];
    if(source?.status==="approved")return {...row,blockers:classificationBlockers,status:row.sourceExcluded?"pending":row.status,sourceExcluded:false};
    return {...row,blockers:["Approve the source row for preservation first",...classificationBlockers],status:row.sourceExcluded?"pending":row.status,sourceExcluded:false};
  });
  refreshTrainingPlanMappingReview?.();
}

function renderTrainingPlanMappingReview(candidateResult){
  const candidate=candidateResult?.candidate;
  trainingPlanProgramCandidate=candidateResult;
  if(!candidate){status("Training Plan source was interpreted, but the separate mapping candidate is unavailable. No mapping approval is possible.");return;}
  const dailyManualBlocks=candidate.source?.profile==="daily-column-training-plan-v1";
  const rows=[];
  for(const day of candidate.days??[]){
    for(const [kind,items] of [["exercise",day.exerciseCandidates??[]],["mobility",day.mobilityCandidates??[]],["unclassified",day.unclassified??[]]]){
      for(const row of items)rows.push({
        id:"training-plan-map-"+kind+"-"+row.sourceRow,
        sourceRow:row.sourceRow,date:day.date,kind,label:row.label,
        prescriptionText:row.prescriptionText,prescriptionReview:row.prescriptionReview,keyCue:row.keyCue,purpose:row.purpose,
        source:row.source??[],requiresExplicitUnclassifiedDisposition:kind==="unclassified",blockers:kind==="unclassified"?["Explicitly confirm that this content stays unclassified"]:[],status:"pending"
      });
    }
  }
  trainingPlanMappingItems=rows.map(row=>{const source=trainingPlanReviewItems.find(item=>item.sourceRow===row.sourceRow);return {...row,blockers:source?.status==="approved"?[]:["Approve the source row for preservation first"],sourceExcluded:source?.status==="rejected",status:source?.status==="rejected"?"rejected":"pending"};});trainingPlanMappingConfirmed=false;
  const panel=element("section","","panel training-plan-mapping-review");
  panel.append(element("h3","Candidate mapping review"));
  panel.append(element("p","This is a separate decision from accepting source rows for preservation. Exercise candidates and mobility candidates stay in different groups. Approval confirms only the proposed category; it does not create a BFIT movement, assign a native ID, save a program, or enable execution.","muted"));
  const counts=element("p","","source");
  const refresh=()=>{
    const approved=trainingPlanMappingItems.filter(x=>x.status==="approved").length;
    const rejected=trainingPlanMappingItems.filter(x=>x.status==="rejected").length;
    const pending=trainingPlanMappingItems.filter(x=>x.status==="pending").length;
    counts.textContent="Mapping candidates: "+trainingPlanMappingItems.length+" · Approved: "+approved+" · Rejected: "+rejected+" · Pending: "+pending;
    for(const row of trainingPlanMappingItems){
      const node=panel.querySelector('[data-training-plan-mapping-status="'+row.sourceRow+'-'+row.kind+'"]');
      if(node)node.textContent=row.sourceExcluded?"Excluded because source row was rejected":row.kind==="unclassified"&&row.status==="rejected"?"Confirmed to keep unclassified":row.manualBlockAccepted&&row.status==="approved"?"Manual workout block approved for review":row.status==="approved"?"Category approved for review":row.status==="rejected"?"Candidate rejected":"Pending category review";
    }
    for(const row of trainingPlanMappingItems){const node=panel.querySelector('[data-training-plan-mapping-status="'+row.sourceRow+"-"+row.kind+'"]');if(node&&row.blockers.length&&row.status==="pending"&&!row.sourceExcluded)node.textContent="Blocked: "+row.blockers.join(", ");}
    if(trainingPlanMappingConfirmed)for(const control of panel.querySelectorAll("[data-training-plan-mapping-control]"))control.disabled=true;
  };
  refreshTrainingPlanMappingReview=refresh;
  panel.append(counts);
  const actions=element("div","","source-review-actions");
  const approveSelected=element("button","Approve selected mappings");approveSelected.type="button";
  const rejectSelected=element("button","Reject selected mappings");rejectSelected.type="button";
  const approveAll=element("button","Approve all eligible mappings");approveAll.type="button";
  const keepSelected=element("button","Keep selected unclassified rows");keepSelected.type="button";
  const confirm=element("button","Confirm mapping review");confirm.type="button";
  for(const control of [approveSelected,rejectSelected,approveAll,keepSelected,confirm])control.dataset.trainingPlanMappingControl="true";
  actions.append(approveSelected,rejectSelected,approveAll,keepSelected,confirm);panel.append(actions);
  const selectedIds=()=>[...panel.querySelectorAll("[data-training-plan-mapping-select]:checked")].map(input=>input.dataset.trainingPlanMappingSelect);
  if(dailyManualBlocks){
    const acceptBlocks=element("button","Use selected days as manual workout blocks");acceptBlocks.type="button";
    acceptBlocks.dataset.trainingPlanMappingControl="true";actions.append(acceptBlocks);
    acceptBlocks.addEventListener("click",()=>{
      if(trainingPlanMappingConfirmed||!trainingPlanReviewConfirmed){status("Confirm source preservation before choosing manual workout blocks.");return;}
      const ids=new Set(selectedIds());
      const eligible=trainingPlanMappingItems.filter(row=>ids.has(row.id)&&row.kind==="unclassified"&&!row.sourceExcluded&&trainingPlanReviewItems.some(item=>item.sourceRow===row.sourceRow&&item.status==="approved"));
      if(!eligible.length){status("Select the retained training days you want to track manually. Leave full rest days as source-only.");return;}
      const acceptedIds=new Set(eligible.map(row=>row.id));
      trainingPlanMappingItems=trainingPlanMappingItems.map(row=>acceptedIds.has(row.id)?{...row,status:"approved",manualBlockAccepted:true,blockers:[]}:row);
      refresh();status("Selected days approved as manual workout blocks. No individual exercise targets are inferred; rest and optional work remain as written.");
    });
  }
  approveSelected.addEventListener("click",()=>{
    try{syncTrainingPlanMappingBlockers();trainingPlanMappingItems=approveSelectedReviewItems(trainingPlanMappingItems,selectedIds());refresh();status("Selected category mappings approved for review only.");}
    catch(error){status("Select one or more mapping candidates first: "+String(error?.message??error));}
  });
  rejectSelected.addEventListener("click",()=>{
    try{trainingPlanMappingItems=rejectSelectedReviewItems(trainingPlanMappingItems,selectedIds()).map(row=>row.status==="rejected"?{...row,manualBlockAccepted:false}:row);refresh();status("Selected category mappings rejected.");}
    catch(error){status("Select one or more mapping candidates first: "+String(error?.message??error));}
  });
  approveAll.addEventListener("click",()=>{syncTrainingPlanMappingBlockers();trainingPlanMappingItems=approveAllEligibleReviewItems(trainingPlanMappingItems);refresh();status("All eligible exercise and mobility category mappings approved for review only. Unclassified content still needs an explicit disposition.");});
  keepSelected.addEventListener("click",()=>{
    const ids=selectedIds().filter(id=>id.includes("-unclassified-"));
    try{trainingPlanMappingItems=rejectSelectedReviewItems(trainingPlanMappingItems,ids).map(row=>row.status==="rejected"?{...row,manualBlockAccepted:false}:row);refresh();status("Selected rows confirmed to remain unclassified source content; they will not become exercises or mobility.");}
    catch(error){status("Select one or more unclassified rows first: "+String(error?.message??error));}
  });
  confirm.addEventListener("click",()=>{
    if(!trainingPlanReviewConfirmed){status("Confirm the source-preservation review before confirming category mappings.");return;}
    syncTrainingPlanMappingBlockers();
    const unresolved=trainingPlanMappingItems.filter(item=>item.status==="pending");
    if(unresolved.length){status("Mapping review is not confirmed: "+unresolved.length+" candidate(s) still need a decision. Approve, reject, or explicitly keep unclassified content.");return;}
    const result=trainingPlanMappingItems.length
      ? {status:"CONFIRMED_FOR_REVIEW",approvedIds:trainingPlanMappingItems.filter(item=>item.status==="approved").map(item=>item.id),rejectedIds:trainingPlanMappingItems.filter(item=>item.status==="rejected").map(item=>item.id)}
      : {status:"CONFIRMED_FOR_REVIEW",approvedIds:[],rejectedIds:[]};
    trainingPlanMappingConfirmed=true;refresh();
    const sourceReviewByRow=Object.fromEntries(trainingPlanReviewItems.map(item=>[String(item.sourceRow),item.status]));
    const movementMappingBySourceRow=Object.fromEntries(trainingPlanMappingItems.filter(item=>item.kind==="exercise").map(item=>[String(item.sourceRow),{
      status:item.status,
      movementName:trainingPlanNativeNameInputs.get(String(item.sourceRow))?.value.trim()??"",
      executionMetric:trainingPlanNativeMetricInputs.get(String(item.sourceRow))?.value??""
    }]));
    const categoryReviewBySourceRow=Object.fromEntries(trainingPlanMappingItems.map(item=>[String(item.sourceRow),item.status]));
    const conversion=createTrainingPlanNativeConversionCandidate(trainingPlanProgramCandidate,{sourceReviewByRow,movementMappingBySourceRow});
    const preview=element("section","","panel training-plan-native-conversion-preview");
    preview.append(element("h4","Native repetition conversion preview"));
    if(conversion.status!=="REVIEW_REQUIRED"||!conversion.candidate){
      preview.append(element("p",conversion.reason??"Conversion preview is unavailable.","muted"));
    }else{
      const converted=conversion.candidate.movements,held=conversion.candidate.held;
      preview.append(element("p",converted.length+" movement(s) prepared for native review · "+held.length+" held for manual review. This preview does not save or authorize execution.","muted"));
      for(const movement of converted.slice(0,10)){
        preview.append(element("p","Source row "+movement.sourceRow+" · "+movement.name+" · "+movement.prescription.sets.min+"–"+movement.prescription.sets.max+" sets × "+movement.prescription.reps.min+"–"+movement.prescription.reps.max+" reps","source"));
      }
      if(converted.length>10)preview.append(element("p",(converted.length-10)+" additional converted movement(s) are included in the review candidate.","muted"));
      const heldReasons=new Map();
      for(const item of held)heldReasons.set(item.reason,(heldReasons.get(item.reason)??0)+1);
      if(held.length){
        preview.append(element("p","Held-item breakdown: "+[...heldReasons.entries()].map(([reason,count])=>count+" · "+reason).join(" | "),"muted"));
        for(const item of held.slice(0,10)){
          preview.append(element("p","Held · source row "+item.sourceRow+" · "+item.reason,"source"));
        }
        if(held.length>10)preview.append(element("p",(held.length-10)+" additional held row(s) are summarized above.","muted"));
      }
    }
    panel.append(preview);
    const personalCandidate=createTrainingPlanPersonalProgramCandidate(trainingPlanProgramCandidate,{
      name:programName.value.trim(),sourceReviewByRow,categoryReviewBySourceRow,movementMappingBySourceRow,
      manualBlockAcceptedSourceRows:trainingPlanMappingItems.filter(row=>row.manualBlockAccepted&&row.status==="approved").map(row=>row.sourceRow)
    });
    trainingPlanPersonalProgramCandidate=personalCandidate.status==="REVIEW_REQUIRED"?personalCandidate:null;
    trainingPlanExecutionMetricBySourceRow=Object.fromEntries(Object.entries(movementMappingBySourceRow).filter(([,mapping])=>mapping.status==="approved").map(([row,mapping])=>[row,mapping.executionMetric]));
    prepareButton.disabled=!trainingPlanPersonalProgramCandidate;
    const personalPreview=element("section","","panel training-plan-personal-program-preview");
    personalPreview.append(element("h4","Personal program contract preview"));
    if(personalCandidate.status!=="REVIEW_REQUIRED"||!personalCandidate.candidate){
      personalPreview.append(element("p",personalCandidate.reason??"Personal program conversion needs more review.","muted"));
      personalPreview.append(element("p","No Personal record was created or saved.","muted"));
    }else{
      const summary=personalCandidate.conversionSummary;
      personalPreview.append(element("p",summary.scheduleDays+" schedule days · "+summary.sourceDetailRows+" retained source rows · "+summary.executableMovements+" mapped workout movements · "+(summary.manualWorkoutBlocks??0)+" manually tracked daily blocks · "+summary.nonExecutableSourceRows+" source-only rows ("+summary.mobilityRows+" mobility · "+summary.coachingRows+" coaching · "+summary.unclassifiedRows+" unclassified).","muted"));
      personalPreview.append(element("p","The original schedule and source-only notes are retained separately from executable workout movements. This candidate still needs native record validation and an explicit save action.","muted"));
    }
    panel.append(personalPreview);
    status("Mapping review confirmed: "+result.approvedIds.length+" category mappings approved and "+result.rejectedIds.length+" rejected or retained outside movement mapping. Personal contract preview is review-only; nothing was saved or enabled for execution.");
  });
  for(const kind of ["exercise","mobility"]){
    const group=element("section","","training-plan-mapping-group");
    group.append(element("h4",kind==="exercise"?"Exercise candidates":"Mobility candidates"));
    const subset=rows.filter(row=>row.kind===kind);
    if(kind==="exercise")group.append(element("p","Repeated exact source exercise labels share one mapping. Editing the name or tracking method on any matching row updates the others.","muted"));
    group.append(element("p",subset.length+" candidate(s) retained in this category.","source"));
    for(const row of subset){
      const card=element("article","","movement");
      const mappingKey=trainingPlanMappingKey(row);
      if(kind==="exercise")card.dataset.trainingPlanMappingKey=mappingKey;
      card.append(element("strong",row.date+" · "+(row.label??"Unlabelled candidate")));
      card.append(element("p","Source row "+row.sourceRow+" · Proposed category: "+kind,"source"));
      if(row.prescriptionText)card.append(element("p","Original prescription: "+row.prescriptionText,"source"));
      if(kind==="exercise"){
        const nameLabel=element("label","BFit movement name for native review");
        const nameInput=element("input");nameInput.type="text";nameInput.maxLength=160;nameInput.placeholder="Enter the reviewed movement name";nameInput.dataset.trainingPlanMappingControl="true";
        nameLabel.append(nameInput);card.append(nameLabel);trainingPlanNativeNameInputs.set(String(row.sourceRow),nameInput);
        const metricLabel=element("label","BFit tracking method");
        const metricSelect=element("select");const emptyOption=element("option","Choose tracking method");emptyOption.value="";metricSelect.append(emptyOption);
        const repetitionOption=element("option","Repetitions");repetitionOption.value="repetitions";metricSelect.append(repetitionOption);
        metricSelect.dataset.trainingPlanMappingControl="true";metricLabel.append(metricSelect);card.append(metricLabel);
        trainingPlanNativeMetricInputs.set(String(row.sourceRow),metricSelect);
        const mappingGroup=trainingPlanNativeMappingGroups.get(mappingKey)??[];
        mappingGroup.push({nameInput,metricSelect});
        trainingPlanNativeMappingGroups.set(mappingKey,mappingGroup);
        nameInput.addEventListener("input",()=>{for(const control of mappingGroup)if(control.nameInput!==nameInput){control.nameInput.value=nameInput.value;control.nameInput.dispatchEvent(new Event("bfit-mapping-reset"));}});
        const picker=attachExerciseLibraryPicker(card,nameInput,{uniqueOnly:true,isEnabled:()=>!trainingPlanMappingConfirmed});card.append(picker.message,picker.suggestions);
        metricSelect.addEventListener("change",()=>{for(const control of mappingGroup)if(control.metricSelect!==metricSelect)control.metricSelect.value=metricSelect.value;});
      }
      const parsed=row.prescriptionReview;
      if(parsed&&parsed.kind!=="missing"){
        let summary="Format needs manual interpretation";
        if(parsed.kind==="sets-and-repetitions")summary="Suggested notation: "+parsed.sets.min+(parsed.sets.max!==parsed.sets.min?"–"+parsed.sets.max:"")+" sets × "+parsed.target.min+(parsed.target.max!==parsed.target.min?"–"+parsed.target.max:"")+" "+parsed.targetUnit+(parsed.sideBasis?" · "+parsed.sideBasis:"");
        else if(parsed.kind==="timed-hold")summary="Suggested notation: "+parsed.sets.min+" sets × "+parsed.target.min+(parsed.target.max!==parsed.target.min?"–"+parsed.target.max:"")+" seconds"+(parsed.sideBasis?" · "+parsed.sideBasis:"");
        else if(parsed.kind==="work-rest-interval")summary="Suggested interval: "+parsed.workSeconds+" sec work / "+parsed.restSeconds+" sec rest";
        else if(parsed.kind==="total-repetitions")summary="Suggested target: "+parsed.reps.min+(parsed.reps.max!==parsed.reps.min?"–"+parsed.reps.max:"")+" total repetitions";
        card.append(element("p","Source notation review only: "+summary+". Not approved for workout execution.","muted"));
      }
      if(row.keyCue)card.append(element("p","Key cue: "+row.keyCue,"source"));
      if(row.purpose)card.append(element("p","Purpose: "+row.purpose,"source"));
      const provenance=(row.source??[]).map(cell=>cell.address).filter(Boolean).join(", ");
      if(provenance)card.append(element("p","Source cells: "+provenance,"source"));
      const checkLabel=element("label","Select mapping");const check=element("input");check.type="checkbox";check.dataset.trainingPlanMappingSelect=row.id;check.dataset.trainingPlanMappingControl="true";checkLabel.append(check);card.append(checkLabel);
      if(row.additionalFields&&typeof row.additionalFields==="object"){
      const sourceFields=element("details");sourceFields.append(element("summary","All original source columns"));
      for(const [label,value] of Object.entries(row.additionalFields))if(value!=null&&String(value).trim()!=="")sourceFields.append(element("p",label+": "+String(value),"source"));
      item.append(sourceFields);
    }
    const rowActions=element("div","","source-review-row-actions");
      const accept=element("button","Approve category");accept.type="button";accept.dataset.trainingPlanMappingControl="true";
      const reject=element("button","Reject candidate");reject.type="button";reject.dataset.trainingPlanMappingControl="true";
      accept.addEventListener("click",()=>{if(trainingPlanMappingConfirmed)return;syncTrainingPlanMappingBlockers();trainingPlanMappingItems=approveReviewItem(trainingPlanMappingItems,row.id);refresh();});
      reject.addEventListener("click",()=>{if(trainingPlanMappingConfirmed)return;trainingPlanMappingItems=rejectReviewItem(trainingPlanMappingItems,row.id);refresh();});
      rowActions.append(accept,reject);card.append(rowActions);
      const state=element("p","Pending category review","muted");state.dataset.trainingPlanMappingStatus=row.sourceRow+"-"+row.kind;card.append(state);
      group.append(card);
    }
    panel.append(group);
  }
  const unresolved=(candidate.days??[]).flatMap(day=>(day.unclassified??[]).map(row=>({date:day.date,...row})));
  if(unresolved.length){
    const held=element("section","","panel");
    held.append(element("h4","Unclassified content held for human classification"));
    held.append(element("p",unresolved.length+" row(s) remain outside exercise and mobility categories. They cannot be approved as either category until explicitly classified.","muted"));
    for(const row of unresolved)held.append(element("p",row.date+" · source row "+row.sourceRow+" · "+(row.label??row.prescriptionText??"Unclassified source content"),"source"));
    panel.append(held);
  }
  const unclassifiedRows=rows.filter(row=>row.kind==="unclassified");
  if(unclassifiedRows.length){
    const group=element("section","","training-plan-mapping-group training-plan-unclassified-group");
    group.append(element("h4","Unclassified content requiring a decision"));
    group.append(element("p",dailyManualBlocks?"Select training days to use as manual workout blocks, or keep them as source-only. Full-rest days should stay source-only. Each block keeps the original instructions and is logged as completed or skipped, not as inferred sets or reps.":unclassifiedRows.length+" row(s) are not confidently exercise or mobility candidates. You can explicitly keep them as unclassified source content; they will not become executable movements.","muted"));
    for(const row of unclassifiedRows){
      const card=element("article","","movement");
      card.append(element("strong",row.date+" · "+(row.label??"Unclassified source content")));
      card.append(element("p","Source row "+row.sourceRow+" · Proposed category: unclassified","source"));
      if(row.prescriptionText)card.append(element("p","Original prescription: "+row.prescriptionText,"source"));
      if(row.keyCue)card.append(element("p","Key cue: "+row.keyCue,"source"));
      if(row.purpose)card.append(element("p","Purpose: "+row.purpose,"source"));
      const checkLabel=element("label","Select unclassified row");const check=element("input");check.type="checkbox";check.dataset.trainingPlanMappingSelect=row.id;check.dataset.trainingPlanMappingControl="true";checkLabel.append(check);card.append(checkLabel);
      const keep=element("button","Keep unclassified");keep.type="button";keep.dataset.trainingPlanMappingControl="true";
      keep.addEventListener("click",()=>{if(trainingPlanMappingConfirmed)return;trainingPlanMappingItems=rejectReviewItem(trainingPlanMappingItems,row.id).map(item=>item.id===row.id?{...item,manualBlockAccepted:false}:item);refresh();status("This row is explicitly retained as unclassified source content, not mapped to a movement.");});
      card.append(keep);
      const state=element("p","Pending explicit unclassified decision","muted");state.dataset.trainingPlanMappingStatus=row.sourceRow+"-"+row.kind;card.append(state);
      group.append(card);
    }
    panel.append(group);
  }
  panel.append(element("p","Focus, guardrails, and explicitly labeled coaching instructions remain coaching metadata, not executable movements. Planned prescriptions remain separate from actual completed performance.","muted"));
  refresh();reviewContent.append(panel);
}

function renderTrainingPlanSourceReview(review,candidateResult){
  currentDraft=null;currentPrepared=null;reviewItems=[];selectedReviewRows=new Set();currentApprovedRows=[];trainingPlanPersonalProgramCandidate=null;trainingPlanExecutionMetricBySourceRow={};
  trainingPlanReviewItems=(review.dailyDetails??[]).map(row=>({id:"training-plan-row-"+row.sourceRow,sourceRow:row.sourceRow,blockers:[],status:"pending"}));
  trainingPlanReviewConfirmed=false;
  prepareButton.disabled=true;savePanel.classList.add("hidden");reviewContent.replaceChildren();
  const summary=review.summary??{};
  const overview=element("section","","panel");
  const simpleWeekly=review.profile==="simple-weekly-schedule-v1";
  const weeklyCalendar=review.profile==="weekly-calendar-v1";
  const weeklySource=weeklyCalendar||simpleWeekly;
  overview.append(element("h3",simpleWeekly?"Weekly schedule source interpretation":weeklyCalendar?"Weekly calendar source interpretation":"Training Plan source interpretation"));
  overview.append(element("p",simpleWeekly
    ?summary.weeklyRows+" weekly periods · "+summary.populatedDayCells+" populated day entries · "+summary.emptyDaySlots+" blank day slots"
    :weeklyCalendar
      ?review.anchorDate+" first week · "+summary.weeklyRows+" weekly rows · "+summary.populatedDayCells+" populated weekday cells · "+summary.emptyDaySlots+" blank weekday slots"
      :review.anchorDate+" start date · "+summary.masterDays+" schedule days · "+summary.detailRows+" daily detail rows","source"));
  overview.append(element("p","This stage approves or rejects source rows for preservation only. It does not classify a row as an executable exercise or convert prescriptions into sets, reps, loads, or runner targets. Local save and workout execution remain disabled.","muted"));
  if(review.preparatoryDays?.length)overview.append(element("p","Preserved separately: "+review.preparatoryDays.map(day=>day.day+" · "+day.date+" · "+day.primarySession).join(" | ")+" · These two re-entry days are not counted among the 56 numbered program days.","source"));
  const counts=element("p",simpleWeekly
    ?"Period labels: "+summary.firstPeriodLabel+" through "+summary.lastPeriodLabel+" · Day columns: "+(summary.dayHeaders??[]).join(", ")+" · Additional columns: "+(summary.extraHeaders??[]).join(", ")+" · Preamble rows: "+summary.preambleRows+" · Unassigned rows: "+summary.unassignedRows
    :weeklyCalendar
      ?"Weeks "+summary.firstWeek+"–"+summary.lastWeek+" · Last week begins "+summary.lastWeekOf+" · Phase rows: "+Object.entries(summary.phaseCounts??{}).map(([name,count])=>name.replace(/\n/g," ")+" ("+count+")").join(", ")
      :"Focus: "+(summary.sessionFocusRows??0)+" · Guardrails: "+(summary.guardrailRows??0)+" · Coaching notes: "+(summary.coachingInstructionRows??0)+" · Exercise candidates: "+(summary.exerciseCandidates??0)+" · Mobility candidates: "+(summary.mobilityCandidates??0)+" · Unclassified: "+(summary.unclassifiedRows??0)+" · Contact-summary rows: "+(summary.contactSummaryRows??0),"source");
  overview.append(counts);
  const masterFormulaCount=(review.masterSchedule??[]).reduce((count,day)=>count+(day.source??[]).filter(cell=>cell.formula!=null).length,0);
  const detailFormulaCount=(review.dailyDetails??[]).reduce((count,row)=>count+(row.source??[]).filter(cell=>cell.formula!=null).length,0);
  if(masterFormulaCount+detailFormulaCount)overview.append(element("p","Formula source cells are disclosed below. BFIT resolves only the supported date formula from the literal S2 start-date anchor; lookup formulas remain inert. Spreadsheet formulas are not executed.","muted"));
  const reviewCounts=element("p","Source rows: "+trainingPlanReviewItems.length+" · Accepted: 0 · Rejected: 0 · Pending: "+trainingPlanReviewItems.length,"source");
  overview.append(reviewCounts);reviewContent.append(overview);
  const schedule=element("section","","panel");schedule.append(element("h3",simpleWeekly?"Weekly schedule":weeklyCalendar?"Weekly master calendar":"56-day master schedule"));
  for(const day of review.masterSchedule??[]){
    const line=simpleWeekly?[day.periodLabel,day.weekOf?"Week of "+day.weekOf:null,day.weeklyMetadataSummary].filter(Boolean).join(" · "):[day.date,day.day,day.trainingWeek,day.phase,day.mainSession,day.hipPm,day.footballIq,day.guardrail].filter(Boolean).join(" · ");
    schedule.append(element("p",line,"source"));
    if(simpleWeekly&&day.dayAnnotations&&Object.keys(day.dayAnnotations).length){const notes=element("details");notes.append(element("summary","Day categories"));for(const [dayName,values] of Object.entries(day.dayAnnotations))notes.append(element("p",dayName+": "+values.join(" · "),"source"));schedule.append(notes);}
    if(simpleWeekly&&day.weeklyMetadata?.length){const metadata=element("details");metadata.append(element("summary","Other weekly columns"));for(const field of day.weeklyMetadata)metadata.append(element("p",field.label+": "+(field.value??(field.formula?"formula "+field.formula:"unavailable")),"source"));schedule.append(metadata);}
  }
  const masterFormulaCells=(review.masterSchedule??[]).flatMap(day=>(day.source??[]).filter(cell=>cell.formula!=null).map(cell=>({date:day.date,...cell})));
  if(masterFormulaCells.length){const formulaDetails=element("details");formulaDetails.append(element("summary","Master date formula provenance ("+masterFormulaCells.length+")"));for(const cell of masterFormulaCells)formulaDetails.append(element("p",(cell.date??"Schedule date")+" · "+(cell.address??"source cell")+": ="+cell.formula+(cell.raw==null?" · no cached result":" · cached result: "+cell.raw),"source"));schedule.append(formulaDetails);}
  reviewContent.append(schedule);
  const details=element("section","","panel");details.append(element("h3",simpleWeekly?"Populated weekly schedule entries":weeklyCalendar?"Populated weekday source cells":"Daily detail source rows"));
  const actions=element("div","","source-review-actions");
  const acceptSelected=element("button","Approve selected source rows for preservation");acceptSelected.type="button";acceptSelected.dataset.trainingPlanReviewControl="true";
  const rejectSelected=element("button","Reject selected source rows");rejectSelected.type="button";rejectSelected.dataset.trainingPlanReviewControl="true";
  const acceptAll=element("button","Approve all eligible source rows for preservation");acceptAll.type="button";acceptAll.dataset.trainingPlanReviewControl="true";
  const confirm=element("button","Confirm source review");confirm.type="button";confirm.dataset.trainingPlanReviewControl="true";
  actions.append(acceptSelected,rejectSelected,acceptAll,confirm);details.append(actions);
  const rowsById=new Map(trainingPlanReviewItems.map(item=>[item.id,item]));
  const updateReviewDisplay=()=>{
    const accepted=trainingPlanReviewItems.filter(item=>item.status==="approved").length;
    const rejected=trainingPlanReviewItems.filter(item=>item.status==="rejected").length;
    const pending=trainingPlanReviewItems.filter(item=>item.status==="pending").length;
    reviewCounts.textContent="Source rows: "+trainingPlanReviewItems.length+" · Accepted: "+accepted+" · Rejected: "+rejected+" · Pending: "+pending;
    for(const item of trainingPlanReviewItems){
      const node=reviewContent.querySelector('[data-training-plan-status="'+item.sourceRow+'"]');
      if(node)node.textContent=item.status==="approved"?"Approved for source preservation":item.status==="rejected"?"Rejected from source preservation":"Pending source review";
    }
    syncTrainingPlanMappingBlockers();
    if(trainingPlanReviewConfirmed){
      for(const control of reviewContent.querySelectorAll("[data-training-plan-review-control]"))control.disabled=true;
    }
  };
  const selectedIds=()=>[...reviewContent.querySelectorAll("[data-training-plan-review-select]:checked")].map(input=>rowsById.get("training-plan-row-"+input.dataset.trainingPlanReviewSelect)?.id).filter(Boolean);
  acceptSelected.addEventListener("click",()=>{
    try{const ids=selectedIds();trainingPlanReviewItems=approveSelectedReviewItems(trainingPlanReviewItems,ids);updateReviewDisplay();status("Selected rows approved for source preservation only. They are not approved for workout execution.");}
    catch(error){status("Select one or more source rows first: "+String(error?.message??error));}
  });
  rejectSelected.addEventListener("click",()=>{
    try{const ids=selectedIds();trainingPlanReviewItems=rejectSelectedReviewItems(trainingPlanReviewItems,ids);updateReviewDisplay();status("Selected rows rejected from source preservation.");}
    catch(error){status("Select one or more source rows first: "+String(error?.message??error));}
  });
  acceptAll.addEventListener("click",()=>{
    trainingPlanReviewItems=approveAllEligibleReviewItems(trainingPlanReviewItems);updateReviewDisplay();
    status("All eligible source rows approved for preservation. Review each row or reject unwanted rows before confirmation.");
  });
  confirm.addEventListener("click",()=>{
    const result=confirmApprovedReviewSelection(trainingPlanReviewItems,{purpose:"source"});
    if(result.status!=="CONFIRMED_FOR_REVIEW"){status("Source review is not confirmed: "+result.reason+". Resolve every pending row and approve at least one row.");return;}
    trainingPlanReviewConfirmed=true;updateReviewDisplay();
    status("Source review confirmed: "+result.approvedIds.length+" rows approved and "+result.rejectedIds.length+" rejected. This confirms source preservation only; workout mapping, local save and execution remain disabled.");
  });
  for(const row of review.dailyDetails??[]){
    const item=element("article","","movement");
    item.append(element("strong",row.date+" · "+row.section+(weeklySource?"":" · #"+row.order)+" · "+(row.exerciseOrDrill??"No movement label")));
    item.append(element("p",weeklySource?"Source cell "+(row.source?.[0]?.address??"unknown")+" · "+row.rowKind:"Source row "+row.sourceRow+" · "+row.rowKind,"source"));
    if(row.prescriptionText)item.append(element("p","Prescription: "+row.prescriptionText,"source"));
    if(row.keyCue)item.append(element("p","Key cue: "+row.keyCue,"source"));
    if(row.purpose)item.append(element("p","Purpose: "+row.purpose,"source"));
    if(row.lookupKey)item.append(element("p","Lookup key: "+row.lookupKey,"source"));
    const formulaCells=(row.source??[]).filter(cell=>cell.formula!=null);
    if(formulaCells.length){const formulaDetails=element("details");formulaDetails.append(element("summary","Formula provenance ("+formulaCells.length+")"));for(const cell of formulaCells)formulaDetails.append(element("p",(cell.address??"Source cell")+": ="+cell.formula+(cell.raw==null?" · no cached result":" · cached result: "+cell.raw),"source"));item.append(formulaDetails);}
    if(row.plyometricPrescription)item.append(element("p","Plyometric prescription: "+row.plyometricPrescription,"source"));
    if(row.contactCounts&&Object.values(row.contactCounts).some(value=>value!=null))item.append(element("p","Contacts · primer/low: "+(row.contactCounts.primerLow??"—")+" · development: "+(row.contactCounts.development??"—")+" · bilateral: "+(row.contactCounts.bilateral??"—")+" · unilateral: "+(row.contactCounts.unilateral??"—")+" · moderate+: "+(row.contactCounts.moderatePlus??"—")+" · total: "+(row.contactCounts.total??"—"),"source"));
    if(row.additionalFields&&typeof row.additionalFields==="object"){
      const sourceFields=element("details");sourceFields.append(element("summary","All original source columns"));
      for(const [label,value] of Object.entries(row.additionalFields))if(value!=null&&String(value).trim()!=="")sourceFields.append(element("p",label+": "+String(value),"source"));
      item.append(sourceFields);
    }
    const rowActions=element("div","","source-review-row-actions");
    const select=element("input");select.type="checkbox";select.dataset.trainingPlanReviewSelect=String(row.sourceRow);select.dataset.trainingPlanReviewControl="true";
    const accept=element("button","Approve source row for preservation");accept.type="button";accept.dataset.trainingPlanReviewControl="true";
    const reject=element("button","Reject source row");reject.type="button";reject.dataset.trainingPlanReviewControl="true";
    const state=element("p","Pending source review","muted");state.dataset.trainingPlanStatus=String(row.sourceRow);
    const id="training-plan-row-"+row.sourceRow;
    accept.addEventListener("click",()=>{if(trainingPlanReviewConfirmed)return;trainingPlanReviewItems=approveReviewItem(trainingPlanReviewItems,id);updateReviewDisplay();});
    reject.addEventListener("click",()=>{if(trainingPlanReviewConfirmed)return;trainingPlanReviewItems=rejectReviewItem(trainingPlanReviewItems,id);updateReviewDisplay();});
    rowActions.append(select,accept,reject);item.append(rowActions,state);
    item.append(element("p",row.requiresHumanClassification?"Classification is still unresolved; accepting this row preserves it as source content only.":"Candidate only; tracking and prescription mapping still require a separate review.","muted"));
    details.append(item);
  }
  reviewContent.append(details);renderTrainingPlanMappingReview(candidateResult);reviewPanel.classList.remove("hidden");
  status("Training Plan source review loaded. You can accept or reject rows individually or in bulk. Confirmation does not create a workout, save locally, or enable execution.");
}
async function reviewSelectedFile(){
  try{
  status("Reviewing file…");
  clearReview();
  if(!selectedFile){status("Choose a workout file first.");return;}
  const ext=extension(selectedFile);
  if((ext===".xlsx"||ext===".xlsm")&&workbook?.status!=="REVIEW_REQUIRED"){status("Wait for workbook inspection to finish before reviewing it.");return;}
  const opts={defaultSessionLabel:defaultSession.value.trim()||undefined};
    let result;
    if(ext===".csv"||ext===".tsv")result=await readDelimitedWorkoutFile(selectedFile,opts);
    else if(ext===".xlsx"||ext===".xlsm"){
      if(workbook?.sheets?.length>1&&!sheetSelect.value){status("Choose a worksheet before continuing.");return;}
      result=await assembleBrowserXlsxReviewDraft(selectedFile,{...opts,sheetName:sheetSelect.value||undefined,metadataWorkbook:workbook});
    }
    else if(ext===".docx"&&importProfile?.value==="recreational-running"){
      result=await assembleBrowserRecreationalRunningDocxReview(selectedFile);
      renderRecreationalRunningReview(result);
      return;
    }
    else if(ext===".docx"){
      const labels={};for(const [key,input] of sessionInputs)if(input.value.trim())labels[key]=input.value.trim();
      result=await assembleBrowserDocxReviewDraft(selectedFile,{...opts,sessionLabelByBlock:labels});
    }else{status("Unsupported file type.");return;}
    if(ext===".xlsx"||ext===".xlsm"){
      const chosenSheet=result.workbook?.sheets?.find(sheet=>sheet.name===(sheetSelect.value||result.workbook.sheets[0]?.name));
      const weeklyCalendarReview=interpretWeeklyCalendarTrainingPlanSheet(chosenSheet);
      if(weeklyCalendarReview.profile==="weekly-calendar-v1"){
        result.specializedReview=weeklyCalendarReview;
      }else{
        const dailyColumnReview=interpretDailyColumnTrainingPlanSheet(chosenSheet);
        if(dailyColumnReview.profile==="daily-column-training-plan-v1"){
          result.specializedReview=dailyColumnReview;
          result.programCandidate=createTrainingPlanProgramCandidate(dailyColumnReview);
        }else{
          if(dailyColumnReview.status==="HOLD")result.dailyColumnHoldReason=dailyColumnReview.reason;
          const simpleWeeklyReview=interpretSimpleWeeklyScheduleSheet(chosenSheet);
          if(simpleWeeklyReview.profile==="simple-weekly-schedule-v1")result.specializedReview=simpleWeeklyReview;
        }
      }
    }
    const trainingPlanReview=result.specializedReview??result.details?.specializedReview;
    if(trainingPlanReview?.status==="REVIEW_REQUIRED"){
      renderTrainingPlanSourceReview(trainingPlanReview,result.programCandidate);
      return;
    }
    const view=draftForDisplay(result,ext);
    if(!view.draft){
      status(result.dailyColumnHoldReason
        ?"Daily-column Training Plan review held: "+result.dailyColumnHoldReason
        :(view.reason??"This file needs more review before it can be assembled."));
      return;
    }
    currentDraft=view.draft;
    renderDraft(currentDraft);
    reviewPanel.classList.remove("hidden");
    status("Review loaded. Assign missing session labels, confirm supported tracking methods, then approve or reject each source row.");
  }catch(error){status("Review stopped safely: "+String(error?.message??error));}
}
function movementCanUse(movement){
  const p=movement.prescription??{};
  const sourceMetric=String(movement.metric??"").toLowerCase();
  const kind=String(movement.kind??"").toLowerCase();
  const supportedMetric=["","reps","rep","repetition","repetitions","loaded-reps","loaded-repetitions"].includes(sourceMetric);
  const legacyRepetitionKind=["","strength","other"].includes(kind);
  const hasReps=(p.reps!==undefined&&p.reps!==null)||(p.repsRange!==undefined&&p.repsRange!==null);
  const hasLoad=p.load&&typeof p.load==="object"&&Number.isFinite(p.load.value);
  if(!supportedMetric||!legacyRepetitionKind||!hasReps)return [];
  return [hasLoad?"loaded-repetitions":"repetitions"];
}
function syncReviewItems(){
  reviewItems=reviewItems.map(item=>{
    const exerciseInput=exerciseNameInputs.get(String(item.sourceRow));
    const exerciseCorrected=!!exerciseInput?.value.trim();
    const sourceIssues=(item.sourceIssues??[]).filter(issue=>!(item.manualBlockAccepted&&issue.code==="SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW")&&!(item.requiresExercise&&exerciseCorrected&&["MISSING_EXERCISE","MISSING_EXERCISE_OR_EXPLICIT_DAY_TYPE"].includes(issue.code)));
    const blockers=sourceIssues.map(issue=>"Resolve source issue: "+issue.code);
    if(item.requiresExercise&&!exerciseCorrected)blockers.push("Enter an exercise name");
    if(item.requiresMetricMapping&&!metricInputs.get(String(item.sourceRow))?.value)blockers.push("Choose a supported BFit tracking method");
    const sessionInput=rowSessionInputs.get(String(item.sourceRow));
    if(sessionInput&&!sessionInput.value.trim())blockers.push("Assign a session label");
    if(Number.isInteger(item.sessionIndex)&&!sessionLabelInputs.get(String(item.sessionIndex))?.value.trim())blockers.push("Enter a session label for this session");
    return {...item,blockers};
  });
}
function invalidateReviewConfirmation(message){
  currentApprovedRows=[];
  currentPrepared=null;
  savePanel.classList.add("hidden");
  prepareButton.disabled=true;
  if(message)status(message);
}
function renderDraft(draft){
  const previousMappings=new Map([...metricInputs].map(([row,select])=>[row,select.value]));
  const previousExerciseNames=new Map([...exerciseNameInputs].map(([row,input])=>[row,input.value]));
  const previousStatuses=new Map(reviewItems.map(item=>[item.id,item.status]));
  const previousManualBlockAccepted=new Set(reviewItems.filter(item=>item.manualBlockAccepted).map(item=>item.sourceRow));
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
    const requiresBlockAcceptance=(movement.reviewIssues??[]).some(issue=>issue.code==="SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW");
    const manualBlockAccepted=previousManualBlockAccepted.has(sourceRow);
    const item=element("div","","movement");item.id="import-row-"+sourceRow;item.tabIndex=-1;
    const title=movement.exercise??movement.name??(requiresExercise?"Movement name needed":movement.dayType==="rest"?"Rest day":movement.dayType==="incomplete"?"Incomplete session row":"Unassigned source row");
    const titleNode=element("strong",title);item.append(titleNode);
    item.append(element("div","Source row "+sourceRow+" · "+(movement.metric??movement.dayType??"metric not specified")+(contextText?" · "+contextText:""),"source"));
    if(movement.prescription&&Object.keys(movement.prescription).length)item.append(element("div",JSON.stringify(movement.prescription),"source"));
    if(!requiresMetric&&movement.exercise&&movement.dayType!=="rest"&&movementCanUse(movement).length===0){
      item.append(element("p","This movement will be preserved in the shared workout plan and opened in BFIT's typed workout runner, which tracks its own measurement type. It will not be converted into ordinary reps.","muted"));
    }
    const sourceCells=movement.source??[];const sourceEntries=sourceCells.map(cell=>{const locator=cell.address??(Number.isInteger(cell.sourceTableRow)?"Table "+(Number.isInteger(cell.sourceBlock)?cell.sourceBlock+1:"")+" row "+cell.sourceTableRow+" col "+cell.column:"Column "+cell.column);return {label:locator+" · "+(cell.header||"Source"),value:String(cell.raw??"")};}).filter(entry=>entry.value.trim()!=="");
    if(sourceEntries.length){const sourceDetails=element("details");sourceDetails.append(element("summary","Original cells ("+sourceEntries.length+")"));for(const entry of sourceEntries){const sourceCell=element("p",entry.label+": "+entry.value,"source");sourceDetails.append(sourceCell);}item.append(sourceDetails);}
    const sourceLinks=sourceCells.filter(cell=>cell.hyperlink?.safeUrl);
    if(sourceLinks.length){
      const links=element("details");links.append(element("summary","Source demo links"));
      for(const cell of sourceLinks){const link=element("a",(cell.header??"Source link")+": "+(cell.raw||cell.hyperlink.display||cell.hyperlink.safeUrl));link.href=cell.hyperlink.safeUrl;link.target="_blank";link.rel="noopener noreferrer";links.append(link);}
      item.append(links);
    }
    if(movement.reviewIssues?.length)item.append(element("div",requiresBlockAcceptance?"Review note: this source cell contains a combined workout description.":"Needs correction before approval: "+movement.reviewIssues.map(issue=>issue.code).join(", "),"source"));
    if(requiresBlockAcceptance)item.append(element("p",manualBlockAccepted?"Accepted as one workout block. The full source text will be kept together.":"This cell may contain several exercise instructions. Approving it will keep the complete text together as one workout block instead of guessing how to split it.","muted"));
    if(requiresSession){
      const label=element("label","Assign this row to a session");
      const input=element("input");input.type="text";input.maxLength=120;input.placeholder="e.g. Monday AM";input.dataset.sessionSourceRow=String(sourceRow);
      if(previousSessionLabels.has(String(sourceRow)))input.value=previousSessionLabels.get(String(sourceRow));
      rowSessionInputs.set(String(sourceRow),input);
      input.addEventListener("input",()=>invalidateReviewConfirmation("Session grouping changed. Confirm the reviewed selection again."));
      label.append(input);item.append(label);
    }
    if(requiresExercise){
      const label=element("label","Exercise name");
      const input=element("input");input.type="text";input.maxLength=120;input.placeholder="Enter the movement name";input.dataset.exerciseSourceRow=String(sourceRow);
      if(previousExerciseNames.has(String(sourceRow)))input.value=previousExerciseNames.get(String(sourceRow));
      exerciseNameInputs.set(String(sourceRow),input);
      input.addEventListener("input",()=>{titleNode.textContent=input.value.trim()||"Movement name needed";invalidateReviewConfirmation("Exercise correction changed. Confirm the reviewed selection again.");});
      label.append(input);item.append(label);
      if(movementCanUse(movement).length){const picker=attachExerciseLibraryPicker(item,input,{uniqueOnly:true});item.append(picker.message,picker.suggestions);}
    }
    if(requiresMetric){
      const select=element("select");select.required=true;select.dataset.sourceRow=String(sourceRow);
      const first=element("option","Choose tracking method");first.value="";select.append(first);
      const allowed=movementCanUse(movement);
      if(allowed.length){
        for(const value of allowed){const option=element("option",value==="loaded-repetitions"?"Track loaded reps":"Track repetitions");option.value=value;select.append(option);}
      }else{
        const option=element("option","Unsupported metric: held for later");option.value="";option.disabled=true;select.append(option);
      }
      if(previousMappings.has(String(sourceRow)))select.value=previousMappings.get(String(sourceRow));
      metricInputs.set(String(sourceRow),select);
      select.addEventListener("change",()=>invalidateReviewConfirmation("Tracking method changed. Confirm the reviewed selection again before preparing the program."));
      const mappingLabel=element("label","BFIT tracking method");mappingLabel.append(select);item.append(mappingLabel);
    }
    item.append(element("div","Review status: "+(previousStatuses.get(rowId)??"pending"),"source"));
    const rowActions=element("div","","actions");
    const approve=element("button",requiresBlockAcceptance?(manualBlockAccepted?"Accepted as one workout block":"Accept this as one workout block"):requiresMetric?"Approve this movement":"Approve this source row");approve.type="button";approve.disabled=requiresBlockAcceptance&&manualBlockAccepted&&previousStatuses.get(rowId)==="approved";
    approve.addEventListener("click",()=>{
      if(requiresBlockAcceptance)reviewItems=reviewItems.map(entry=>entry.id===rowId?{...entry,manualBlockAccepted:true}:entry);
      syncReviewItems();reviewItems=approveReviewItem(reviewItems,rowId);invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");renderDraft(currentDraft);document.getElementById("import-row-"+sourceRow)?.focus();
    });
    const reject=element("button",requiresMetric?"Reject this movement":"Reject this source row");reject.type="button";reject.className="secondary";
    reject.addEventListener("click",()=>{
      syncReviewItems();reviewItems=rejectReviewItem(reviewItems,rowId);invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");renderDraft(currentDraft);document.getElementById("import-row-"+sourceRow)?.focus();
    });
    rowActions.append(approve,reject);item.append(rowActions);
    const selection=element("label","Select for bulk action");const check=element("input");check.type="checkbox";check.dataset.reviewSelect=String(sourceRow);
    check.addEventListener("change",()=>{if(check.checked)selectedReviewRows.add(sourceRow);else selectedReviewRows.delete(sourceRow);});
    selection.append(check);item.append(selection);
    container.append(item);
    const blockers=[];
    if(requiresMetric)blockers.push("Choose a supported BFit tracking method");
    if(requiresSession)blockers.push("Assign a session label");
    reviewItems.push({id:rowId,sourceRow,sessionIndex,requiresExercise,requiresMetricMapping:requiresMetric,requiresBlockAcceptance,manualBlockAccepted,sourceIssues:movement.reviewIssues??[],blockers,status:previousStatuses.get(rowId)??"pending"});
  };
  for(const [sessionIndex,session] of draft.sessions.entries()){
    const section=element("section","","panel");section.id="import-session-"+(sessionIndex+1);section.tabIndex=-1;
    const heading=element("h3",session.sourceSessionLabel??("Session "+(sessionIndex+1)));
    section.append(heading);
    const sessionLabel=element("label","Session label");
    const sessionInput=element("input");sessionInput.type="text";sessionInput.maxLength=120;sessionInput.placeholder="e.g. Monday AM";
    sessionInput.value=previousSessionGroupLabels.get(String(sessionIndex))??session.sourceSessionLabel??"";
    sessionInput.dataset.sessionIndex=String(sessionIndex);
    sessionLabelInputs.set(String(sessionIndex),sessionInput);
    sessionInput.addEventListener("input",()=>{heading.textContent=sessionInput.value.trim()||("Session "+(sessionIndex+1));invalidateReviewConfirmation("Session label changed. Confirm the reviewed selection again.");});
    sessionLabel.append(sessionInput);section.append(sessionLabel);
    const sessionActions=element("div","","actions");
    const approveSession=element("button","Approve eligible rows in this session");approveSession.type="button";
    approveSession.addEventListener("click",()=>{
      syncReviewItems();
      const ids=reviewItems.filter(x=>session.sourceRows.some(row=>row.sourceRow===x.sourceRow)&&!x.blockers.length).map(x=>x.id);
      if(ids.length)reviewItems=approveSelectedReviewItems(reviewItems,ids);
      invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");
      renderDraft(currentDraft);document.getElementById("import-session-"+(sessionIndex+1))?.focus();
    });
    sessionActions.append(approveSession);section.append(sessionActions);
    const movementRows=new Set(session.movements.map(m=>m.sourceRow));
    for(const movement of session.movements)renderRow(movement,section,{requiresMetric:movementCanUse(movement).length>0,sessionIndex});
    for(const row of session.sourceRows??[]){
      if(movementRows.has(row.sourceRow))continue;
      const raw=(row.cells??row.source??[]).map(cell=>(cell.header??("Column "+cell.column))+": "+String(cell.raw??"")).join(" · ");
      const needsExercise=row.dayType==="incomplete"||(row.reviewIssues??[]).some(issue=>issue.code==="MISSING_EXERCISE");
      renderRow({...row,source:row.source??row.cells??[]},section,{requiresMetric:needsExercise,requiresExercise:needsExercise,contextText:raw,sessionIndex});
    }
    reviewContent.append(section);
  }
  if(draft.unassignedRows?.length){
    const unassigned=element("section","","panel");unassigned.id="import-unassigned-rows";
    unassigned.append(element("h3","Rows needing a session label"),element("p","These rows were extracted, not discarded. Assign each to a session, choose a supported tracking method when applicable, then approve or reject it.","muted"));
    for(const entry of draft.unassignedRows){
      const context=entry.sourceContext?.day??entry.sourceContext?.date??"Day/date not supplied";
      const needsExercise=entry.item.dayType==="incomplete"||(entry.item.reviewIssues??[]).some(issue=>issue.code==="MISSING_EXERCISE");
      renderRow(entry.item,unassigned,{requiresSession:true,requiresMetric:needsExercise||movementCanUse(entry.item).length>0,requiresExercise:needsExercise,contextText:context});
    }
    reviewContent.append(unassigned);
  }
  const bulk=element("section","","panel");
  const approveSelected=element("button","Approve selected eligible rows");approveSelected.type="button";
  approveSelected.addEventListener("click",()=>{
    syncReviewItems();const ids=reviewItems.filter(x=>selectedReviewRows.has(x.sourceRow)).map(x=>x.id);
    if(ids.length)reviewItems=approveSelectedReviewItems(reviewItems,ids);
    invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");
    renderDraft(currentDraft);document.querySelector("#review-content .review-progress")?.focus();
  });
  const rejectSelected=element("button","Reject selected rows");rejectSelected.type="button";rejectSelected.className="secondary";
  rejectSelected.addEventListener("click",()=>{
    syncReviewItems();const ids=reviewItems.filter(x=>selectedReviewRows.has(x.sourceRow)).map(x=>x.id);
    if(ids.length)reviewItems=rejectSelectedReviewItems(reviewItems,ids);
    invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");
    renderDraft(currentDraft);document.querySelector("#review-content .review-progress")?.focus();
  });
  const approveAll=element("button","Approve all eligible rows");approveAll.type="button";
  approveAll.addEventListener("click",()=>{syncReviewItems();reviewItems=approveAllEligibleReviewItems(reviewItems);invalidateReviewConfirmation("Review decisions changed. Confirm the reviewed selection again.");renderDraft(currentDraft);document.querySelector("#review-content .review-progress")?.focus();});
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
  syncReviewItems();
  const counts=reviewItems.reduce((total,item)=>{total[item.status]=(total[item.status]??0)+1;if(item.blockers?.length)total.blocked++;return total;},{approved:0,rejected:0,pending:0,blocked:0});
  const progress=element("div","","review-progress");progress.tabIndex=-1;progress.setAttribute("role","status");progress.setAttribute("aria-live","polite");
  const progressTitle=element("strong","Review progress");progress.append(progressTitle);
  progress.append(element("span",counts.approved+" approved"));
  progress.append(element("span",counts.rejected+" rejected"));
  progress.append(element("span",counts.pending+" pending"));
  if(counts.blocked)progress.append(element("span",counts.blocked+" need corrections"));
  const navigation=element("nav","","review-navigation");navigation.setAttribute("aria-label","Jump to a workout session");
  for(const [index,session] of draft.sessions.entries()){
    const link=element("a",session.sourceSessionLabel??("Session "+(index+1)));link.href="#import-session-"+(index+1);navigation.append(link);
  }
  if(draft.unassignedRows?.length){const link=element("a","Unassigned rows");link.href="#import-unassigned-rows";navigation.append(link);}
  const approveState=element("p","Approve individually, by session, selected rows, or all eligible rows. Reject anything you do not want included. Then confirm the selection.","muted");
  reviewContent.prepend(progress,navigation,approveState);
  prepareButton.disabled=true;
}
async function prepareProgram(){
  if(trainingPlanPersonalProgramCandidate){
    if(!programName.value.trim()){status("Enter a program name first.");return;}
    try{
      currentPrepared=prepareReviewedPersonalProgramCandidate(trainingPlanPersonalProgramCandidate,{
        name:programName.value.trim(),
        executionMetricBySourceRow:trainingPlanExecutionMetricBySourceRow,
        idFactory:()=> "bfit_import_"+crypto.randomUUID()
      });
      if(currentPrepared.status!=="READY_FOR_EXPLICIT_SAVE"){
        savePanel.classList.add("hidden");
        status(currentPrepared.reason??"Training Plan record preparation needs more review.");
        return;
      }
      preparedSummary.textContent=currentPrepared.program.name+" · "+currentPrepared.program.sessions.length+" retained day(s) · "+currentPrepared.program.sessions.reduce((n,s)=>n+s.movements.length,0)+" workout movement(s) · original 56-day schedule and source notes retained.";
      savePanel.classList.remove("hidden");
      status("Training Plan Personal record validated. Nothing has been saved yet.");
    }catch(error){status("Training Plan preparation stopped safely: "+String(error?.message??error));}
    return;
  }
  if(!selectedFile||!currentDraft){status("Review a file before preparing it.");return;}
  if(!programName.value.trim()){status("Enter a program name first.");return;}
  const executionMetricBySourceRow={};
  for(const [row,select] of metricInputs)if(select.value)executionMetricBySourceRow[row]=select.value;
  const ext=extension(selectedFile),opts={
    name:programName.value.trim(),defaultSessionLabel:defaultSession.value.trim()||undefined,
    sheetName:(ext===".xlsx"||ext===".xlsm")?sheetSelect.value:undefined,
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
    manualBlockAcceptedSourceRows:reviewItems.filter(item=>item.manualBlockAccepted&&item.status==="approved").map(item=>item.sourceRow),
    idFactory:()=> "bfit_import_"+crypto.randomUUID()
  };
  try{
    currentPrepared=await prepareBrowserPersonalImport(selectedFile,opts);
    if(currentPrepared.status!=="READY_FOR_EXPLICIT_SAVE"){
      savePanel.classList.add("hidden");status(currentPrepared.reason??"This program still needs review. Unsupported movements have not been converted.");return;
    }
    const enginePlan=currentPrepared.program.source.enginePlan;
    const engineMovements=enginePlan.sessions.reduce((n,session)=>n+session.movements.length,0);
    const sessionModes=currentPrepared.program.sessions.map(session=>{
      const modes=(session.movements??[]).map(movement=>movement.sourceDetails?.additionalFields?.manualBlockAcceptedAsWorkoutBlock===true||movementCanUse(movement).length===0?"typed":"standard");
      return {standard:modes.includes("standard"),typed:modes.includes("typed")};
    });
    const standardSessions=sessionModes.filter(mode=>mode.standard&&!mode.typed).length;
    const typedSessions=sessionModes.filter(mode=>mode.typed&&!mode.standard).length;
    const mixedSessions=sessionModes.filter(mode=>mode.standard&&mode.typed).length;
    preparedSummary.textContent=currentPrepared.program.name+" · "+currentPrepared.program.sessions.length+" session(s) · "+engineMovements+" workout item(s) retained · "+standardSessions+" standard-tracker session(s) · "+typedSessions+" typed-instruction session(s) · "+mixedSessions+" mixed session(s) preserved as reviewed. Nothing has been saved yet.";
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
    successSummary.textContent=currentPrepared.program.name+" is saved to My Workouts on this device. "+currentPrepared.program.sessions.length+" session(s) are ready for you to open and check.";
    savePanel.classList.add("hidden");
    successPanel.classList.remove("hidden");
    successPanel.scrollIntoView({behavior:"smooth",block:"start"});
    status("Saved successfully. Open My Workouts to confirm the plan is listed, then open it once on the device you will use Monday.");
  }catch(error){status("Save failed safely: "+String(error?.message??error));}
  finally{saveButton.disabled=false;}
}
fileInput.addEventListener("change",inspectSelectedFile);
reviewButton.addEventListener("click",reviewSelectedFile);
prepareButton.addEventListener("click",prepareProgram);
saveButton.addEventListener("click",saveProgram);
document.documentElement.dataset.importerReady="true";
