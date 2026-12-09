// Presentation-only preference; never a native program lifecycle or exercise decision.
import {registry} from "./training-read-model.mjs";
const ids=new Set(registry.map(x=>x.id));
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===[...k].sort().join(",");
export const emptyFocus=()=>({version:1,revision:0,main:null,other:[],hidden:[]});
export function validFocus(v){
 if(!exact(v,["version","revision","main","other","hidden"])||v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<0||v.main!==null&&!ids.has(v.main))return false;
 if(![v.other,v.hidden].every(a=>Array.isArray(a)&&a.length<=ids.size&&a.every(x=>ids.has(x))&&new Set(a).size===a.length))return false;
 const all=[...(v.main?[v.main]:[]),...v.other,...v.hidden];return new Set(all).size===all.length;
}
export function changeFocus(current,id,role){
 if(!validFocus(current)||!ids.has(id)||!["main","other","hidden","automatic"].includes(role)||current.revision===Number.MAX_SAFE_INTEGER)throw Error("Training selection unavailable");
 const next={...current,other:current.other.filter(x=>x!==id),hidden:current.hidden.filter(x=>x!==id)};
 if(next.main===id)next.main=null;
 if(role==="main"){if(next.main!==null)next.other.push(next.main);next.main=id;}
 else if(role==="other")next.other.push(id);
 else if(role==="hidden")next.hidden.push(id);
 next.other.sort();next.hidden.sort();next.revision++;
 if(!validFocus(next))throw Error("Invalid training selection");return next;
}
const alertStatuses=new Set(["review-safety","safety-paused","review-records","review-next-step"]);
const actual=x=>x.started===true||x.status==="review-next-step";
const byId=(a,id)=>a.find(x=>x.id===id)||null;
export function organizeTraining(view,prefs,filter="all"){
 if(!view||!Array.isArray(view.items)||view.items.length!==registry.length||new Set(view.items.map(x=>x.id)).size!==registry.length||!view.items.every(x=>ids.has(x.id)))throw Error("Training view unavailable");
 const valid=validFocus(prefs),p=valid?prefs:emptyFocus(),all=view.items;
 const alerts=all.filter(x=>alertStatuses.has(x.status));
 const selected=byId(all,p.main),available=all.filter(x=>!p.hidden.includes(x.id)&&actual(x));
 const explicitOther=all.filter(x=>p.other.includes(x.id));
 const automatic=selected===null&&available.length===1&&explicitOther.length===0?available[0]:null;
 const main=selected||automatic;
 const others=all.filter(x=>x.id!==main?.id&&!p.hidden.includes(x.id)&&(p.other.includes(x.id)||actual(x)));
 const hidden=all.filter(x=>p.hidden.includes(x.id));
 const progress=filter==="all"||!ids.has(filter)?all:all.filter(x=>x.id===filter);
 return {preferencesStatus:valid?"ready":"review",main,mainSource:selected?"chosen":automatic?"single-saved-program":"none",others,hidden,alerts,progress,chooseMain:main===null&&available.length>1,trainingAuthorized:false,
 // Missing or unsafe native records cannot be turned into a workout prompt by a preference.
 primaryAction:view.status!=="ready"||alerts.some(x=>["review-safety","safety-paused","review-records"].includes(x.status))?"review-first":main?.status==="review-next-step"?"review-guide":main?"open-guide":"choose-guide"};
}
