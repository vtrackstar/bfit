// Launch candidate assembly for intercepted tests only. No deploy command or credentials.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {proposedBoundary as b} from "../app-integration/production-authority-intake.mjs";
const source="consolidated-app-audit",review="private-active-authority-admission",root="fresh-beta-host-candidate",out=root+"/candidate",manifest="app/package-inventory.json";
const hash=x=>createHash("sha256").update(x).digest("hex"),read=p=>readFileSync(join(source,p),"utf8"),meta=JSON.parse(readFileSync(review+"/review.json","utf8")),raw=readFileSync(source+"/"+manifest),inventory=JSON.parse(raw);
assert(!existsSync(root));assert.equal(hash(raw),b.sourceSeal);assert.equal(meta.sourceSeal,b.sourceSeal);assert.equal(meta.releaseAdmission,false);
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",source],{stdio:"inherit"});
const file=(path,h)=>{const raw=readFileSync(review+"/"+path,"utf8");assert.equal(hash(raw),h,path);return raw;};
const core=file("common-transaction.fixture.mjs",meta.outputSha256),shell=file("shell.mjs",meta.shellSha256),tech="technical/native-reliability/";
const exact=(s,a,z)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,z);};
const changes=[],outputs=new Map();
function relocate(s){return s.replaceAll("https://vtrackstar.github.io/bfit/app-rehearsal/",b.origin+b.basePath).replaceAll("/bfit/app-rehearsal/",b.basePath).replaceAll('"https://vtrackstar.github.io"','"'+b.origin+'"').replaceAll("'https://vtrackstar.github.io'","'"+b.origin+"'").replaceAll("https://bfit-active-authority-fixture.invalid",b.origin);}
let authority=relocate(core);
authority=exact(authority,'const DB="bfit-active-admission-test-only-v1"','const DB='+JSON.stringify(b.authorityDB));
authority=exact(authority,'!["/bfit/app/probe.html","/bfit/app/app/index.html"].includes(location.pathname)','location.pathname!=="/bfit/app/app/index.html"');
authority=exact(authority,'(location.pathname.endsWith("/app/index.html")?JSON.stringify(initialRows)!==JSON.stringify(EXACT_FRESH_ROWS):initialRows.length!==0)','JSON.stringify(initialRows)!==JSON.stringify(EXACT_FRESH_ROWS)');
authority=exact(authority,'location.pathname!=="/bfit/app/probe.html"','location.pathname!=="/bfit/app/app/index.html"');
authority=authority.slice(0,authority.indexOf(" export async function reviewImportFixture(")); // no caller-supplied source attestation or import candidate API
assert(!authority.includes("reviewImportFixture")&&!authority.includes("probe.html"));
let ui=relocate(shell);
ui=exact(ui,'const download=el("a","Manage offline reading");download.className="action";download.href="../offline/pilot.html";intro.append(download);','intro.append(el("p","This first release requires an internet connection."));');
const start=ui.indexOf('  const label=el("label","Check a saved file (does not replace your records) ");'),end=ui.indexOf('  action(advanced,"Check how your browser saves records"',start);
assert(start>=0&&end>start,"exact protected save UI range");
ui=ui.slice(0,start)+'  external(data,"Check a saved file (does not replace your records)","../destination-record-review.html");\n'+ui.slice(end);
ui=exact(ui,"Checking a file never changes your records. If this device is empty, you can separately choose to save a protected copy for review. It does not restore training access.","Checking a file never changes your records. Active restoration is not available in this first release.");
ui=ui.replaceAll('"./migration.html"','"../destination-record-review.html"').replaceAll("sample workouts","workouts").replaceAll("private test app","BFit app").replaceAll("These private tools do not activate imported training.","Existing records can be reviewed, not restored in this first release.").replaceAll("bfit-fictional-local-evidence-v1.json","bfit-training-records-v1.json");
const excluded=[];
const put=(p,s,original)=>{assert(!outputs.has(p));outputs.set(p,s);if(original!==undefined&&hash(s)!==hash(original))changes.push({path:p,before:hash(original),after:hash(s)});};
for(const e of inventory.entries){
 const p=e.path,bytes=readFileSync(join(source,p));assert.equal(hash(bytes),e.sha256,p);
 if(p.startsWith("offline/")||/^app\/(?:personalized|video-review|coaching|migration)(?:[.-]|\/)/.test(p)){excluded.push(p);continue;}
 let s=bytes;
 if(p==="runtime/common-transaction.fixture.mjs")s=authority;
 else if(p==="app/shell.mjs")s=ui;
 else if(/\.(?:html|m?js|css|json|webmanifest)$/.test(p)){
  s=relocate(bytes.toString("utf8"));
  if(p==="runtime/pistol-action-recovery.fixture.mjs")s=exact(s,"bfit-local-public-rehearsal-unconfirmed-v1",b.draftDB);
  if(p==="runtime/5k-page-lock.fixture.mjs")s=exact(s,"bfit-local-public-rehearsal-5k-owner-v1",b.timerLock);
  if(p==="runtime/local-record-backup.fixture.mjs")s=exact(s,"async function parseBackup(file){","export async function parseBackup(file){");
  if(p.endsWith(".html"))s=s.replaceAll("/bfit/app/app/migration.html","/bfit/app/destination-record-review.html").replaceAll("fictional sample","sample");
 }
 put(p,s,bytes);
}
const policy=readFileSync("technical/app-integration/active-authority-admission-policy.mjs","utf8").replace("../native-reliability/review-imported-5k-disposition.mjs","./review-imported-5k-disposition.mjs");
put("runtime/active-authority-admission-policy.mjs",policy);
put("runtime/review-imported-5k-disposition.mjs",readFileSync(tech+"review-imported-5k-disposition.mjs"));
put("destination-record-review.html",readFileSync(tech+"destination-record-review.html","utf8").replace("BFit Training · private test with sample records","BFit Training · review a saved copy"));
put("destination-record-review.mjs",readFileSync(tech+"destination-record-review.mjs","utf8").replaceAll("https://bfit-restore-fixture.invalid",b.origin).replaceAll("/bfit/app-rehearsal/",b.basePath));
assert(!outputs.has("probe.html")&&!outputs.has("wrong.html"));
for(const [p,s] of outputs){const dest=join(out,p);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,s,{flag:"wx"});if(/\.m?js$/.test(p))execFileSync(process.execPath,["--check",dest],{stdio:"ignore"});}
const entries=[...outputs].sort(([a],[z])=>a.localeCompare(z)).map(([path,s])=>({path,bytes:Buffer.byteLength(s),sha256:hash(s)})),stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(join(out,manifest),JSON.stringify({scope:"intercepted fresh beta host candidate; never deploy this review",releaseAdmission:false,stats,entries},null,2),{flag:"wx"});
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",out],{stdio:"inherit"});
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
const report={scope:"private host-bound fresh beta qualification; no deployment",sourceSeal:b.sourceSeal,admissionCore:meta.outputSha256,admissionShell:meta.shellSha256,candidateSeal:hash(readFileSync(join(out,manifest))),origin:b.origin,basePath:b.basePath,headers,changes,excluded,stats,releaseAdmission:false,deploy:false,offlineAuthorized:false,restoreAuthorized:false};
writeFileSync(root+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify({stats,excluded:excluded.length,candidateSeal:report.candidateSeal,deploy:false}));
