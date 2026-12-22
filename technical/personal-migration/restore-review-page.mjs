// Private qualification UI; not part of the admitted public package.
import {inspectGuestAuthority,validateGuestSnapshot,reviewOnlyRestoreTransactionCandidate} from "../../runtime/guest-record-authority.mjs";
import {reviewEncryptedAuthorityBackup} from "./authority-restore-review.mjs";
const byId=id=>document.getElementById(id);
const file=byId("restore-file"),phrase=byId("restore-passphrase"),button=byId("review-button"),status=byId("restore-status"),summary=byId("review-summary");
const approval=byId("restore-approval"),checkpointFile=byId("checkpoint-file"),checkpointPhrase=byId("checkpoint-passphrase"),incomingPhrase=byId("incoming-passphrase"),confirm=byId("restore-confirm"),apply=byId("apply-restore"),cancel=byId("cancel-restore"),applyStatus=byId("apply-status");
let busy=false,generation=0,approved=null;
function clearApproval(){
 approved=null;approval.hidden=true;checkpointFile.value="";checkpointPhrase.value="";incomingPhrase.value="";confirm.checked=false;applyStatus.textContent="";
}
function updateApproval(){
 apply.disabled=busy||!approved||!checkpointFile.files?.[0]||checkpointFile.files[0].size>40_000_000||[...checkpointPhrase.value].length<12||[...incomingPhrase.value].length<12||!confirm.checked;
 cancel.disabled=busy;
 for(const control of [file,phrase,checkpointFile,checkpointPhrase,incomingPhrase,confirm])control.disabled=busy;
}
for(const control of [checkpointFile,checkpointPhrase,incomingPhrase,confirm])control.addEventListener("input",updateApproval);
checkpointFile.addEventListener("change",updateApproval);
cancel.addEventListener("click",()=>{if(busy)return;generation++;clearApproval();summary.hidden=true;file.value="";phrase.value="";status.textContent="Review cleared. Your records are unchanged.";update();});

function update(){button.disabled=busy||!file.files?.[0]||file.files[0].size>40_000_000||[...phrase.value].length<12;updateApproval();}
function changed(){generation++;clearApproval();summary.hidden=true;status.textContent=file.files?.[0]?.size>40_000_000?"This file is larger than the supported 40 MB limit.":"Choose your backup and enter its passphrase.";update();}
file.addEventListener("change",changed);phrase.addEventListener("input",changed);
const count=(id,n)=>{byId(id).textContent=String(n);};
byId("review-form").addEventListener("submit",async event=>{
 event.preventDefault();if(button.disabled)return;
 const selected=file.files[0],secret=phrase.value,token=++generation;
 busy=true;clearApproval();summary.hidden=true;update();status.textContent="Checking your backup. Nothing is being changed.";
 try{
  const destination=await inspectGuestAuthority(indexedDB);
  if(destination.status!=="ready"){if(token===generation)status.textContent="This device needs a storage review before restoration can be considered. Your data has not changed.";return;}
  const envelope=JSON.parse(await selected.text());
  const review=await reviewEncryptedAuthorityBackup(envelope,secret,{targetOrigin:location.origin,destination:destination.snapshot,validateSnapshot:validateGuestSnapshot});
  const after=await inspectGuestAuthority(indexedDB);
  if(token!==generation)return;
  if(after.status!=="ready"||JSON.stringify(after.snapshot)!==JSON.stringify(destination.snapshot)){status.textContent="Your saved records changed during review. Review the file again.";return;}
  if(!review.reviewDigest){status.textContent="This backup cannot be reviewed safely on this device. Keep the original file and your existing data.";return;}
  count("new-count",review.insertCount);count("same-count",review.unchangedCount);count("conflict-count",review.conflicts.length);count("deferred-count",review.deferred.length);
  byId("review-next").textContent=review.conflicts.length?"Some saved record groups differ. No records will be overwritten.":review.deferred.length?"Some other saved records require additional review. Nothing has been imported.":!review.ready?"This combination of records needs a compatibility review.":review.insertCount===0?"These records are already on this device. No restoration is needed.":"These records passed the review. A verified backup of this device and your explicit approval will be required before restoration.";
  summary.hidden=false;status.textContent="Backup reviewed. Your current records are unchanged.";
  if(review.ready&&review.insertCount>0){approved={envelope,reviewDigest:review.reviewDigest};approval.hidden=false;}
 }catch{if(token===generation)status.textContent="The backup could not be reviewed. Check your file and passphrase and keep the original file unchanged.";}
 finally{if(token===generation)phrase.value="";busy=false;update();}
});
update();

byId("approval-form").addEventListener("submit",async event=>{
 event.preventDefault();if(apply.disabled||!approved||busy)return;
 const plan=approved,selected=checkpointFile.files[0],incomingSecret=incomingPhrase.value,checkpointSecret=checkpointPhrase.value;
 busy=true;update();applyStatus.textContent="Checking both backups and the approved review before saving.";
 try{
  const checkpoint=JSON.parse(await selected.text());
  const result=await reviewOnlyRestoreTransactionCandidate(indexedDB,{incomingEnvelope:plan.envelope,incomingPassphrase:incomingSecret,preRestoreEnvelope:checkpoint,preRestorePassphrase:checkpointSecret,approvedReviewDigest:plan.reviewDigest,confirmed:true});
  if(!result.ok)throw Error("Records changed");
  clearApproval();summary.hidden=true;file.value="";phrase.value="";
  status.textContent=result.noOp?"These records are already on this device. Nothing was changed.":"Restoration complete. "+result.insertCount+" record groups were added. Your existing record groups were preserved.";
 }catch{
  clearApproval();summary.hidden=true;phrase.value="";
  status.textContent="Restoration could not be completed. Review the backup again and use a verified backup of the current device. No record groups were added.";
 }finally{busy=false;update();}
});
addEventListener("pagehide",()=>{clearApproval();phrase.value="";},{once:true});
