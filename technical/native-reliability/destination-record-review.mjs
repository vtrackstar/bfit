// Private, read-only destination UI. No transfer, active restore, upload, or training actions.
import {parseBackup,reviewNativeBackup} from "./runtime/local-record-backup.fixture.mjs";
import {reviewImported5K} from "./runtime/review-imported-5k-disposition.mjs";
const origin="https://bfit-restore-fixture.invalid",path="/bfit/app-rehearsal/destination-record-review.html",limit=32*1024*1024;
const el=id=>document.getElementById(id);
const input=el("record-file"),check=el("check"),clear=el("clear"),status=el("status"),result=el("result"),summary=el("summary"),next=el("next");
let epoch=0,busy=false,available=location.origin===origin&&location.pathname===path&&isSecureContext;
function controls(){input.disabled=!available;check.disabled=!available||busy||input.files.length!==1;clear.disabled=!available||input.files.length===0;}
function reset(message){epoch++;busy=false;result.hidden=true;summary.replaceChildren();next.textContent="";status.textContent=message;controls();}
function line(message){const item=document.createElement("li");item.textContent=message;summary.append(item);}
function showNative(parsed,native,run){
 const count=native.native.guides.filter(g=>g.status==="native-valid").length;
 const routines=native.routines.records.filter(g=>g.semanticStatus==="semantic-checks-passed").length;
 const held=native.native.guides.filter(g=>g.safety==="held").length;
 const interrupted=native.native.guides.filter(g=>g.interrupted).length;
 const safetyRows=parsed.snapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:")).length;
 line(count+" milestone training record types passed initial checks.");
 line(routines+" other training record types passed initial checks.");
 line(safetyRows+" saved safety entries found. A file cannot prove there are no newer concerns.");
 if(held)line("A recorded safety concern affects "+held+" milestone guides.");
 if(interrupted)line(interrupted+" milestone guides contain unfinished work or a training pause.");
 if(run.status==="archive-only")line("Your First 5K: unfinished work or a safety pause needs separate review. Keep this copy; do not restart a saved timer.");
 status.textContent="File checked. No records were changed.";
 next.textContent=run.status==="archive-only"?"Keep the complete file and old browser records. This copy cannot be used to restart training here. Recovery of unfinished records needs a separate review.":"Keep the file privately and retain your original browser records. Initial checks do not establish complete history or authorize restoration.";
 result.hidden=false;
}
if(!available)reset("This private check is not available here.");
else{
 controls();
 input.onchange=()=>reset(input.files.length?"File selected. Check this copy when ready.":"No file selected.");
 clear.onclick=()=>{input.value="";reset("File selection cleared. Your saved file and browser records were not deleted.");};
 addEventListener("pagehide",()=>{input.value="";reset("Select a file again when you return.");});
 addEventListener("pageshow",e=>{if(e.persisted){input.value="";reset("Select a file again when you return.");}});
 check.onclick=async()=>{
  if(busy||input.files.length!==1)return;
  const file=input.files[0];reset("Checking your copy…");const started=epoch;busy=true;controls();
  try{
   if(file.size<1||file.size>limit)throw Error("Unsupported size");
   // Parse and independently native-review the exact same immutable File.
   const parsed=await parseBackup(file),native=await reviewNativeBackup(indexedDB,file);
   if(started!==epoch)return;
   if(parsed.digest!==native.digest||native.disposition==="invalid-native-evidence"||!native.routines?.records||native.native.guides.some(g=>g.status==="native-invalid"||g.safety==="invalid")||native.routines.records.some(g=>g.semanticStatus==="manual-review-required"))throw Error("Native review required");
   const run=reviewImported5K(parsed.snapshot,native.native);
   if(run.status==="blocked-invalid")throw Error("Attempt review required");
   showNative(parsed,native,run);
  }catch{if(started===epoch){status.textContent="This copy could not be verified. Keep your original file and browser records. Do not clear or replace your saved data.";}}
  finally{if(started===epoch){busy=false;controls();}}
 };
}
