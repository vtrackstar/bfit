// Review-package integrity, not release admission. No network or storage operations.
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {join,relative,resolve} from "node:path";
import {proposedBoundary as b} from "./production-authority-intake.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const deny=reason=>({status:"blocked",reason,releaseAdmission:false,deploy:false,productionWrites:false});
const require=(v,m)=>{if(!v)throw Error(m);};
function walk(root,dir=root){
 return readdirSync(dir).sort().flatMap(n=>{
  const p=join(dir,n),s=lstatSync(p);require(!s.isSymbolicLink(),"symbolic-link");
  if(s.isDirectory())return walk(root,p);
  require(s.isFile(),"unexpected-filesystem-entry");return [relative(root,p)];
 });
}
const safePath=p=>typeof p==="string"&&p.length<=512&&p.split("/").every(x=>x&&x!=="."&&x!=="..")&&!/[\\%?#\x00-\x1f]/.test(p)&&!/(^|\/)(?:technical|private|secrets|credentials|node_modules|\.git)(\/|$)/i.test(p);
export function inspectHostReview(root,intakePath,expectedSeal){
 try{
  root=resolve(root);require(digest(expectedSeal),"unreviewed-candidate-seal");
  const app=join(root,"candidate"),manifest="app/package-inventory.json";
  require(lstatSync(root).isDirectory()&&!lstatSync(root).isSymbolicLink(),"review-root");
  require(lstatSync(app).isDirectory()&&!lstatSync(app).isSymbolicLink(),"candidate-root");
  const inventoryBytes=readFileSync(join(app,manifest)),configBytes=readFileSync(join(root,"host-config-review.json")),intakeBytes=readFileSync(intakePath),report=JSON.parse(readFileSync(join(root,"integration-review.json"),"utf8"));
  const inventory=JSON.parse(inventoryBytes),config=JSON.parse(configBytes),intake=JSON.parse(intakeBytes);
  require(hash(inventoryBytes)===expectedSeal&&report.candidateSeal===expectedSeal,"candidate-seal-mismatch");
  require(report.configSha256===hash(configBytes)&&report.routeIntakeSha256===hash(intakeBytes),"bound-evidence-mismatch");
  require(report.sourceSeal===b.sourceSeal&&intake.sourceSeal===b.sourceSeal,"source-seal-mismatch");
  for(const [o,keys] of [[report,["releaseAdmission","deploy","productionWrites","trainingAuthorized","restoreAuthorized","offlineAuthorized"]],[config,["releaseAdmission","deploy"]],[intake,["releaseAdmission","deploy","productionWrites"]],[inventory,["releaseAdmission"]]])for(const k of keys)require(o[k]===false,"admission-flag");
  require(config.origin===b.origin&&config.basePath===b.basePath&&config.name==="bfit-app"&&config.preview_urls===false&&config.assets.html_handling==="none"&&config.assets.not_found_handling==="none","host-config-mismatch");
  const h=config.headers;
  require(h["Cache-Control"]==="no-store"&&h["X-Robots-Tag"]==="noindex, nofollow"&&h["X-Content-Type-Options"]==="nosniff"&&h["Referrer-Policy"]==="no-referrer"&&/worker-src 'none'/.test(h["Content-Security-Policy"])&&/form-action 'none'/.test(h["Content-Security-Policy"]),"review-headers");
  require(Array.isArray(inventory.entries)&&inventory.entries.length>0,"empty-inventory");
  const paths=inventory.entries.map(e=>e.path);
  require(paths.every(safePath)&&new Set(paths).size===paths.length&&!paths.includes(manifest),"invalid-inventory-path");
  require(JSON.stringify(walk(app).sort())===JSON.stringify([...paths,manifest].sort()),"unexpected-file-set");
  require(JSON.stringify(walk(root).sort())===JSON.stringify([...paths.map(p=>"candidate/"+p),"candidate/"+manifest,"host-config-review.json","integration-review.json"].sort()),"unexpected-review-root-file");
  let bytes=0;
  for(const e of inventory.entries){
   const raw=readFileSync(join(app,e.path));require(raw.length===e.bytes&&hash(raw)===e.sha256,"asset-integrity-mismatch");bytes+=raw.length;
   require(!/native-restored-controller-seed|synthetic-restoration-transaction|protected-transfer-rehearsal/.test(e.path),"test-fixture-excluded");
   if(/\.m?js$/.test(e.path))require(!/seedNativeRestoredFixture|seedMigrationGuardedFixture|seedRestoredFixtureInternal/.test(raw.toString("utf8")),"test-fixture-code-excluded");
  }
  require(bytes===inventory.stats.bytes&&paths.length===inventory.stats.files,"inventory-total");
  require(JSON.stringify(report.routes)===JSON.stringify(intake.routes)&&intake.routes.length===23&&new Set(intake.routes.flatMap(r=>r.aliases)).size===39,"route-intake-mismatch");
  const destinations=intake.routes.filter(r=>r.proposedDestination);
  require(destinations.length===12&&destinations.every(r=>r.proposedDestination===b.origin+b.basePath+r.path&&paths.includes(r.path)),"missing-training-route");
  for(const p of ["destination-record-review.html","destination-record-review.mjs","runtime/review-imported-5k-disposition.mjs"])require(paths.includes(p),"missing-recovery-review");
  const read=p=>readFileSync(join(app,p),"utf8");
  require(read("runtime/common-transaction.fixture.mjs").includes('fail("Production authority not admitted; private review only");'),"authority-denial-missing");
  require(read("runtime/pistol-action-recovery.fixture.mjs").includes('throw Error("Production recovery not admitted; private review only");'),"draft-denial-missing");
  require(read("runtime/5k-page-lock.fixture.mjs").includes("return null; // Production timer not admitted.")&&read("runtime/routine-transaction-runtime.mjs").includes("return null; // Production timer not admitted."),"timer-denial-missing");
  return {status:"integrity-reviewed",files:paths.length+1,bytes,seal:expectedSeal,routes:23,aliases:39,diagnosticReferences:report.remainingDiagnosticReferences.length,releaseAdmission:false,deploy:false,productionWrites:false,scope:"review package only; not an executable release allowlist or independent signature"};
 }catch(e){return deny(e.message||"review-unavailable");}
}
