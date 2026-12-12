// Read-only combined local archive. No storage mutation, restore, sync or identity claims.
const hex=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,"0")).join("");
const limit=16*1024*1024;
function snapshot(observed){
 if(observed?.status!=="ready"||observed.snapshot?.schema!==1||observed.snapshot.quarantined!==false||!Number.isSafeInteger(observed.snapshot.revision)||observed.snapshot.revision<0||!Array.isArray(observed.snapshot.rows)||observed.snapshot.rows.length>10000)throw Error("Records need review");
 return structuredClone(observed.snapshot);
}
export function createCombinedLocalArchive({inspect,validate}={}){
 if(typeof inspect!=="function"||typeof validate!=="function")throw Error("Local authority required");
 let preview=null,epoch=0;
 async function observe(){
  const s=snapshot(await inspect());validate(s);
  const raw=JSON.stringify({kind:"bfit-combined-local-archive",version:1,restoreAuthorized:false,accountExport:false,snapshot:s});
  if(new TextEncoder().encode(raw).length>limit)throw Error("Archive too large");
  return {raw,revision:s.revision,checksum:await hex(raw),nutritionRows:s.rows.filter(([k])=>k.startsWith("bfit-nutrition-v1:")).length};
 }
 return Object.freeze({
  async review(){
   const token=++epoch;preview=null;
   try{const v=await observe();if(token!==epoch)return null;
    preview={revision:v.revision,checksum:v.checksum,nutritionRows:v.nutritionRows};
    return structuredClone(preview);
   }catch{return null;}
  },
  async confirm(consent){
   const token=++epoch,prior=preview;preview=null;
   if(!prior||consent?.explicit!==true||consent.revision!==prior.revision||consent.checksum!==prior.checksum)return null;
   try{const v=await observe();if(token!==epoch||v.revision!==prior.revision||v.checksum!==prior.checksum)return null;
    return JSON.stringify({payload:JSON.parse(v.raw),sha256:v.checksum});
   }catch{return null;}
  },
  reset(){epoch++;preview=null;}
 });
}
