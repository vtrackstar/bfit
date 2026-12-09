// Read-only dashboard over native observations. Preferences are separate.
import {deriveTrainingView,registry} from "./training-read-model.mjs";
import {organizeTraining,changeFocus,emptyFocus} from "./training-focus.mjs";
import {readFocus,saveFocus} from "./training-focus-store.mjs";
import {attachHistory} from "./training-history-detail.mjs";
import {slotStatus} from "../guides/conditioning/calendar.mjs";
import {appCurrent} from "../guides/conditioning/app-state.mjs";
import {copy,metricText,statusText} from "./training-display-copy.mjs";
const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
const section=(host,title,description)=>{const s=el("section");s.append(el("h2",title));if(description)s.append(el("p",description));host.append(s);return s;};
const button=(host,label,fn)=>{const b=el("button",label);b.type="button";b.className="action secondary-action";b.onclick=fn;host.append(b);return b;};
const link=(host,label,path)=>{const a=el("a",label);a.className="action";a.href=path;host.append(a);return a;};
const warning=new Set(["review-safety","safety-paused","review-records"]);
export async function readDashboard(idb){
 // One admitted snapshot supplies validation, projection and safety ledger.
 // Existing inspectFixture retains its legacy conflict-stop checks.
 const authority=await import("../runtime/common-transaction.fixture.mjs");
 const observed=await authority.inspectFixture(idb),prefs=await readFocus(idb);
 if(observed.status!=="ready")return {view:deriveTrainingView({status:observed.status}),prefs};
 const snapshot=observed.snapshot,projection=authority.projectShellRows(snapshot);
 const n=await import("./native-recovery-review.mjs"),r=await import("./routine-record-review.mjs");
 const native=n.reviewNativeSnapshot(snapshot),routines=r.reviewRoutineSemantics(snapshot);
 const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 const pistol=projection.rows.find(([k])=>k==="bfit-first-pistol-squat-v1");
 let journal=null;if(pistol&&native.guides.some(x=>x.guide==="first-pistol-squat"&&x.status==="native-valid")){journal=globalThis.BFitPistolJournal.decode(pistol[1],today);if(journal.ok){const proof=native.guides.find(x=>x.guide==="first-pistol-squat");proof.started=!!journal.state?.plan;proof.interrupted||=Object.values(journal.state?.legProgress||{}).some(l=>l.referralRequired||l.voluntaryPause||l.needsCheck);}}
 const map=new Map(projection.rows),keys=[...map.keys()].filter(k=>k.startsWith("bfit-safety-v1:"));
 const ledger=globalThis.BFitSafetyLedger.createStore({length:keys.length,key:i=>keys[i]??null,getItem:k=>map.get(k)??null});
 const view=deriveTrainingView({status:observed.status,projection,native,routines,safety:id=>ledger.inspect(id)});
 return {view:attachHistory(view,projection,{today,decodePistol:(raw,date)=>date===today&&raw===pistol?.[1]?journal:null,conditioningSlots:a=>{const c=appCurrent(a);return slotStatus(c.calendar,a.history,c.replacements,Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000));}}),prefs};
}
export function homeTraining(data){return organizeTraining(data.view,data.prefs.value||emptyFocus());}
function renderItem(host,item,{metrics=false,range="all"}={}){
 const s=section(host,item.title,statusText(item.status));
 if(warning.has(item.status))s.classList.add("warning");
 if(metrics){const a=item.metrics.map(metricText).filter(Boolean);if(a.length){const ul=el("ul");for(const x of a)ul.append(el("li",x));s.append(ul);}else if(!warning.has(item.status))s.append(el("p",copy.noProgress));}
 const history=item.history?.ranges?.[range]||item.history;
 if(metrics&&history?.entries.length){const d=el("details");d.append(el("summary","Recent saved entries"));for(const h of history.entries){const p=el("p");p.append(el("strong",[h.date||h.visit,h.label].filter(Boolean).join(" · ")));if(h.detail)p.append(el("span"," · "+h.detail));d.append(p);}if(history.totalEntries>history.entries.length)d.append(el("p","Open your guide to review more entries."));s.append(d);}else if(metrics&&range!=="all"&&!warning.has(item.status))s.append(el("p","No saved entries in this date view. Undated entries are available separately."));
 link(s,"Open "+item.title,"../"+item.path);return s;
}
function alerts(host,organized){
 if(!organized.alerts.length)return;
 const s=section(host,"Check before training","Review these guides before continuing affected training. These reminders stay visible even if a guide is hidden from Today.");s.classList.add("warning");
 for(const item of organized.alerts){const p=el("p",item.title+": "+statusText(item.status));s.append(p);link(s,"Review "+item.title,"../"+item.path);}
}
function manage(host,data,{refresh,isCurrent,status}){
 const d=el("details");d.className="training-management";d.append(el("summary",copy.change),el("p",copy.selectionHelp),el("p",copy.hideHelp));host.append(d);
 if(!data.prefs.value){d.append(el("p",copy.unavailable));return;}
 const f=el("form"),lab=el("label","Training guide"),select=el("select");select.name="guide";select.id="training-guide-choice";lab.htmlFor=select.id;
 for(const x of registry){const o=el("option",x.title);o.value=x.id;select.append(o);}f.append(lab,select);
 const roleLabel=el("label","Show this guide as"),role=el("select");role.name="role";role.id="training-guide-role";roleLabel.htmlFor=role.id;
 for(const [value,label] of [["main",copy.main],["other",copy.other],["hidden",copy.hidden],["automatic","Show based on my saved training"]]){const o=el("option",label);o.value=value;role.append(o);}f.append(roleLabel,role);
 const readRole=()=>{const p=data.prefs.value,id=select.value;role.value=p.main===id?"main":p.other.includes(id)?"other":p.hidden.includes(id)?"hidden":"automatic";};
 select.value=data.prefs.value.main||homeTraining(data).main?.id||registry[0].id;select.onchange=readRole;readRole();
 const save=el("button","Save training choice");save.type="submit";save.className="action";f.append(save);d.append(f);
 f.onsubmit=async e=>{e.preventDefault();if(!isCurrent()||save.disabled)return;save.disabled=select.disabled=role.disabled=true;
 try{const next=changeFocus(data.prefs.value,select.value,role.value),result=await saveFocus(indexedDB,next,data.prefs.value.revision);if(!isCurrent())return;
  status.textContent=result.status==="saved"?copy.savedSelection:result.status==="conflict"?copy.conflict:copy.unavailable;await refresh();
 }catch{if(isCurrent())status.textContent=copy.unavailable;}finally{save.disabled=select.disabled=role.disabled=false;}};
}
export function renderDashboard(host,tab,data,controls){
 const {view,prefs}=data,p=prefs.value||emptyFocus(),o=organizeTraining(view,p);
 if(tab==="Today"||tab==="Progress")button(host,"Refresh saved training",()=>controls.refresh());
 if(tab==="Today"){
  alerts(host,o);
  if(o.main){const s=section(host,copy.main,o.main.title);if(warning.has(o.main.status))s.classList.add("warning");s.append(el("p",statusText(o.main.status)));if(o.main.history?.next&&!warning.has(o.main.status))s.append(el("p",o.main.history.next));link(s,"Open "+o.main.title,"../"+o.main.path);if(o.mainSource==="single-saved-program")s.append(el("p",copy.single));}
  else{const s=section(host,"Choose what to work on",o.chooseMain?copy.choose:"Explore a guide that fits your goal. You can read its instructions first.");button(s,"Explore training",()=>controls.navigate("Train"));}
  if(o.others.length){const s=section(host,copy.other,copy.otherHelp);for(const x of o.others){s.append(el("h3",x.title),el("p",statusText(x.status)));if(x.history?.next&&!warning.has(x.status))s.append(el("p",x.history.next));link(s,"Open "+x.title,"../"+x.path);}}
  if(o.hidden.length){const s=section(host,copy.hidden,"Your progress is still available in My progress.");s.append(el("p",o.hidden.map(x=>x.title).join(", ")));button(s,"View my progress",()=>controls.navigate("Progress"));}
  manage(host,data,controls);return;
 }
 if(tab==="Progress"){
  section(host,"Your saved training",copy.progressIntro);
  alerts(host,o);
  const field=el("label",copy.filter),select=el("select");select.id="progress-program-filter";
  for(const [id,title] of [["all",copy.all],...registry.map(x=>[x.id,x.title])]){const opt=el("option",title);opt.value=id;select.append(opt);}field.htmlFor=select.id;host.append(field,select);
  const rangeLabel=el("label","Show entries from"),range=el("select");range.id="progress-date-filter";rangeLabel.htmlFor=range.id;for(const [value,label] of [["all","Any time"],["week","Last 7 days"],["month","Last 30 days"],["undated","Entries without a date"]]){const option=el("option",label);option.value=value;range.append(option);}host.append(rangeLabel,range,el("p","Totals are for all saved training in each guide. The date choice changes the recent entries shown. Some guides save a week or visit instead of a date."));
  const count=el("p");count.className="training-filter-status";count.setAttribute("role","status");count.setAttribute("aria-live","polite");host.append(count);const result=el("div");result.className="training-progress-results";host.append(result);
  function draw(){result.replaceChildren();const filtered=organizeTraining(view,p,select.value);for(const x of filtered.progress)renderItem(result,x,{metrics:true,range:range.value});count.textContent=select.value==="all"?"Showing all training guides.":"Showing "+filtered.progress[0].title+".";}select.onchange=range.onchange=draw;draw();return;
 }
 if(tab==="Train"){manage(host,data,controls);}
}
