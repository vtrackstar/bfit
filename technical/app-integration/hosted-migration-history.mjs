// Exact migration history comparison. Does not connect to provider or grant deployment.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {inventoryProviderSandbox} from "./sandbox-migration-inventory.mjs";
const root=new URL("../provider-sandbox/supabase/migrations/",import.meta.url);
const expected=JSON.parse(readFileSync(new URL("../provider-sandbox/hosted-history.json",import.meta.url),"utf8"));
const fail=reason=>({status:"blocked",reason,deploy:false,remoteBytesVerified:false});
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export function reviewHostedHistory(rows){
 try{
  const inventory=inventoryProviderSandbox();
  if(!Array.isArray(rows)||rows.length!==expected.applied.length)return fail("Remote migration history count changed");
  if(inventory.migrations.length!==expected.applied.length)return fail("Candidate inventory mismatch");
  for(const [i,a] of expected.applied.entries()){
   const bytes=readFileSync(new URL(a.source,root));
   const blob=createHash("sha1").update(Buffer.from("blob "+bytes.length+"\0")).update(bytes).digest("hex");
   if(inventory.migrations[i].name!==a.source||blob!==a.gitBlob)return fail("Local applied source bytes changed");
   if(!exact(rows[i],["version","name"])||rows[i].version!==a.version||rows[i].name!==a.name)return fail("Remote migration order or identity changed");
  }
  return {status:"history-reconciled",count:rows.length,sourceCommit:expected.sourceCommit,deploy:false,remoteBytesVerified:false};
 }catch{return fail("Inventory unavailable");}
}
