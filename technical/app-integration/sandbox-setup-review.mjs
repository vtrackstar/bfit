// Non-secret sandbox configuration review; offline only. Never creates accounts or deploys.
import {createHash} from "node:crypto";
const fields=["provider","environment","projectRef","origin","callback","plan","syntheticOnly"];
const deny=reason=>({status:"blocked",reason,network:false,deploy:false,productionEnabled:false});
export function reviewSandboxSetup(v){
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==fields.length||!fields.every(k=>Object.hasOwn(v,k)))return deny("Exact public configuration required; never include secrets");
 if(v.provider!=="supabase"||v.environment!=="sandbox"||v.plan!=="free"||v.syntheticOnly!==true||typeof v.projectRef!=="string"||!/^[a-z]{20}$/.test(v.projectRef))return deny("Separate free synthetic Supabase project required");
 try{
  const u=new URL(v.origin);
  // Only the local preview is admitted by this preparatory contract. Hosted
  // sandbox origins require a separate exact-host decision, never wildcard.
  if(u.origin!=="http://127.0.0.1:8765"||v.origin!==u.origin||v.callback!==u.origin+"/account/callback")return deny("Unreviewed callback or origin");
  const publicConfig=Object.fromEntries(fields.map(k=>[k,v[k]]));
  return {status:"configuration-review-ready",fingerprint:createHash("sha256").update(JSON.stringify(publicConfig)).digest("hex"),network:false,deploy:false,productionEnabled:false,providerOwnershipVerified:false};
 }catch{return deny("Invalid public configuration");}
}
