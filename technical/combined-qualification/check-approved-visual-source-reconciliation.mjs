// Exact-source reconciliation preflight. No source checkout edits, deploy or admission.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {transformStrengthReassessmentUI} from "../native-reliability/native-strength-reassessment-transform.mjs";
import {transformSnapshotAutosaveUI} from "../native-reliability/native-snapshot-autosave-transform.mjs";
import {transformRecoveryUI} from "../native-reliability/pistol-recovery-ui-transform.mjs";
const base="d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca",approved="39677322b80069790c2686ff4b95e7ea1daff870";
const sources=[
 ["milestones/first-push-up/index.html","dc8ed026b9191034f28d6eaa20ffa62e96c96071","3aca486e66a7a4263978f1655fad1cff95cbb517"],
 ["milestones/first-pull-up/index.html","782eed8f2415d09ad2e2a54d98227e1733bc9561","e5761f84c429baf61141bdf79dc77f595d82ca8a"],
 ["milestones/first-pistol-squat/guide-preview.js","2b8e305251c4e87698cc955b1baa0b2d66a10074","d47305ce7420bfc6490f343aaf22f23c1b88a831"],
 ["guides/50-plus/example-week.html","e5ed672531f45b0f263d78c1dafc92c52fe4ab8c","f4daea47a6b53d89f44a5551dcfca58fd83a4d39"],
 ["guides/50-plus/index.html","7bbc1fd6533a63af267d34be9c5ef007426a7aa3","7ab7d5dce6de9dc4daa39d3f8c7f658eedc841f3"],
 ["guides/foundation/example-week.html","eed8dce2cc64843df729cff643782884edee59c5","131a19290bc74ee846d105bd052fdfd94c7d0340"],
 ["guides/mobility/example-week.html","737968b67db47b0b067d5c2bdce1975881dbcabd","dc0d22096114194c2b88d695f1703f4d6697350d"]
];
const show=(ref,path)=>execFileSync("git",["show",ref+":"+path],{maxBuffer:8_000_000});
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const hash=b=>createHash("sha256").update(b).digest("hex");
const results=[];
for(const [path,old,newer] of sources){
 const before=show(base,path),after=show(approved,path);
 assert.equal(blob(before),old,path);assert.equal(blob(after),newer,path);
 assert.equal(blob(show("HEAD",path)),old,"Candidate original source diverged: "+path);
 let transformed=false;
 if(path.includes("first-push-up")||path.includes("first-pull-up")){
  const guide=path.split("/")[1];
  const t=transformSnapshotAutosaveUI(after.toString("utf8"),guide,{base:transformStrengthReassessmentUI});
  const anchor="if(x.dataset.diagnostic==='true')return;";
  assert.equal(t.controller.split(anchor).length,2);
  const controller=t.controller.replace(anchor,"if(x.dataset.diagnostic==='true'||x.dataset.bfitLocalBack==='true'&&x.getAttribute('href')==='#')return;");
  new Function(controller);transformed=true;
  assert(t.html.includes("<body"));
 }else if(path.endsWith("guide-preview.js")){
  const controller=transformRecoveryUI(after.toString("utf8"),{calendar:true});
  new Function(controller);transformed=true;
 }
 results.push({path,old,newer,bytesBefore:before.length,bytesAfter:after.length,sourceSha256:hash(after),nativeTransformCompiled:transformed});
}
console.log(JSON.stringify({base,approved,results,sourceIdentityVerified:7,nativeTransformCompilationVerified:3,actualRuntimeTested:false,offlineRebuilt:false,releaseAdmission:false}));
