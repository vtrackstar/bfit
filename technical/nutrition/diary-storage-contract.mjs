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
 if(!validId(expectedOwner)||!raw||raw.schema!==1||raw.owner!==expectedOwner||!Array.isArray(raw.customFoods)||raw.customFoods.length>200||!Array.isArray(raw.recipes)||raw.recipes.length>100)fail("invalid-envelope");
 const diary=normalize(raw.diary),customFoods=raw.customFoods.map(canonicalFood);
 const recipes=raw.recipes.map(r=>{
  if(!r||!validId(r.id))fail("invalid-recipe-template");
  const item=recheck({kind:"recipe",name:r.name,ingredients:r.ingredients,yieldServings:r.yieldServings,servingsEaten:r.yieldServings});
  return {id:r.id,name:item.name,ingredients:item.ingredients,yieldServings:item.yieldServings};
 });
 for(const items of [customFoods,recipes])if(new Set(items.map(x=>x.id)).size!==items.length)fail("duplicate-id");
 return {schema:1,owner:expectedOwner,diary,customFoods,recipes};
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
