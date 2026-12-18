import { readRecipientTransferFile, prepareRecipientTransferFileForPersonalImport } from "../shared/workout-import/recipient-transfer-browser.mjs";
import { decodeRecipientTransferPackage } from "../shared/workout-import/program-lifecycle-candidate.mjs";
import { savePreparedBrowserPersonalImport } from "../shared/workout-import/browser-personal-import.mjs";
import { inspectAuthority, mutateAuthority } from "../runtime/guest-record-authority.mjs";

const byId=id=>document.getElementById(id);
const fileInput=byId("transfer-file"),reviewButton=byId("review-transfer");
const reviewPanel=byId("review-panel"),movementReview=byId("movement-review");
const acceptance=byId("recipient-acceptance"),prepareButton=byId("prepare-transfer");
const savePanel=byId("save-panel"),saveButton=byId("save-transfer");
const statusNode=byId("status");
let selectedFile=null,decodedPackage=null,prepared=null,metricInputs=new Map();

function status(message){statusNode.textContent=String(message??"");}
function formatPrescription(prescription){
  if(!prescription||typeof prescription!=="object")return "Check the workout details with Coach Bryan before saving.";
  const parts=[];
  if(Number.isFinite(prescription.sets))parts.push(prescription.sets+" sets");
  if(Number.isFinite(prescription.reps))parts.push(prescription.reps+" reps per set");
  if(prescription.duration?.value!=null)parts.push(prescription.duration.value+" "+(prescription.duration.unit??""));
  if(prescription.load?.value!=null)parts.push(prescription.load.value+" "+(prescription.load.unit??""));
  if(prescription.rest?.value!=null)parts.push("Rest "+prescription.rest.value+" "+(prescription.rest.unit??""));
  return parts.length?"Planned: "+parts.join(" · "):"Check the workout details with Coach Bryan before saving.";
}
function node(tag,text,className){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(className)n.className=className;return n;}
function clear(){
  decodedPackage=null;prepared=null;metricInputs=new Map();movementReview.replaceChildren();
  reviewPanel.classList.add("hidden");savePanel.classList.add("hidden");
  acceptance.checked=false;prepareButton.disabled=true;saveButton.disabled=false;
}
function renderPackage(definition){
  movementReview.replaceChildren();metricInputs=new Map();prepareButton.disabled=true;
  for(const [sessionIndex,session] of definition.sessions.entries()){
    const section=node("section","","panel");
    section.append(node("h3",session.sourceSessionLabel||("Session "+(sessionIndex+1))));
    if(session.dayType!=="training")section.append(node("p",session.dayType==="rest"?"Rest day":session.dayType==="blank"?"No exercises listed for this day":"Day details need review","muted"));
    for(const movement of session.movements??[]){
      const row=node("article","","movement");
      row.append(node("strong",movement.name));
      row.append(node("p",formatPrescription(movement.prescription),"muted"));
      const label=node("label","How should you track this exercise?");
      const select=node("select");select.required=true;
      const blank=node("option","Choose tracking method");blank.value="";select.append(blank);
      for(const [value,text] of [["repetitions","Repetitions"],["loaded-repetitions","Loaded repetitions"]]){
        const option=node("option",text);option.value=value;select.append(option);
      }
      select.addEventListener("change",()=>{prepareButton.disabled=!acceptance.checked||[...metricInputs.values()].some(input=>!input.value);});
      label.append(select);row.append(label);section.append(row);
      metricInputs.set(String(movement.sourceRow),select);
    }
    movementReview.append(section);
  }
  byId("program-title").textContent=definition.name;
  const sessionCount=definition.sessions.length;
  const exerciseCount=definition.sessions.reduce((n,s)=>n+(s.movements?.length??0),0);
  byId("program-summary").textContent=sessionCount+" "+(sessionCount===1?"session":"sessions")+" · "+
    exerciseCount+" "+(exerciseCount===1?"exercise":"exercises");
  reviewPanel.classList.remove("hidden");
  status("Workout checked. Choose how to track each exercise, then confirm you want to save it.");
}
async function inspectFile(){
  clear();selectedFile=fileInput.files?.[0]??null;reviewButton.disabled=true;
  if(!selectedFile){status("Choose a .bfitprogram file.");return;}
  if(selectedFile.size<1||selectedFile.size>2_000_000||!selectedFile.name.toLowerCase().endsWith(".bfitprogram")){
    status("Choose a valid .bfitprogram file no larger than 2 MB.");return;
  }
  reviewButton.disabled=false;status("File selected. Press Review program file to validate it.");
}
async function reviewFile(){
  reviewButton.disabled=true;
  const read=await readRecipientTransferFile(selectedFile);
  if(read.status!=="TRANSFER_FILE_VALIDATED"){status(read.reason??"The transfer file could not be validated.");reviewButton.disabled=false;return;}
  const decoded=decodeRecipientTransferPackage(read.serialized);
  if(decoded.status!=="TRANSFER_PACKAGE_DECODED"||decoded.authority!=="none"){
    status(decoded.reason??"The transfer package is invalid.");reviewButton.disabled=false;return;
  }
  decodedPackage=decoded;renderPackage(decoded.candidate.release.definition);
  reviewButton.disabled=false;
}
acceptance.addEventListener("change",()=>{
  prepareButton.disabled=!acceptance.checked||[...metricInputs.values()].some(input=>!input.value);
});
async function prepare(){
  if(!selectedFile||!decodedPackage||!acceptance.checked){status("Check the workout and confirm before continuing.");return;}
  const executionMetricBySourceRow=Object.fromEntries([...metricInputs].map(([row,input])=>[row,input.value]));
  if(Object.values(executionMetricBySourceRow).some(value=>!value)){status("Choose a tracking method for every exercise.");return;}
  prepareButton.disabled=true;
  try{
    prepared=await prepareRecipientTransferFileForPersonalImport(selectedFile,{
      recipientAccepted:true,executionMetricBySourceRow,
      name:decodedPackage.candidate.release.definition.name,
      idFactory:()=>"bfit_transfer_"+crypto.randomUUID()
    });
    if(prepared.status!=="READY_FOR_EXPLICIT_SAVE"){
      status(prepared.reason??"The program needs additional review.");return;
    }
    byId("save-summary").textContent=prepared.program.name+" · "+prepared.program.sessions.length+
      " session(s) · "+prepared.program.sessions.reduce((n,s)=>n+s.movements.length,0)+" movement(s). Nothing has been saved yet.";
    savePanel.classList.remove("hidden");status("Everything is ready. Press Save to add this workout to My workouts.");
  }catch(error){status("Program preparation stopped safely: "+String(error?.message??error));}
  finally{prepareButton.disabled=false;}
}
async function save(){
  if(!prepared||prepared.status!=="READY_FOR_EXPLICIT_SAVE"){status("Prepare and review the program before saving.");return;}
  saveButton.disabled=true;
  try{
    const authority=await inspectAuthority(indexedDB);
    if(authority.status!=="ready"||!authority.snapshot){status("Personal local storage is not ready. Nothing was saved.");return;}
    const result=await savePreparedBrowserPersonalImport(prepared,{
      idb:indexedDB,expectedRevision:authority.snapshot.revision,inspectAuthority,mutateAuthority
    });
    if(!result.ok){status(result.error??"The save could not be confirmed. Try again after reviewing.");return;}
    status("Saved to My workouts on this device. Open My workouts when you are ready to begin.");
    savePanel.classList.add("hidden");
  }catch(error){status("Save failed safely: "+String(error?.message??error));}
  finally{saveButton.disabled=false;}
}
fileInput.addEventListener("change",inspectFile);
reviewButton.addEventListener("click",reviewFile);
prepareButton.addEventListener("click",prepare);
saveButton.addEventListener("click",save);
document.documentElement.dataset.transferReady="true";
