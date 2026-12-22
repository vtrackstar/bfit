// Private, read-only UI candidate. No storage write or restoration action.
import {inspectGuestAuthority,validateGuestSnapshot} from "../../runtime/guest-record-authority.mjs";
import {reviewEncryptedAuthorityBackup} from "./authority-restore-review.mjs";
const byId=id=>document.getElementById(id);
const file=byId("restore-file"),phrase=byId("restore-passphrase"),button=byId("review-button"),status=byId("restore-status"),summary=byId("review-summary");
let busy=false,generation=0;
function update(){button.disabled=busy||!file.files?.[0]||file.files[0].size>40_000_000||[...phrase.value].length<12;}
function changed(){generation++;summary.hidden=true;status.textContent=file.files?.[0]?.size>40_000_000?"This file is larger than the supported 40 MB limit.":"Choose your backup and enter its passphrase.";update();}
file.addEventListener("change",changed);phrase.addEventListener("input",changed);
const count=(id,n)=>{byId(id).textContent=String(n);};
byId("review-form").addEventListener("submit",async event=>{
 event.preventDefault();if(button.disabled)return;
 const selected=file.files[0],secret=phrase.value,token=++generation;
 busy=true;summary.hidden=true;update();status.textContent="Checking your backup. Nothing is being changed.";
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
 }catch{if(token===generation)status.textContent="The backup could not be reviewed. Check your file and passphrase and keep the original file unchanged.";}
 finally{if(token===generation)phrase.value="";busy=false;update();}
});
update();
