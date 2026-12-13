// Reproducible fictional repeated-import scenario; run node coach-profile-qualification.mjs.
import {typedDose} from "./typed-plan-interchange.mjs";
import {createProfile,previewProfile,profileTests} from "./coach-layout-profile.mjs";
import {occurrenceReview,occurrenceTests} from "./occurrence-identity-review.mjs";
import {batchTests} from "./batch-occurrence-review.mjs";

function profileScenario({typedDose,createProfile,previewProfile}){
 const headers=["Day","Session","Drill","Rounds","Reps","Notes"],mapping={date:"Day",session:"Session",exercise:"Drill",sets:"Rounds",reps:"Reps",notes:"Notes"};
 const p=createProfile({tenant:"fixture-gym",coach:"fixture-coach",profileId:"layout-a",revision:1,headers,mapping,approved:true}).profile;
 const c=text=>({text,origin:"literal"});
 const rows=Array.from({length:480},(_,i)=>[new Date(Date.UTC(2027,0,4+Math.floor(i/8))).toISOString().slice(0,10),i%8<4?"AM":"PM","Fictional movement "+(i%4+1),"3","5",""].map(c));
 const f={tenant:"fixture-gym",coach:"fixture-coach",program:"program-a",lineage:"lineage-a",sourceFingerprint:"a".repeat(64),profile:p,headers,rows,fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}};
 const a=previewProfile(f,typedDose);
 const b=previewProfile({...f,program:"program-b",lineage:"lineage-b",sourceFingerprint:"b".repeat(64),headers:[...headers].reverse(),rows:rows.map(r=>[...r].reverse())},typedDose);
 const extra=previewProfile({...f,headers:[...headers,"Actual reps"],rows:rows.map((r,i)=>[...r,c(i<12?"5":"")])},typedDose);
 const drift=previewProfile({...f,headers:headers.map(h=>h==="Rounds"?"Sets per exercise":h)},typedDose);
 const checks=[
 ["480 first-file prescriptions reviewable",a.status==="REVIEW_REQUIRED"&&a.counts.reviewable===480],
 ["480 reordered second-file prescriptions reviewable",b.status==="REVIEW_REQUIRED"&&b.counts.reviewable===480],
 ["typed data identical after column reorder",JSON.stringify(a.candidates.map(x=>x.prescription))===JSON.stringify(b.candidates.map(x=>x.prescription))],
 ["new program scope and fingerprint independent",a.scope.program!==b.scope.program&&a.scope.lineage!==b.scope.lineage&&a.sourceFingerprint!==b.sourceFingerprint],
 ["120 separate day/session groups",new Set(b.candidates.map(x=>x.prescription.session)).size===120],
 ["468 remaining reviewable, 12 history-bearing rows held",extra.status==="HOLD"&&extra.counts.reviewable===468&&extra.counts.held===12],
 ["all 12 unknown actual values retained privately",extra.exceptions.every(x=>x.problems.includes("UNMAPPED_POPULATED_COLUMN")&&x.raw[6].text==="5")],
 ["renamed required header holds entire file",drift.status==="HOLD"&&drift.candidates.length===0],
 ["all outputs lack write or assignment authority",[a,b,extra,drift].every(x=>x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized)]
 ];
 return checks.map(([name,pass])=>({name,pass}));
}
const checks=[...profileTests(typedDose),...occurrenceTests(),...batchTests(occurrenceReview),...profileScenario({typedDose,createProfile,previewProfile})];
for(const c of checks)console.log((c.pass?"PASS":"FAIL")+" "+c.name);
console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
