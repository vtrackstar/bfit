// Lossless compact history candidate; no migration, database writes or release admission.
import {normalizeBundle,encodeBundle} from "./nutrition-local-adapter.mjs";
const fail=()=>{throw Error("invalid-compact-nutrition");};
export function compactHistory(raw,owner){
 const bundle=normalizeBundle(raw,owner),dictionary=[],index=new Map();
 const entries=bundle.nutrition.diary.entries.map(({item,...entry})=>{
  const key=JSON.stringify(item);let ref=index.get(key);
  if(ref===undefined){ref=dictionary.length;index.set(key,ref);dictionary.push(item);}
  return {...entry,ref};
 });
 return {schema:"nutrition-history-candidate-1",bundle:{...bundle,nutrition:{...bundle.nutrition,diary:{...bundle.nutrition.diary,entries}}},dictionary};
}
export function expandHistory(raw,owner){
 if(!raw||raw.schema!=="nutrition-history-candidate-1"||!Array.isArray(raw.dictionary)||raw.dictionary.length>5000||!Array.isArray(raw.bundle?.nutrition?.diary?.entries)||raw.bundle.nutrition.diary.entries.length>5000)fail();
 const seen=new Set();
 const entries=raw.bundle.nutrition.diary.entries.map(e=>{
  if(!e||Object.keys(e).sort().join(",")!=="date,id,meal,ref"||!Number.isSafeInteger(e.ref)||e.ref<0||e.ref>=raw.dictionary.length)fail();
  seen.add(e.ref);return {id:e.id,date:e.date,meal:e.meal,item:raw.dictionary[e.ref]};
 });
 if(seen.size!==raw.dictionary.length)fail();
 const bundle=normalizeBundle({...raw.bundle,nutrition:{...raw.bundle.nutrition,diary:{...raw.bundle.nutrition.diary,entries}}},owner);
 // Re-encoding must preserve the exact canonical candidate; reject tampering,
 // unused items, duplicate dictionary entries and noncanonical representations.
 if(JSON.stringify(compactHistory(bundle,owner))!==JSON.stringify(raw))fail();
 return bundle;
}
export function compareHistory(raw,owner){
 const original=encodeBundle(raw,owner),compact=compactHistory(raw,owner);
 if(encodeBundle(expandHistory(compact,owner),owner)!==original)fail();
 const bytes=s=>new TextEncoder().encode(s).length;
 return {originalBytes:bytes(original),compactBytes:bytes(JSON.stringify(compact)),entries:raw.nutrition.diary.entries.length};
}

// Archive encoding candidate: prefer legacy bytes unless compression saves space.
// The legacy capacity and entry bounds remain in force; no active schema switch.
export function encodeAdaptiveHistory(raw,owner){
 const legacy=encodeBundle(raw,owner),compact=JSON.stringify(compactHistory(raw,owner));
 return new TextEncoder().encode(compact).length<new TextEncoder().encode(legacy).length?compact:legacy;
}
export function decodeAdaptiveHistory(value,owner){
 if(typeof value!=="string"||new TextEncoder().encode(value).length>2000000)fail();
 const parsed=JSON.parse(value);
 const bundle=parsed.schema==="nutrition-history-candidate-1"?expandHistory(parsed,owner):normalizeBundle(parsed,owner);
 encodeBundle(bundle,owner);
 if(parsed.schema!=="nutrition-history-candidate-1"&&JSON.stringify(bundle)!==value)fail();
 return bundle;
}
