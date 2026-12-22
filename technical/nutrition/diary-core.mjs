import {recheck,summarize} from './nutrition-core.mjs';
// Pure state transitions only; no storage, networking or authentication.
function diaryEngine(recheck,summarize){
 const meals=["Breakfast","Snack","Lunch","Pre-workout","Post-workout","Dinner","Unassigned"];
 const fail=x=>{throw Error(x)};
 const validId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,96}$/.test(x);
 const validDate=x=>{
  if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
  const [y,m,d]=x.split("-").map(Number);
  if(y<1900||y>9999||m<1||m>12||d<1)return false;
  const days=[31,(y%4===0&&(y%100!==0||y%400===0))?29:28,31,30,31,30,31,31,30,31,30,31];
  return d<=days[m-1];
 };
 const cleanEntry=e=>{
  if(!e||!validId(e.id)||!validDate(e.date)||!meals.includes(e.meal))fail("invalid-diary-entry");
  return {id:e.id,date:e.date,meal:e.meal,item:recheck(e.item)};
 };
 const cleanMeal=m=>{
  if(!m||!validId(m.id)||typeof m.name!=="string"||!m.name.trim()||m.name.length>100||!Array.isArray(m.items)||!m.items.length||m.items.length>100)fail("invalid-saved-meal");
  return {id:m.id,name:m.name.trim(),items:m.items.map(recheck)};
 };
 function normalize(s){
  if(!s||![1,2].includes(s.schema)||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.entries)||s.entries.length>5000||!Array.isArray(s.savedMeals)||s.savedMeals.length>200||typeof s.showNumbers!=="boolean")fail("invalid-diary");
  const entries=s.entries.map(cleanEntry),savedMeals=s.savedMeals.map(cleanMeal);
  if(new Set(entries.map(x=>x.id)).size!==entries.length||new Set(savedMeals.map(x=>x.id)).size!==savedMeals.length)fail("duplicate-id");
  const counts=new Map(); for(const e of entries){const count=(counts.get(e.date)??0)+1;if(count>500)fail("day-capacity");counts.set(e.date,count);}
  const base={schema:s.schema,revision:s.revision,showNumbers:s.showNumbers,entries,savedMeals};
  // An old schema-1 reader must refuse this record rather than silently erase confirmation.
  if(s.schema===1){if(Object.hasOwn(s,"confirmedDays"))fail("unexpected-confirmations");return base;}
  if(!Array.isArray(s.confirmedDays)||s.confirmedDays.length>5000||new Set(s.confirmedDays).size!==s.confirmedDays.length||s.confirmedDays.some(d=>!validDate(d)||!counts.has(d)))fail("invalid-confirmations");
  return {...base,confirmedDays:[...s.confirmedDays].sort()};
 }
 const empty=()=>({schema:1,revision:0,showNumbers:false,entries:[],savedMeals:[]});
 function apply(state,expectedRevision,action,{today}={}){
  const s=normalize(state);
  if(expectedRevision!==s.revision||s.revision>=Number.MAX_SAFE_INTEGER)fail("stale-diary");
  if(!action||typeof action!=="object")fail("invalid-action");
  const find=(arr,id)=>{const i=arr.findIndex(x=>x.id===id);if(i<0)fail("not-found");return i;};
  const reopen=date=>{if(s.schema===2)s.confirmedDays=s.confirmedDays.filter(d=>d!==date);};
  switch(action.type){
   case "confirm-day":{
    if(!validDate(today)||!validDate(action.date)||action.date>today||typeof action.value!=="boolean")fail("invalid-confirmation");
    if(action.value){
     if(!s.entries.some(e=>e.date===action.date))fail("no-food-entries");
     if(s.schema===1){s.schema=2;s.confirmedDays=[];}
     if(!s.confirmedDays.includes(action.date))s.confirmedDays.push(action.date);
    }else reopen(action.date);
    break;
   }
   case "add":{const e=cleanEntry(action.entry);if(s.entries.some(x=>x.id===e.id))fail("duplicate-id");s.entries.push(e);reopen(e.date);break;}
   case "edit":{const e=cleanEntry(action.entry);const i=find(s.entries,e.id);reopen(s.entries[i].date);reopen(e.date);s.entries[i]=e;break;}
   case "delete":{const i=find(s.entries,action.id);reopen(s.entries[i].date);s.entries.splice(i,1);break;}
   case "show-numbers":if(typeof action.value!=="boolean")fail("invalid-preference");s.showNumbers=action.value;break;
   case "save-meal":{
    if(!Array.isArray(action.entryIds)||!action.entryIds.length||action.entryIds.length>100||new Set(action.entryIds).size!==action.entryIds.length)fail("invalid-selection");
    const m=cleanMeal({id:action.id,name:action.name,items:action.entryIds.map(id=>s.entries[find(s.entries,id)].item)});
    if(s.savedMeals.some(x=>x.id===m.id))fail("duplicate-id");s.savedMeals.push(m);break;
   }
   case "delete-meal":s.savedMeals.splice(find(s.savedMeals,action.id),1);break;
   case "copy-meal":{
    const m=s.savedMeals[find(s.savedMeals,action.id)];
    if(!Array.isArray(action.newIds)||action.newIds.length!==m.items.length)fail("invalid-copy");
    const rows=m.items.map((item,i)=>cleanEntry({id:action.newIds[i],date:action.date,meal:action.meal,item}));
    if(new Set(rows.map(x=>x.id)).size!==rows.length||rows.some(x=>s.entries.some(y=>y.id===x.id)))fail("duplicate-id");
    s.entries.push(...rows);reopen(action.date);break;
   }
   default:fail("unsupported-action");
  }
  s.revision++;
  return normalize(s);
 }
 function day(state,date){
  if(!validDate(date))fail("invalid-date");
  const s=normalize(state),entries=s.entries.filter(x=>x.date===date);
  const groups=meals.map(meal=>{const rows=entries.filter(x=>x.meal===meal);return {meal,entries:rows,summary:s.showNumbers?summarize(rows.map(x=>x.item)):null}});
  return {date,confirmed:s.confirmedDays?.includes(date)??false,groups,summary:s.showNumbers?summarize(entries.map(x=>x.item)):null};
 }
 return {empty,normalize,apply,day};
}
export const {empty,normalize,apply,day}=diaryEngine(recheck,summarize);
