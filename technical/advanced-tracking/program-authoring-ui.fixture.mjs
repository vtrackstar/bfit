import {createAuthor} from "./program-authoring.fixture.mjs";
const m=createAuthor(),$=id=>document.getElementById(id);
m.setup({id:"fixture-plan",label:"Sample preparation",mode:"cycle",start:"2027-01-01",end:"2027-01-31",cycles:[{id:"fixture-m1",kind:"microcycle",label:"Microcycle 1",start:"2027-01-01",end:"2027-01-10"},{id:"fixture-m2",kind:"microcycle",label:"Microcycle 2",start:"2027-01-11",end:"2027-01-20"}]});
const sample="Session 1: Track\n4 x 10m hill sprint\n4 x 10m sled sprint\nSession 2: Strength\n3x30s ISO total @70% MVC";
m.save({localDate:"2027-01-04",raw:sample,expectedVersion:1});
let selected="2027-01-04",shown=null;
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
function msg(t){$("message").textContent=t;}
const measures={distanceM:"Distance (m)",timedZoneM:"Timed zone (m)",holdSeconds:"Hold (s)",workSeconds:"Work (s)",sessionSeconds:"Session (s)",recoverySeconds:"Recovery (s)",repetitions:"Repetitions",contacts:"Contacts"};
function render(loadText=false){
 const v=m.view(),p=m.preview(selected);shown=p;const cycle=v.plan.cycles.find(c=>selected>=c.start&&selected<=c.end);
 $("cycle").textContent=v.plan.label+" · "+(cycle?.label??"No named block");$("date").value=selected;
 if(loadText)$("raw").value=p.raw??"";
 $("confirm").checked=false;$("review").disabled=!(p.saved&&p.candidate?.status==="candidate"&&!p.review&&$("raw").value===p.raw);
 $("day-status").textContent=p.review?"Interpretation reviewed":p.saved?"Saved draft":"No saved draft";
 const out=$("preview");out.replaceChildren();
 if(!p.saved){out.append(el("p","No saved draft to review."));}
 else{const c=p.candidate;out.append(el("p",c.status==="candidate"?"Recognized notation — check the details.":"Some details need review."));
 if(c.reason)out.append(el("p",c.reason));
 if(c.dayType==="rest")out.append(el("p","Planned rest."));if(c.dayType==="unplanned")out.append(el("p","Unplanned day."));
 for(const s of c.sessions){out.append(el("h3",s.title));for(const b of s.blocks){if(b.type!=="ordinary")out.append(el("p",b.type+" · "+b.rounds+" rounds"));for(const l of b.lines){out.append(el("p",l.raw));const q=l.interpretation;const vals=Object.entries(q.planned??{}).filter(([k,x])=>x!==null&&Object.hasOwn(measures,k)).map(([k,x])=>measures[k]+": "+x);if(vals.length)out.append(el("p","Candidate: "+vals.join(" · ")));for(const w of q.warnings??[])out.append(el("p","Review: "+w));}}}
 for(const w of c.warnings??[])out.append(el("p","Line "+w.line+": "+w.message));}
 $("days").replaceChildren();for(const d of v.days){const b=el("button",d.date+" · "+d.dayType+(d.reviewed?" · Reviewed":""));b.type="button";b.addEventListener("click",()=>open(d.date));$("days").append(b);}
}
function dirty(){return $("raw").value!==(shown?.raw??"");}
function open(date){if(dirty()&&!window.confirm("Discard unsaved text changes?")){$("date").value=selected;return;}const p=m.preview(date);if(!p.ok){msg(p.message);return;}selected=date;render(true);msg("Day opened.");}
$("open").addEventListener("click",()=>open($("date").value));
$("raw").addEventListener("input",()=>{$("confirm").checked=false;$("review").disabled=true;msg("Unsaved changes. Save a draft to review the latest text.");});
$("save").addEventListener("click",()=>{const r=m.save({localDate:selected,raw:$("raw").value,expectedVersion:m.view().version});msg(r.ok?"Draft saved. Review the interpretation.":r.message);if(r.ok)render();});
$("review").addEventListener("click",()=>{if(dirty())return msg("Save the current draft first.");const r=m.review({localDate:selected,expectedVersion:shown.version,dayRevision:shown.dayRevision,raw:shown.raw,confirmed:$("confirm").checked});msg(r.ok?"Interpretation marked reviewed. No workout assigned.":r.message);if(r.ok)render();});
$("copy").addEventListener("click",()=>{if(dirty())return msg("Save the current draft before copying.");const target=$("copy-date").value;if(!target)return msg("Select a destination date.");const offsetDays=(Date.parse(target)-Date.parse(selected))/86400000;const r=m.copyDays({sourceDates:[selected],offsetDays,expectedVersion:m.view().version});msg(r.ok?"Draft copied. Review the new date separately.":r.message);if(r.ok)render();});
render(true);