import {emptyBundle,transition} from "./nutrition-local-adapter.mjs";
import {note} from "./nutrition-core.mjs";
import {reviewShare,confirmShare} from "./coach-share-review.mjs";
const $=id=>document.getElementById(id);
const owner="sample-client",today="2026-12-11",recipient="sample-coach",tenant="sample-tenant";
const context={verified:true,fresh:true,actor:owner,role:"client",tenant,assignedCoach:recipient,coachingActive:true,sharingAvailable:true,deletionPending:false,accountFenced:false,consentGeneration:1,sessionEpoch:1,accessGeneration:1,assignmentRevision:1,today};
const template={id:"nutrition-sample",version:2,reminderCategory:"nutrition",title:"Sample habit",action:"Pack a meal.",why:"Plan ahead.",cue:"When packing.",easier:"Choose a meal.",next:"Try again."};
let bundle=emptyBundle(owner);
for(const [i,date] of ["2026-12-07","2026-12-09","2026-12-11"].entries())bundle=transition(bundle,owner,bundle.revision,{type:"diary",action:{type:"add",entry:{id:"food-"+i,date,meal:"Lunch",item:note("Sample private note")}}});
bundle=transition(bundle,owner,bundle.revision,{type:"habit",action:{type:"choose",id:"h1",templateId:template.id,version:2,schedule:{days:[1,2,3,4,5],remind:false}}},{today:"2026-12-07",catalog:[template]});
for(const [date,status] of [["2026-12-07","done"],["2026-12-09","skip"],["2026-12-11","done"]])bundle=transition(bundle,owner,bundle.revision,{type:"habit",action:{type:"record",id:"h1",date,status}},{today,catalog:[template]});
const labels={"food-log-days":"Days with food entries","habit-done":"Habit check-ins marked done","habit-skipped":"Habit check-ins marked skipped","habit-not-recorded":"Scheduled habit check-ins not recorded"};
let pending=null,request=null;
function status(s){$("status").textContent=s;}
function draw(root,payload){root.replaceChildren();for(const [key,value] of Object.entries(payload.fields)){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=labels[key];dd.textContent=String(value);root.append(dt,dd);}}
function clearPreview(){pending=null;request=null;$("preview").hidden=true;$("preview-data").replaceChildren();$("consent").checked=false;$("confirm").disabled=true;}
function clearCoach(){$("coach-view").hidden=true;$("coach-data").replaceChildren();$("coach-range").textContent="";}
$("share-form").addEventListener("input",()=>{clearPreview();clearCoach();status("Review your selection before confirming.");});
$("share-form").addEventListener("submit",ev=>{ev.preventDefault();clearPreview();clearCoach();const selection=[...document.querySelectorAll("input[name=metric]:checked")].map(x=>x.value);if(!selection.length){status("Choose at least one item to review.");return;}request={owner,tenant,recipient,start:$("start").value,end:$("end").value,selection};const r=reviewShare(bundle,request,context);if(r.status!=="preview"){clearPreview();status("Choose a valid date range of up to 31 days, ending on or before the sample date.");return;}pending=r.preview;draw($("preview-data"),pending);$("range").textContent="Sample coach · "+pending.start+" through "+pending.end;$("preview").hidden=false;status("Nothing has been shared. Review your summary.");$("preview-title").focus();});
$("consent").addEventListener("change",()=>{$("confirm").disabled=!pending||!$("consent").checked;});
$("confirm").addEventListener("click",()=>{const r=confirmShare(bundle,request,context,{consent:$("consent").checked,preview:pending});if(r.status!=="synthetic-projection"){clearPreview();status("Review your summary again. Nothing has been shared.");return;}draw($("coach-data"),r.payload);$("coach-range").textContent=r.payload.start+" through "+r.payload.end;$("coach-view").hidden=false;clearPreview();status("Sample confirmed. No information was sent.");$("coach-title").focus();});
$("cancel").addEventListener("click",()=>{clearPreview();status("Preview canceled. Nothing has been shared.");$("share-form").querySelector("button").focus();});
$("clear").addEventListener("click",()=>{clearCoach();status("Sample summary cleared.");$("share-form").querySelector("button").focus();});
