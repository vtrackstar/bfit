// Research-only regression runner. Use node organization-import-qualification.mjs.
// No production writes, real athletes, or independent workbook accuracy claims.
import {typedDose} from "./typed-plan-interchange.mjs";
import {createProfile,previewProfile,profileTests} from "./coach-layout-profile.mjs";
import {occurrenceReview,occurrenceTests} from "./occurrence-identity-review.mjs";
import {batchTests} from "./batch-occurrence-review.mjs";
import {workbookProfilePreview,workbookProfileTests} from "./workbook-profile-bridge.mjs";
import {suggestWorkbookProfiles,discoveryTests} from "./workbook-profile-discovery.mjs";

function organizationScenario(deps){
 const {typedDose,createProfile,previewProfile,workbookProfilePreview,suggestWorkbookProfiles}=deps;
 const hdr=["Date","Session","Movement","Sets","Reps"],mapping={date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"};
 const p=createProfile({tenant:"org",coach:"coach",profileId:"layout",revision:1,headers:hdr,mapping,approved:true}).profile;
 const cell=(address,value)=>({address,value,kind:"literal",type:"inlineStr",formula:null});
 const sheets=Array.from({length:20},(_,i)=>({name:"fictional"+i,state:"visible",visibility:{complete:true,rows:[],columns:[]},merges:[],cells:[...hdr.map((v,j)=>cell("ABCDE"[j]+"3",v)),...Array.from({length:120},(_,k)=>["2027-01-"+String(1+Math.floor(k/12)).padStart(2,"0"),k%12<6?"AM":"PM","Movement "+(k%6+1),"3","5"].map((v,j)=>cell("ABCDE"[j]+(k+4),v))).flat()]}));
 const inventory={kind:"xlsx",authority:"none",external_parts:0,sheets};
 const d=suggestWorkbookProfiles({tenant:"org",coach:"coach",inventory,profiles:[p]});
 const regions=d.suggestions.map((x,i)=>({id:"region-"+i,sheet:x.sheet,range:[x.headerRow,x.minimumColumn,123,x.maximumColumn],program:"program-"+i,lineage:"lineage-"+i,audience:i<5?"group-template":"individual-template",reviewed:true,profile:p,fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}}));
 const f={tenant:"org",coach:"coach",sourceFingerprint:"a".repeat(64),inventory,regions};
 const draft=workbookProfilePreview(f,{previewProfile,typedDose});
 // Introduce one explicitly labelled actual-reps column in a fictional selected region.
 // Expand reviewed region to include that column; discovery span alone is never a complete table boundary.
 sheets[0].cells.push(cell("F3","Actual reps"),cell("F4","5"));
 regions[0].range[3]=6;
 const drift=workbookProfilePreview(f,{previewProfile,typedDose});
 const checks=[
 ["20 separately suggested header regions",d.suggestions.length===20],
 ["20 reviewed scopes, 2400 planned rows",draft.status==="REVIEW_REQUIRED"&&draft.regions.length===20&&draft.regions.reduce((a,r)=>a+r.candidates.length,0)===2400],
 ["program scopes distinct",new Set(draft.regions.map(r=>r.scope.program)).size===20],
 ["identical exercise content does not collapse",draft.regions[0].candidates[0].candidate!==draft.regions[19].candidates[0].candidate],
 ["5 group and 15 individual templates",draft.regions.filter(r=>r.audience==="group-template").length===5&&draft.regions.filter(r=>r.audience==="individual-template").length===15],
 ["actual-reps field held in affected region",drift.status==="HOLD"&&drift.regions[0].exceptions.length===1&&drift.regions[0].exceptions[0].raw[5].address==="F4"],
 ["unaffected regions remain reviewable",drift.regions.slice(1).every(r=>r.status==="REVIEW_REQUIRED"&&r.candidates.length===120)],
 ["no assignment or persistence",[draft,drift].every(r=>r.authority==="none"&&!r.assignmentAuthorized&&!r.persistenceAuthorized)]
 ];
 return checks.map(([name,pass])=>({name,pass}));
}
const deps={typedDose,createProfile,previewProfile,workbookProfilePreview,suggestWorkbookProfiles};
const checks=[...profileTests(typedDose),...occurrenceTests(),...batchTests(occurrenceReview),...workbookProfileTests(deps),...discoveryTests(createProfile),...organizationScenario(deps)];
for(const c of checks)console.log((c.pass?"PASS":"FAIL")+" "+c.name);
console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
