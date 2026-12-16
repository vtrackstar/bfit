// Read-only exact source compatibility preflight. A successful parse is not release admission.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {transformInitialAssessmentUI} from "./native-initial-assessment-transform.mjs";
import {transformSnapshotAutosaveUI} from "./native-snapshot-autosave-transform.mjs";
import {transformRecoveryUI} from "./pistol-recovery-ui-transform.mjs";
import {transform5KTransactionUI} from "./native-5k-transaction-ui-transform.mjs";
const refs=[
 {dir:"free-source",commit:"386398b65b499046798c1db5d17753207691b781",files:{"milestones/first-push-up/index.html":"c4a5fca7510c35a4a01f7afda138de3ea8129dbf","milestones/first-pull-up/index.html":"e42ced60228e2745d0de983a9bf798f02e818443","milestones/first-pistol-squat/guide-preview.js":"1d78a76fc378ca101540ded2451465001b6e87e7"}},
 {dir:"5k-source",commit:"04660120a742fec25543dc5a8e0d53f3d0926110",files:{"milestones/first-5k/workout.js":"daf6b3b6d2384020c418ef046276575fc399b500"}},
 {dir:"ux-source",commit:"542a2839086e41ae969405af0f440660d68329cf",files:{"milestones/first-push-up/index.html":"1135adb70e20d67b06cbcff1e2a7d4350cad766d","milestones/first-pull-up/index.html":"cc1a886603eef163d3de6ed1adf42a95f007abad","milestones/first-pistol-squat/guide-preview.js":"82e9da4c3ab96b4a8f12c4286d896e030bf82ffa","milestones/first-5k/workout.js":"428486d2a4756e12d6dcaacccbcc78355aaa7eb7"}}
];
const results=[];
for(const {dir,commit,files} of refs){
 const git=(...a)=>execFileSync("git",a,{cwd:dir,encoding:"utf8"}).trim();
 assert.equal(git("rev-parse","HEAD"),commit);
 for(const [path,sha] of Object.entries(files)){
  assert.equal(git("hash-object",path),sha);
  const content=readFileSync(dir+"/"+path,"utf8"),guide=path.split("/")[1];
  const candidates=guide==="first-push-up"||guide==="first-pull-up"?[["assessment",()=>transformInitialAssessmentUI(content,guide).controller],["autosave",()=>transformSnapshotAutosaveUI(content,guide).controller]]:guide==="first-pistol-squat"?[["recovery",()=>transformRecoveryUI(content)]]:[["partial",()=>transform5KTransactionUI(content)],["measurement",()=>transform5KTransactionUI(content,{enableMeasurement:true})]];
  for(const [mode,build] of candidates){
   try{const script=build();new Function(script);results.push({dir,guide,mode,parseCompatible:true,admitted:false});}
   catch(e){results.push({dir,guide,mode,parseCompatible:false,error:String(e.message),admitted:false});}
  }
 }
}
for(const r of results)console.log("SOURCE-COMPATIBILITY "+JSON.stringify(r));
assert.equal(results.length,14);
assert(results.filter(r=>r.dir!=="ux-source").every(r=>r.parseCompatible),"Previously pinned sources must still compile");
console.log(JSON.stringify({checks:results.length,uxCompatible:results.filter(r=>r.dir==="ux-source"&&r.parseCompatible).length,uxTotal:7,releaseAdmission:false,scope:"identity and parse/anchor compatibility only; no merge, no runtime admission"}));
