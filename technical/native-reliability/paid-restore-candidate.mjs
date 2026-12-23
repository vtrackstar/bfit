// Test-only source transform. The pinned source remains unchanged on disk.
import assert from "node:assert/strict";
export const PIN="13ee86288e9be7254a11c2cf7f6a439324d97516";
export const BLOB="3c171e8ecae49fc83fe1b17efddb9a4013424c02";
export function transformPaidGuard(source){
 const anchor='    const next=preserveInterruptions(plan,getLog(),restoreJSON(plan,raw,clock()));\n    if(next.entries.some(e=>complete(e)&&interrupted(e.session_id)))throw Error("Backup includes an interrupted workout. Keep the current log for review.");\n    assertUsable();if(active())throw Error("Workout started before restore.");ensureCurrent(previous);\n    try{writeLog(next);}catch(e){failed=true;throw e;}';
 const replacement='    const current=getLog();\n    const next=preserveInterruptions(plan,current,restoreJSON(plan,raw,clock()));\n    if(next.entries.some(e=>complete(e)&&interrupted(e.session_id)))throw Error("Backup includes an interrupted workout. Keep the current log for review.");\n    assertUsable();if(active())throw Error("Workout started before restore.");ensureCurrent(previous);\n    // Candidate: no replacement of an existing record. Identical validated backup is a no-op.\n    if(previous!==null){\n      if(JSON.stringify(current)!==JSON.stringify(next))throw Error("Your current workout record has not been replaced. Keep both backups for review.");\n      return inspect();\n    }\n    try{writeLog(next);}catch(e){failed=true;throw e;}';
 assert.equal(source.split(anchor).length,2,"Pinned guard restore anchor changed; reconcile, do not patch");
 return source.replace(anchor,replacement);
}
