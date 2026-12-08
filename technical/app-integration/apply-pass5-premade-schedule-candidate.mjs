// Isolated native source patch, not a second runtime adapter. Only the
// exact pinned checkout may be modified; never publish or edit private plans.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
export const PIN="d7a55643a0b75eaac5685b8ae6ece1a5fbcaed63";
export const ADAPTER="technical/scaling/tracker/private-plan-adapter.mjs";
export const BLOB="764f195c0a8cebe50ecd3b98777a40b5fc7cffbd";
export function transform(source){
 const replace=(a,b)=>{assert.equal(source.split(a).length,2,"Exact adapter anchor changed");source=source.replace(a,b);};
 replace('  const sessions=p.sessions.map(s=>{',`  const frequency=Number(planId.match(/^bfit-premade-(?:hypertrophy|body-recomposition)-([34])d$/)?.[1]);
  if(frequency!==p.days_per_week)throw Error("This schedule does not match your program. Ask Coach Bryan to review it before starting.");
  const sessions=p.sessions.map(s=>{`);
 replace('  for(let w=1;w<=12;w++)if(sessions.filter(s=>s.required&&s.planned_week===w).length!==p.days_per_week)throw Error("Weekly count mismatch.");',`  for(let w=1;w<=12;w++){
    const required=sessions.filter(s=>s.required&&s.planned_week===w);
    if(required.length!==frequency)throw Error("Weekly count mismatch.");
    if(new Set(required.map(s=>s.planned_day)).size!==frequency)throw Error("This schedule has repeated required training days. Ask Coach Bryan to review it before starting.");
  }`);
 return source;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const root=resolve(process.argv[2]||"native-source"),git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
 assert.equal(git("rev-parse","HEAD"),PIN);
 assert.equal(git("rev-parse","HEAD:"+ADAPTER),BLOB);
 assert.equal(git("hash-object",ADAPTER),BLOB);
 const file=resolve(root,ADAPTER);
 writeFileSync(file,transform(readFileSync(file,"utf8")));
 execFileSync(process.execPath,["--check",file],{stdio:"inherit"});
 console.log(JSON.stringify({source:PIN,originalBlob:BLOB,candidateBlob:git("hash-object",ADAPTER),releaseAdmission:false}));
}
