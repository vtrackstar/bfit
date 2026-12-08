// Execute actual reading/offline builders on disposable synthetic changes; no deployed or user data.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,mkdirSync,mkdtempSync,rmSync,existsSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readingEntries} from "./assembled-reading-builder.mjs";
import {validateReadingEntries} from "./reading-resource-contract.mjs";
import {educationalSafetyRoutes,legacyAliases} from "./local-app-route-contract.mjs";
const dir=resolve("technical/native-reliability"),main=resolve("main-source"),pilot=resolve("offline-source");
const root=mkdtempSync(join(tmpdir(),"bfit-change-rehearsal-"));const source=join(root,"source");
const files=["assembled-reading-builder.mjs","assembled-reading-offline.mjs","reading-resource-contract.mjs","local-app-build-contract.mjs","local-app-build-contract.json"];
const baseline=JSON.parse(readFileSync("app-assembled/offline/reading-cohort-manifest.json","utf8")).manifest;
const original=readingEntries.map(x=>[...x]);validateReadingEntries(original);
const sha=b=>createHash("sha256").update(b).digest("hex");
const expectedIds=original.map(x=>x[4]);
const results=[];
const safeRetirement=(id,prior,externalEvidence)=>{assert(prior.packs[id],"Unknown pack");assert(externalEvidence?.historicalConsumersResolved===true&&externalEvidence?.cacheRollbackQualified===true,"Keep prior versioned pack; retirement not authorized");};
try{
 // Copy the public pinned source into a temporary fixture. No original source mutation.
 cpSync(main,source,{recursive:true,filter:p=>p!==join(main,".git")});
 execFileSync("git",["init","-q",source]);
 const newPath="guides/rehearsal-only/index.html",file=join(source,newPath);
 mkdirSync(dirname(file),{recursive:true});
 const demo='<html lang="en"><head><title>Fictional rehearsal only</title></head><body><main><h1>Fictional reading fixture</h1><p>Not a training plan.</p></main></body></html>';
 writeFileSync(file,demo);
 const blob=execFileSync("git",["hash-object",newPath],{cwd:source,encoding:"utf8"}).trim();
 const added=["Fictional reading fixture",newPath,blob,"reference-only","rehearsal-only","book"];
 const run=(label,rows)=>{
  const workspace=join(root,label),out=join(workspace,"out");mkdirSync(workspace);mkdirSync(out);
  for(const f of files)cpSync(join(dir,f),join(workspace,f));
  const p=join(workspace,"assembled-reading-builder.mjs");let s=readFileSync(p,"utf8");
  const anchor=/export const readingEntries=Object\.freeze\(\[[\s\S]*?\n\]\);/;assert(anchor.test(s));s=s.replace(anchor,"export const readingEntries="+JSON.stringify(rows)+";");writeFileSync(p,s);
  for(const f of ["app/reading-boundary.js","shared/free-guide-book.css","shared/free-guide-book.js"]){mkdirSync(dirname(join(out,f)),{recursive:true});cpSync(resolve("app-assembled",f),join(out,f));}
  const runner='import {buildReading} from "./assembled-reading-builder.mjs";import {buildOfflineReading} from "./assembled-reading-offline.mjs";buildReading('+JSON.stringify(source)+','+JSON.stringify(out)+');buildOfflineReading('+JSON.stringify(source)+','+JSON.stringify(out)+','+JSON.stringify(pilot)+');';
  writeFileSync(join(workspace,"run.mjs"),runner);execFileSync(process.execPath,[join(workspace,"run.mjs")],{stdio:"inherit"});
  const manifest=JSON.parse(readFileSync(join(out,"offline/reading-cohort-manifest.json"),"utf8")).manifest;
  const reading=JSON.parse(readFileSync(join(out,"app/reading-manifest.json"),"utf8"));
  for(const [path,e] of Object.entries(manifest.files)){const b=readFileSync(join(out,"offline/releases",manifest.id,path));assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256);}
  assert.deepEqual(reading.map(e=>e.path),rows.map(e=>e[1]));
  return {out,manifest,reading};
 };
 const checkPreserved=(actual)=>{for(const id of expectedIds){assert.deepEqual(actual.packs[id],baseline.packs[id],id);for(const path of baseline.packs[id])assert.deepEqual(actual.files[path],baseline.files[path],path);}};
 const a=run("add",[added,...original]);checkPreserved(a.manifest);
 assert(a.manifest.packs["rehearsal-only"].includes(newPath));assert.deepEqual(educationalSafetyRoutes([added,...original]),educationalSafetyRoutes(original));
 assert(readFileSync(join(a.out,"offline/releases",a.manifest.id,newPath),"utf8").includes("Back to downloads"));
 results.push({scenario:"add",stableExistingPacks:expectedIds.length,newPack:"rehearsal-only",sourceRegistryEdits:1});
 const changed=original.map(x=>[...x]);changed[0][0]="Mobility — fictional title rehearsal";
 const b=run("change",changed.reverse());checkPreserved(b.manifest);
 assert.equal(b.reading.find(e=>e.path===original[0][1]).title,"Mobility — fictional title rehearsal");
 results.push({scenario:"rename and reorder",stableExistingPacks:expectedIds.length,sourceRegistryEdits:1});
 // Disable the fictional new resource in a fresh candidate. Its existing versioned copy is untouched.
 const oldCopy=join(a.out,"offline/releases",a.manifest.id,newPath),oldHash=sha(readFileSync(oldCopy));
 const c=run("disable",original);checkPreserved(c.manifest);assert(!c.manifest.packs["rehearsal-only"]);assert(!c.reading.some(e=>e.path===newPath));
 assert(existsSync(oldCopy)&&sha(readFileSync(oldCopy))===oldHash);
 results.push({scenario:"disable fictional resource in new candidate",priorVersionPreserved:true,releaseAdmitted:false});
 // Retirement remains a policy gate, not an automatic delete mechanism.
 assert.throws(()=>safeRetirement("rehearsal-only",a.manifest,{}));
 assert.throws(()=>safeRetirement("rehearsal-only",a.manifest,{historicalConsumersResolved:true}));
 assert(existsSync(oldCopy));assert.deepEqual(legacyAliases("guides/rehearsal-only/index.html"),["/bfit/guides/rehearsal-only/index.html","/bfit/guides/rehearsal-only/"]);
 results.push({scenario:"retire",blockedWithoutExternalEvidence:true,legacyAliasesRetained:true,priorVersionPreserved:true});
 assert.throws(()=>validateReadingEntries([...original,[...added.slice(0,4),original[0][4],"book"]]));
 assert.throws(()=>validateReadingEntries([...original,added.slice(0,5)]));
 assert.throws(()=>validateReadingEntries([...original,[...added.slice(0,5),"unknown"]]));
 assert.throws(()=>validateReadingEntries(original.map(x=>x[4]==="library"?[...x.slice(0,5),"book"]:x)));
 console.log("CHANGE REHEARSALS "+JSON.stringify({results,scope:"actual reading/offline build fixture; retirement is explicit policy test only, not actual cache upgrade or deployed route; no owner-time claim",releaseAdmission:false}));
}finally{rmSync(root,{recursive:true,force:true});}
