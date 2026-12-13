// Exact private connected account derivative: lock all existing account review
// actions and add explicit offline download/resume. No change to base source.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const raw=readFileSync("technical/ux-launch-audit/connected-account-entry.mjs");
assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),"1f2cd0c6908e7e7bae12b069b6850d3e10758f1a");
let t=raw.toString("utf8");
function exact(a,b){assert.equal(t.split(a).length,2,a);t=t.replace(a,b);}
exact('const root=document.querySelector("[data-connected-training]");', 'import {withConnectedTrainingLock} from "../provider-sandbox/connected-training-lock-candidate.mjs";\nconst root=document.querySelector("[data-connected-training]");');
exact('const buttons=[...root.querySelectorAll("button")].filter(b=>b!==cancelButton);', 'const offlineLink=document.createElement("a");offlineLink.href="/bfit/app/downloaded-workout/index.html";offlineLink.textContent="Open downloaded workout on this device";root.insertBefore(offlineLink,message);\nfor(const [action,label] of [["offline-download","Download selected training day"],["offline-sync","Review and synchronize downloaded workout"]]){const b=document.createElement("button");b.type="button";b.dataset.action=action;b.textContent=label;root.insertBefore(b,message);}\nconst offlineNote=document.createElement("p");offlineNote.textContent="Download only on a private device. Open the downloaded workout and prepare offline opening before disconnecting. Saved entries remain on this device until you confirm synchronization.";\nroot.insertBefore(offlineNote,message);\nconst buttons=[...root.querySelectorAll("button")].filter(b=>b!==cancelButton);');
exact('for(const button of buttons)button.addEventListener("click",()=>review(button.dataset.action));','for(const button of buttons)button.addEventListener("click",()=>locked(()=>review(button.dataset.action)));');
exact('let generation=0,busy=false,deviceReview=null;', 'let generation=0,busy=false,deviceReview=null;\nconst locked=async fn=>{try{await withConnectedTrainingLock(fn);}catch{message.textContent="Another account review is active or this browser cannot safely coordinate saves. Keep your local records.";} };');
exact('  if(action==="export"){','  if(action==="offline-download"||action==="offline-sync"){\n   const {downloadAccountWorkout,synchronizeAccountWorkout}=await import("../provider-sandbox/account-downloaded-workout-bridge-candidate.mjs");\n   if(action==="offline-download"){\n    const date=root.querySelector("[data-journal-date]").value;\n    if(!date){message.textContent="Choose a training date first.";return;}\n    if(!window.confirm("Download this training day to this private device?"))return;\n    const r=await downloadAccountWorkout({scope,date,fetcher,active,explicit:true});\n    if(active())message.textContent=r.sessionCount+" sessions saved locally. Open the downloaded workout and prepare offline opening before disconnecting.";\n   }else{\n    if(!window.confirm("Review the original account and send saved workout entries?"))return;\n    const r=await synchronizeAccountWorkout({scope,fetcher,active,explicit:true});\n    if(active())message.textContent=r.status==="synced"?"Downloaded workout synchronized.":"Workout needs review. Pending entries remain on this device.";\n   }return;\n  }\n  if(action==="export"){');
// Wrap asynchronous dynamically created controls at assignment, not by
// intercepting fetch alone (the receipt reservation is part of the operation).
let count=0;
t=t.replace(/(\b(?:button|save|download|combined)\.onclick=)async\(\)=>\{/g,(_,p)=>{count++;return p+"async()=>locked(async()=>{";});
assert.equal(count,7);
// Match closing brace for each new locked callback with a lexical scanner.
// Source is pinned; callback boundaries are also checked by exact indentation.
const lines=t.split("\n");
let pending=null,closed=0;
for(let i=0;i<lines.length;i++){
 if(/\.onclick=async\(\)=>locked\(async\(\)=>\{$/.test(lines[i])){
  assert.equal(pending,null);pending=lines[i].match(/^\s*/)[0];continue;
 }
 if(pending!==null&&lines[i]===pending+"};"){lines[i]=pending+"});";pending=null;closed++;}
}
assert.equal(closed,count);assert.equal(pending,null);t=lines.join("\n");
writeFileSync(process.argv[2],t,{flag:"wx"});
