// Generate from exact pinned native sources after assembler hash checks.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
export function buildNativeRecoveryReview(main,out){
 const read=p=>readFileSync(join(main,p),"utf8");
 const lines=(raw,prefixes)=>prefixes.map(prefix=>{const a=raw.split("\n").filter(l=>l.startsWith(prefix));assert.equal(a.length,1,prefix);return a[0];}).join("\n");
 const slice=(raw,start,end)=>{const i=raw.indexOf(start),j=raw.indexOf(end,i+1);assert(i>=0&&j>i,start);assert.equal(raw.split(start).length,2,start);return raw.slice(i,j);};
 const push=lines(read("milestones/first-push-up/index.html"),["const LOG_FIELDS=","const HEIGHTS=","const SEQ=","function validTargets(","function validState(","function validPauseData(","function validExtras("]);
 const pull=lines(read("milestones/first-pull-up/index.html"),["const KEY=","const today=","const realDate=","function valid("]);
 const run=read("milestones/first-5k/workout.js");
 const runValidate=slice(run,"function validateSnapshot(","function trainingHistory(");
 const phases=slice(run,"function phases(","function totals(");
 const src=`// Generated native review; not training or restore authority.
import "../shared/running-calculator.js";
import "../milestones/first-5k/browser-engine.js";
import "../milestones/first-pistol-squat/engine.js";
import "../milestones/first-pistol-squat/adaptive-state.js";
import "../milestones/first-pistol-squat/journal.js";
import "../shared/safety-ledger.js";
import {validateFixtureSnapshot} from "../runtime/common-transaction.fixture.mjs";
import {pullInterruption} from "../runtime/pullup-sync-state.mjs";
const pushValid=(()=>{\n${push}\nreturn validState;})();
const pullValid=(()=>{\n${pull}\nreturn valid;})();
const runValid=(()=>{const F=globalThis.BFit5KCore,C=globalThis.BFitRunningCalculator;\n${runValidate}\n${phases}\nreturn validateSnapshot;})();
const keys={"first-push-up":"bfit-first-pushup-v1","first-pull-up":"bfit-first-pullup-v1","first-pistol-squat":"bfit-first-pistol-squat-v1","first-5k":"bfit-first-5k-dev-v1"};
export function reviewNativeSnapshot(snapshot){
 if(location.origin!=="http://127.0.0.1:8765")throw Error("Local diagnostic only");
 validateFixtureSnapshot(snapshot);
 const map=new Map(snapshot.rows),today=new Date(),date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-"),day=Math.floor(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())/86400000);
 const safetyKeys=[...map.keys()].filter(k=>k.startsWith("bfit-safety-v1:"));
 const storage={length:safetyKeys.length,key:i=>safetyKeys[i]??null,getItem:k=>map.get(k)??null};
 const ledger=globalThis.BFitSafetyLedger.createStore(storage,{today:()=>date});
 const guides=Object.entries(keys).map(([guide,key])=>{
  let status="absent",interrupted=false,historyCount=null,safety="unverified";
  try{const h=ledger.inspect(guide);safety=h.ok?(h.blocked?"held":"no-recorded-hold"):"invalid";}catch{safety="invalid";}
  if(map.has(key)){try{const raw=map.get(key),v=JSON.parse(raw);let ok=false;
   if(guide==="first-push-up"){ok=pushValid(v);interrupted=!!(v.draft||v.checkProgress||v.pauseRecord||v.plan?.paused);historyCount=v.history?.length;}
   if(guide==="first-pull-up"){ok=pullValid(v);interrupted=pullInterruption(v);historyCount=v.history?.length;}
   if(guide==="first-pistol-squat"){const q=globalThis.BFitPistolJournal.decode(raw,date);ok=q.ok===true;interrupted=!!q.state?.activeSession;historyCount=q.state?.history?.length;}
   if(guide==="first-5k"){ok=!!runValid(v,day);interrupted=!!(v.active||v.pending||v.state?.paused);historyCount=v.state?.history?.length;}
   status=ok?"native-valid":"native-invalid";if(!ok)historyCount=null;
  }catch{status="native-invalid";historyCount=null;}}
  return {guide,status,safety,interrupted,historyCount};
 });
 const marker=map.get("bfit-fixture-5k-attempt");let attempt="absent";
 if(marker!==undefined){try{const m=JSON.parse(marker),r=JSON.parse(map.get(keys["first-5k"])||"null");attempt=/^synthetic-[a-z0-9-]{1,80}$/.test(m.owner)&&typeof m.running==="boolean"&&Number.isSafeInteger(m.sequence)&&m.sequence>=0&&r?.active?"needs-interruption-review":"invalid";}catch{attempt="invalid";}}
 return {guides,attempt,quarantined:snapshot.quarantined,completeHistoryProven:false,restoreAuthorized:false,trainingAuthorized:false};
}
`;
 writeFileSync(join(out,"app","native-recovery-review.mjs"),src);
 writeFileSync(join(out,"runtime","pullup-sync-state.mjs"),readFileSync(new URL("./pullup-sync-state.mjs",import.meta.url),"utf8"));
}
