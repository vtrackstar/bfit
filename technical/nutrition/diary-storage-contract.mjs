// Synthetic serialization boundary. No browser storage, network, or account writes.
import {normalize} from './diary-core.mjs';
import {recheck,scaleFood,scaleServing} from './nutrition-core.mjs';
const fail=code=>{throw Error(code)};
const validId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,96}$/.test(x);
const cap=2000000; // provisional serialized character bound; measure bytes and device capacity before adoption
const canonicalFood=f=>{
 if(!f||f.source?.kind!=="user-estimate")fail("not-private-custom-food");
 return (f.basis?scaleServing(f,f.basis.amount,f.basis.unit):scaleFood(f,f.basisGrams,"g")).food;
};
export function validateEnvelope(raw,expectedOwner){
 if(!validId(expectedOwner)||!raw||![1,2].includes(raw.schema)||raw.owner!==expectedOwner||!Array.isArray(raw.customFoods)||raw.customFoods.length>200||!Array.isArray(raw.recipes)||raw.recipes.length>100)fail("invalid-envelope");
 const diary=normalize(raw.diary),customFoods=raw.customFoods.map(canonicalFood);
 const recipes=raw.recipes.map(r=>{
  if(!r||!validId(r.id))fail("invalid-recipe-template");
  const item=recheck({kind:"recipe",name:r.name,ingredients:r.ingredients,yieldServings:r.yieldServings,servingsEaten:r.yieldServings});
  return {id:r.id,name:item.name,ingredients:item.ingredients,yieldServings:item.yieldServings};
 });
 for(const items of [customFoods,recipes])if(new Set(items.map(x=>x.id)).size!==items.length)fail("duplicate-id");
 const base={schema:raw.schema,owner:expectedOwner,diary,customFoods,recipes};
 // Version 2 is explicit: a version-1-only reader must refuse, not silently discard preferences.
 if(raw.schema===1){if(Object.hasOwn(raw,"favorites"))fail("unexpected-favorites");return base;}
 if(!Array.isArray(raw.favorites)||raw.favorites.length>200)fail("invalid-favorites");
 const favorites=raw.favorites.map(f=>{
  if(!f||Object.keys(f).length!==2||!validId(f.id)||typeof f.version!=="string"||!f.version||f.version.length>100||!Object.hasOwn(f,"version"))fail("invalid-favorite");
  return {id:f.id,version:f.version};
 });
 if(new Set(favorites.map(f=>JSON.stringify([f.id,f.version]))).size!==favorites.length)fail("duplicate-favorite");
 return {...base,favorites};
}
export function encodeEnvelope(raw,expectedOwner){
 const value=JSON.stringify(validateEnvelope(raw,expectedOwner));
 if(value.length>cap)fail("capacity");
 return value;
}
export function decodeEnvelope(value,expectedOwner){
 if(typeof value!=="string"||value.length>cap)fail("invalid-payload");
 let raw;try{raw=JSON.parse(value)}catch{fail("invalid-json")}
 return validateEnvelope(raw,expectedOwner);
}
