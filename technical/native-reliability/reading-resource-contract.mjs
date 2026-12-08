// Build-time registry validation. Stable offline pack IDs are explicit, never positional.
import assert from "node:assert/strict";
export function validateReadingEntries(rows){
 assert(Array.isArray(rows)&&rows.length>0);
 const paths=new Set(),ids=new Set();
 for(const row of rows){
  assert(Array.isArray(row)&&row.length===6&&row.every(x=>typeof x==="string"),"Explicit six-field reading metadata required");
  const [title,path,blob,kind,id,profile]=row;
  assert(title.trim());assert.match(path,/^(?:guides|exercise-library)\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\.html$/);
  assert.match(blob,/^[a-f0-9]{40}$/);
  assert(["reference-only","education-safety"].includes(kind),"Explicit route classification required");
  assert.match(id,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert(["book","library","macros"].includes(profile),"Explicit offline dependency profile required");
  assert(!paths.has(path)&&!ids.has(id),"Duplicate reading path or offline ID");paths.add(path);ids.add(id);
  if(kind==="education-safety")assert(path.startsWith("guides/"),"Only explicitly classified guide routes");
  if(profile==="library"||id==="library")assert(profile==="library"&&id==="library"&&path==="exercise-library/index.html"&&kind==="reference-only","Library identity mismatch");
  if(profile==="macros"||id==="macros")assert(profile==="macros"&&id==="macros"&&path==="guides/understanding-macros/index.html"&&kind==="reference-only","Macros identity mismatch");
 }
 return rows;
}
