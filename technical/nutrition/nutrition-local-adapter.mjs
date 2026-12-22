// Candidate adapter for the existing common transactional writer. No DB, network, SDK or live data.
import {empty as emptyDiary,apply as applyDiary} from "./diary-core.mjs";
import {empty as emptyHabit,apply as applyHabit,normalize as normalizeHabit} from "./habit-core.mjs";
import {validateEnvelope} from "./diary-storage-contract.mjs";
const fail=code=>{throw Error(code)};
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const limit=2000000; // provisional UTF-8 bytes; benchmark against real shared authority cap
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join("|")===keys.slice().sort().join("|");
const keyFor=owner=>{if(!id(owner))fail("owner");return "bfit-nutrition-v1:"+owner;};
export function emptyBundle(owner){
 keyFor(owner);return {schema:1,owner,revision:0,nutrition:{schema:1,owner,diary:emptyDiary(),customFoods:[],recipes:[]},habits:emptyHabit()};
}
export function normalizeBundle(raw,owner){
 keyFor(owner);
 if(!exact(raw,["schema","owner","revision","nutrition","habits"])||raw.schema!==1||raw.owner!==owner||!Number.isSafeInteger(raw.revision)||raw.revision<0)fail("bundle");
 const habits=normalizeHabit(raw.habits);
 if(habits.habits.some(h=>h.template.reminderCategory!=="nutrition"||h.changes.some(c=>c.schedule.remind)))fail("habit-not-enabled");
 return {schema:1,owner,revision:raw.revision,nutrition:validateEnvelope(raw.nutrition,owner),habits};
}
export function encodeBundle(raw,owner){
 const value=JSON.stringify(normalizeBundle(raw,owner));if(new TextEncoder().encode(value).length>limit)fail("capacity");return value;
}
// Advisory only: a valid bundle can still hit other shared-authority or device limits.
export function nutritionCapacity(raw,owner){
 const bytes=new TextEncoder().encode(encodeBundle(raw,owner)).length,entries=raw.nutrition.diary.entries.length;
 const ratio=Math.max(bytes/limit,entries/5000);
 return {bytes,byteLimit:limit,entries,entryLimit:5000,level:ratio>=0.9?"near-limit":ratio>=0.75?"approaching":"normal"};
}
export function decodeBundle(value,owner){
 if(typeof value!=="string"||value.length>limit||new TextEncoder().encode(value).length>limit)fail("payload");
 let raw;try{raw=JSON.parse(value);}catch{fail("json");}
 return normalizeBundle(raw,owner);
}
// Trusted adapter-level command only. Caller supplies current local date and reviewed catalog.
// No coach assignment, sync, entitlement, or reminder sending is granted by this adapter.
export function transition(raw,owner,expectedBundleRevision,command,{today,catalog=[],foodRefs=[]}={}){
 const s=normalizeBundle(raw,owner);
 const pruneLibrary=(previous,next)=>{
  for(const old of previous.customFoods){
   const current=next.customFoods.find(f=>f.id===old.id&&f.version===old.version);
   if(current&&JSON.stringify(current)!==JSON.stringify(old))fail("custom-food-version-conflict");
  }
  if(next.schema!==2)return next;
  const removed=previous.customFoods.filter(f=>!next.customFoods.some(g=>g.id===f.id&&g.version===f.version));
  return {...next,favorites:next.favorites.filter(f=>!removed.some(g=>g.id===f.id&&g.version===f.version))};
 };
 if(s.revision!==expectedBundleRevision||s.revision>=Number.MAX_SAFE_INTEGER)fail("stale");
 if(!command||typeof command!=="object")fail("command");
 if(command.type==="diary"||command.type==="diary-with-library"){
  const diary=applyDiary(s.nutrition.diary,s.nutrition.diary.revision,command.action,{today});
  if(command.type==="diary-with-library"){
   if(!Array.isArray(command.customFoods)||!Array.isArray(command.recipes))fail("library");
   s.nutrition=pruneLibrary(s.nutrition,validateEnvelope({...s.nutrition,diary,customFoods:command.customFoods,recipes:command.recipes},owner));
  }else s.nutrition.diary=diary;
 }
 else if(command.type==="habit"){
  // Practice-only candidate: refuse reminder scheduling until separate immediate suppression authority exists.
  if(command.action?.schedule?.remind!==undefined&&command.action.schedule.remind!==false)fail("reminders-disabled");
  s.habits=applyHabit(s.habits,s.habits.revision,command.action,today,catalog);
 }else if(command.type==="save-library"){
  // Library changes must be deliberate and version-checked; diary/history is not replaced.
  if(!Array.isArray(command.customFoods)||!Array.isArray(command.recipes))fail("library");
  s.nutrition=pruneLibrary(s.nutrition,validateEnvelope({...s.nutrition,customFoods:command.customFoods,recipes:command.recipes},owner));
 }else if(command.type==="favorite"){
  const {id:foodId,version,value}=command;
  if(typeof value!=="boolean"||typeof foodId!=="string"||typeof version!=="string"||!Array.isArray(foodRefs)||foodRefs.length>10000)fail("favorite");
  const matches=f=>f.id===foodId&&f.version===version;
  const favorites=s.nutrition.favorites??[];
  // Only an existing private custom food or trusted admitted reference may be added.
  // Removal is allowed even if the reference was retired.
  if(value&&!s.nutrition.customFoods.some(matches)&&!foodRefs.some(matches))fail("favorite-unavailable");
  const next=favorites.filter(f=>!matches(f));
  if(value)next.push({id:foodId,version});
  s.nutrition=validateEnvelope({...s.nutrition,schema:2,favorites:next},owner);
 }else fail("unsupported-command");
 s.revision++;return normalizeBundle(s,owner);
}
// Compatible with synchronous decide(storage) interface of common-transaction.fixture.mjs.
// Shared authority must explicitly approve this NEW namespace, and enforce its own revision,
// receipts, ownership, quarantine and durable transaction. This file never opens a database.
export function decision({owner,expectedBundleRevision,command,today,catalog=[],foodRefs=[],initialize=false}){
 const key=keyFor(owner);
 return storage=>{
  const raw=storage.getItem(key);
  try{
   if(initialize===true){
    if(raw!==null||expectedBundleRevision!==0||command!==undefined)fail("initialization");
    storage.setItem(key,encodeBundle(emptyBundle(owner),owner));return {ok:true,bundleRevision:0};
   }
   if(raw===null)fail("missing");
   const current=decodeBundle(raw,owner),next=transition(current,owner,expectedBundleRevision,command,{today,catalog,foodRefs});
   const encoded=encodeBundle(next,owner);storage.setItem(key,encoded);return {ok:true,bundleRevision:next.revision};
  }catch(e){return {ok:false,error:String(e.message),quarantine:false};}
 };
}
export function readBundle(storage,owner){
 const raw=storage.getItem(keyFor(owner));return raw===null?null:decodeBundle(raw,owner);
}
