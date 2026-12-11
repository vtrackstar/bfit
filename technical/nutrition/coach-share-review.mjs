// Synthetic selected-field projection. Never sends, grants access, or stores consent.
import {normalizeBundle} from "./nutrition-local-adapter.mjs";
import {review} from "./habit-core.mjs";
import {history} from "./diary-history.mjs";
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const fields=["food-log-days","habit-done","habit-skipped","habit-not-recorded"];
const fail=x=>{throw Error(x)};
const date=x=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||x<"1900-01-01"||x>"9999-12-31")fail("date");const d=new Date(x+"T00:00:00Z");if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==x)fail("date");return +d;};
function preview(raw,request,context){
 if(!exact(request,["owner","tenant","recipient","start","end","selection"])||![request.owner,request.tenant,request.recipient].every(id)||!context||context.verified!==true||context.fresh!==true||context.actor!==request.owner||context.role!=="client"||context.tenant!==request.tenant||context.assignedCoach!==request.recipient||context.coachingActive!==true||context.sharingAvailable!==true||context.deletionPending!==false||context.accountFenced!==false||![context.consentGeneration,context.sessionEpoch,context.accessGeneration,context.assignmentRevision].every(v=>Number.isSafeInteger(v)&&v>=0))fail("access");
 if(!Array.isArray(request.selection)||!request.selection.length||new Set(request.selection).size!==request.selection.length||request.selection.some(k=>!fields.includes(k)))fail("selection");
 const n=(date(request.end)-date(request.start))/86400000+1;
 if(n<1||n>31||date(request.end)>date(context.today))fail("range");
 const bundle=normalizeBundle(raw,request.owner);
 const h=history(bundle.nutrition.diary,request.end,context.today,n),r=review(bundle.habits,request.start,request.end,context.today);
 const metrics={"food-log-days":h.daysWithEntries,"habit-done":r.done,"habit-skipped":r.skip,"habit-not-recorded":r["not-recorded"]};
 return {owner:request.owner,tenant:request.tenant,recipient:request.recipient,start:request.start,end:request.end,revision:bundle.revision,consentGeneration:context.consentGeneration,sessionEpoch:context.sessionEpoch,accessGeneration:context.accessGeneration,assignmentRevision:context.assignmentRevision,fields:Object.fromEntries(fields.filter(k=>request.selection.includes(k)).map(k=>[k,metrics[k]]))};
}
export function reviewShare(raw,request,context){
 try{return {status:"preview",preview:preview(raw,request,context),sent:false,releaseAdmission:false};}
 catch{return {status:"unavailable",sent:false,releaseAdmission:false};}
}
export function confirmShare(raw,request,context,confirmation){
 try{
  const expected=preview(raw,request,context);
  if(!exact(confirmation,["consent","preview"])||confirmation.consent!==true||!exact(confirmation.preview,Object.keys(expected)))fail("consent");
  const candidate=confirmation.preview;
  for(const k of Object.keys(expected).filter(k=>k!=="fields"))if(candidate[k]!==expected[k])fail("stale");
  if(!exact(candidate.fields,Object.keys(expected.fields))||Object.keys(expected.fields).some(k=>candidate.fields[k]!==expected.fields[k]))fail("fields");
  return {status:"synthetic-projection",payload:expected,sent:false,releaseAdmission:false};
 }catch{return {status:"review-required",sent:false,releaseAdmission:false};}
}
