// Review-only history check: never connect to provider or execute a migration.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {inventoryProviderSandbox} from "./sandbox-migration-inventory.mjs";
const root=new URL("../provider-sandbox/",import.meta.url);
const expected=JSON.parse(readFileSync(new URL("hosted-history.json",root),"utf8"));
const fail=reason=>({status:"blocked",reason,deploy:false,remoteBytesVerified:false});
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const additional=new Set(["candidates/enrollment_policy_initplan.sql"]);
export function reviewHostedHistory(rows){
 try{
  const inventory=inventoryProviderSandbox();
  if(expected.schemaVersion!==2||!Array.isArray(rows)||rows.length!==expected.applied.length)return fail("Remote migration history count changed");
  const initial=inventory.migrations.map(x=>"supabase/migrations/"+x.name);
  const appliedInitial=expected.applied.filter(a=>a.source.startsWith("supabase/migrations/")).map(a=>a.source);
  if(JSON.stringify(initial)!==JSON.stringify(appliedInitial))return fail("Candidate inventory mismatch");
  const seen=new Set();
  for(const [i,a] of expected.applied.entries()){
   if(!initial.includes(a.source)&&!additional.has(a.source)||seen.has(a.source)||! /^[a-f0-9]{40}$/.test(a.sourceCommit))return fail("Unknown or repeated source");
   seen.add(a.source);
   const bytes=readFileSync(new URL(a.source,root));
   const blob=createHash("sha1").update(Buffer.from("blob "+bytes.length+"\0")).update(bytes).digest("hex");
   if(blob!==a.gitBlob)return fail("Local applied source bytes changed");
   if(!exact(rows[i],["version","name"])||rows[i].version!==a.version||rows[i].name!==a.name)return fail("Remote migration order or identity changed");
  }
  return {status:"history-reconciled",count:rows.length,deploy:false,remoteBytesVerified:false};
 }catch{return fail("Inventory unavailable");}
}
