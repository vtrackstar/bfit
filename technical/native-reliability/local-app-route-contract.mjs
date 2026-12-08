// Build-time metadata adapters. No runtime entitlement, safety or storage authority.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readingEntries} from "./assembled-reading-builder.mjs";
export function milestoneRoutesFromShell(source){
 const matches=[...source.matchAll(/^const routes=(\[[\s\S]*?\n\]);$/gm)];
 assert.equal(matches.length,1,"Exactly one literal milestone route declaration");
 const rows=JSON.parse(matches[0][1]);assert(Array.isArray(rows)&&rows.length>0);
 const ids=new Set(),storage=new Set();
 for(const row of rows){
  assert(Array.isArray(row)&&row.length===4&&row.every(x=>typeof x==="string"));
  const [slug,title,key,fragment]=row;
  assert.match(slug,/^first-[a-z0-9-]+$/);assert(title.trim());assert.match(key,/^bfit-[a-z0-9-]+$/);assert.match(fragment,/^[a-z0-9-]*$/);
  assert(!ids.has(slug)&&!storage.has(key),"Duplicate milestone identity");
  ids.add(slug);storage.add(key);
 }
 return rows.map(([slug,title])=>[slug,title]);
}
export function educationalSafetyRoutes(rows){
 assert(Array.isArray(rows));const seen=new Set(),out=[];
 for(const row of rows){
  assert(Array.isArray(row)&&row.length===4&&row.every(x=>typeof x==="string"));
  const [title,path,blob,kind]=row;assert(title.trim());assert.match(path,/^(?:guides|exercise-library)\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\.html$/);
  assert.match(blob,/^[a-f0-9]{40}$/);
  assert(!seen.has(path),"Duplicate reading path");seen.add(path);
  assert(["reference-only","education-safety"].includes(kind),"Explicit route classification required");
  if(kind==="education-safety"){assert(path.startsWith("guides/"),"Only explicitly classified guide routes");out.push(path);}
 }
 return out.sort();
}
export const milestoneRoutes=()=>milestoneRoutesFromShell(readFileSync(new URL("./assembled-app-shell.mjs",import.meta.url),"utf8"));
export const educationRoutes=()=>educationalSafetyRoutes(readingEntries);
export function legacyAliases(path){
 assert.match(path,/^(?:guides|milestones)\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\.html$/);
 return ["/bfit/"+path,...(path.endsWith("/index.html")?["/bfit/"+path.slice(0,-"index.html".length)]:[])];
}
