// Read-only candidate for the existing BFit backup lifecycle. No import, storage writes or sync.
import {encodeBundle,decodeBundle} from "./nutrition-local-adapter.mjs";
const MAX=2100000;
const fail=x=>{throw Error(x)};
const bytes=x=>new TextEncoder().encode(x);
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join("|")===keys.slice().sort().join("|");
async function digest(value){
 if(!globalThis.crypto?.subtle)fail("checksum-unavailable");
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes(value))),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function createBackup(bundle,owner){
 const payload={kind:"bfit-nutrition-backup-candidate",version:1,bundle:encodeBundle(bundle,owner)};
 const raw=JSON.stringify({payload,sha256:await digest(JSON.stringify(payload))});
 if(bytes(raw).length>MAX)fail("backup-size");
 return raw;
}
export async function inspectBackup(raw,owner,current=null){
 if(typeof raw!=="string"||raw.length>MAX||bytes(raw).length>MAX)fail("backup-size");
 let outer;try{outer=JSON.parse(raw);}catch{fail("backup-json");}
 if(!exact(outer,["payload","sha256"])||!exact(outer.payload,["kind","version","bundle"])||outer.payload.kind!=="bfit-nutrition-backup-candidate"||outer.payload.version!==1||typeof outer.sha256!=="string"||!/^[a-f0-9]{64}$/.test(outer.sha256)||typeof outer.payload.bundle!=="string")fail("backup-format");
 if(await digest(JSON.stringify(outer.payload))!==outer.sha256)fail("backup-checksum");
 const backup=decodeBundle(outer.payload.bundle,owner);
 // A valid checksum is not proof of origin or identity. Reject noncanonical derived fields.
 const canonical=encodeBundle(backup,owner);
 if(canonical!==outer.payload.bundle)fail("backup-noncanonical");
 let status="no-current-bundle";
 if(current!==null){
  const currentRaw=encodeBundle(current,owner);
  status=currentRaw===canonical?"identical":backup.revision<current.revision?"older-copy":backup.revision>current.revision?"newer-copy-review-required":"same-revision-conflict";
 }
 const n=backup.nutrition;
 return {status,revision:backup.revision,nutritionSchema:n.schema,foodEntries:n.diary.entries.length,savedMeals:n.diary.savedMeals.length,customFoods:n.customFoods.length,recipes:n.recipes.length,favorites:n.favorites?.length??0,habits:backup.habits.habits.length,habitCheckIns:backup.habits.records.length,checksum:outer.sha256,restoreAuthorized:false,identityVerified:false,completeHistoryProven:false};
}
