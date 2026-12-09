// Isolated candidate builder: keep existing source locks and public baseline unchanged.
// Run only in disposable CI checkout with pinned source directories already populated.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
const base="d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca";
const approved="39677322b80069790c2686ff4b95e7ea1daff870";
const dir="technical/native-reliability/";
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
assert.equal(process.env.BFIT_VISUAL_CANDIDATE,"1","Explicit isolated build opt-in required");
assert.equal(process.env.CI,"true","Disposable CI only");
assert(!existsSync("app-assembled"));
assert.equal(git("-C","main-source","rev-parse","HEAD"),approved);
assert.equal(git("-C","main-source","status","--porcelain"),"");
const allowed=[
 ["milestones/first-push-up/index.html","dc8ed026b9191034f28d6eaa20ffa62e96c96071","3aca486e66a7a4263978f1655fad1cff95cbb517","assemble-local-app.mjs"],
 ["milestones/first-pull-up/index.html","782eed8f2415d09ad2e2a54d98227e1733bc9561","e5761f84c429baf61141bdf79dc77f595d82ca8a","assemble-local-app.mjs"],
 ["milestones/first-pistol-squat/guide-preview.js","2b8e305251c4e87698cc955b1baa0b2d66a10074","d47305ce7420bfc6490f343aaf22f23c1b88a831","assemble-local-app.mjs"],
 ["guides/50-plus/example-week.html","e5ed672531f45b0f263d78c1dafc92c52fe4ab8c","f4daea47a6b53d89f44a5551dcfca58fd83a4d39","assembled-reading-builder.mjs"],
 ["guides/foundation/example-week.html","eed8dce2cc64843df729cff643782884edee59c5","131a19290bc74ee846d105bd052fdfd94c7d0340","assembled-reading-builder.mjs"],
 ["guides/mobility/example-week.html","737968b67db47b0b067d5c2bdce1975881dbcabd","dc0d22096114194c2b88d695f1703f4d6697350d","assembled-reading-builder.mjs"]
];
const backups=new Map(),patches=new Map();
const edit=(file,old,next)=>{
 const path=dir+file;
 if(!backups.has(path))backups.set(path,readFileSync(path,"utf8"));
 const raw=patches.get(path)??backups.get(path);
 assert.equal(raw.split(old).length,2,"Exact unique source lock: "+file);
 patches.set(path,raw.replace(old,next));
};
for(const [path,old,next,file] of allowed){
 assert.equal(git("rev-parse",base+":"+path),old);
 assert.equal(git("rev-parse",approved+":"+path),next);
 assert.equal(git("-C","main-source","hash-object",path),next);
 edit(file,old,next);
}
edit("local-app-build-contract.json",base,approved);
const original=JSON.parse(backups.get(dir+"local-app-build-contract.json"));
try{
 for(const [path,contents] of patches)writeFileSync(path,contents);
 for(const step of original.steps){
  execFileSync(process.execPath,[dir+step[0],...step.slice(1)],{stdio:"inherit",env:{...process.env,BFIT_LOCAL_FIRST:"1"}});
 }
 console.log(JSON.stringify({source:approved,updatedInputs:allowed.map(x=>x[0]),hubOnlySource:"guides/50-plus/index.html",diagnosticOnly:true,releaseAdmission:false}));
}finally{
 for(const [path,contents] of backups)writeFileSync(path,contents);
}
