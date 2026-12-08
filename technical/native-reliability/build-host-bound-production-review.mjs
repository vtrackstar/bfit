// Private host-bound integration candidate. Never deploy. No release flag or writable runtime.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync,readdirSync,lstatSync} from "node:fs";
import {join,relative,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {proposedBoundary as b,reviewProposedBoundary} from "../app-integration/production-authority-intake.mjs";
const src="pass10-production-boundary-review/candidate",root="host-bound-production-review",app=join(root,"candidate"),manifest="app/package-inventory.json";
const sha=x=>createHash("sha256").update(x).digest("hex");
const json=p=>JSON.parse(readFileSync(p,"utf8"));
const read=p=>readFileSync(join(app,p),"utf8");
const put=(p,s)=>{mkdirSync(dirname(join(app,p)),{recursive:true});writeFileSync(join(app,p),s);};
assert(!existsSync(root));
const original=json("consolidated-app-audit/"+manifest),blocked=json(src+"/"+manifest),handoff=json("production-transition-intake.json");
assert.equal(sha(readFileSync("consolidated-app-audit/"+manifest)),b.sourceSeal);
assert.equal(handoff.sourceSeal,b.sourceSeal);assert.deepEqual(handoff.proposedBoundary,b);assert.equal(handoff.routes.length,23);assert.equal(handoff.releaseAdmission,false);
assert.equal(reviewProposedBoundary({...b}).releaseAdmission,false);
assert.equal(blocked.releaseAdmission,false);assert.deepEqual(original.entries.map(e=>e.path),blocked.entries.map(e=>e.path));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",src],{stdio:"inherit"});
mkdirSync(root);cpSync(src,app,{recursive:true,errorOnExist:true});
const changes=[];
function patch(p,fn){const s=read(p),t=fn(s);assert.notEqual(s,t,p);put(p,t);changes.push({path:p,before:sha(s),after:sha(t)});}
const exact=(s,a,c)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,c);};
// Only app-specific absolute prefixes are relocated. Existing Hub links stay on GitHub.
for(const {path} of blocked.entries){
 if(!/\.(?:html|m?js|css|json|webmanifest)$/.test(path))continue;
 const s=read(path);
 if(s.includes("/bfit/app-rehearsal/"))patch(path,t=>t.replaceAll("https://vtrackstar.github.io/bfit/app-rehearsal/",b.origin+b.basePath).replaceAll("/bfit/app-rehearsal/",b.basePath));
}
// Hard-denied runtime stays denied even on selected host. Use independent names for review.
const authority="runtime/common-transaction.fixture.mjs";
assert(read(authority).includes('fail("Production authority not admitted; private review only");'));
patch(authority,s=>exact(s,'const DB="bfit-local-public-writer-rehearsal-v1"','const DB='+JSON.stringify(b.authorityDB)));
const draft="runtime/pistol-action-recovery.fixture.mjs";
assert(read(draft).includes('throw Error("Production recovery not admitted; private review only");'));
patch(draft,s=>exact(s,"bfit-local-public-rehearsal-unconfirmed-v1",b.draftDB));
const timer="runtime/5k-page-lock.fixture.mjs";
assert(read(timer).includes("return null; // Production timer not admitted."));
patch(timer,s=>exact(s,"bfit-local-public-rehearsal-5k-owner-v1",b.timerLock));
assert(read("runtime/routine-transaction-runtime.mjs").includes("return null; // Production timer not admitted."));
// Permit only read-only native evidence inspection on this exact host and page.
// Existing write APIs are still denied at their central storage boundary.
const reviewPath=b.basePath+"destination-record-review.html",backup="runtime/local-record-backup.fixture.mjs",native="app/native-recovery-review.mjs";
const guard='(location.origin!=='+JSON.stringify(b.origin)+'||location.pathname!=='+JSON.stringify(reviewPath)+'||globalThis.isSecureContext!==true)';
patch(backup,s=>{const a=/const origin=\(\)=>\{if\([^\n]*?\)throw Error\("[^"]+"\);\};/g;assert.equal([...s.matchAll(a)].length,1);return exact(s.replace(a,'const origin=()=>{if'+guard+'throw Error("Private host-bound file review only");};'),"async function parseBackup(file){","export async function parseBackup(file){");});
patch(native,s=>{const a=/if\(!\(globalThis\.isSecureContext===true&&location\.origin===[^\n]*?\)\)throw Error\("Local diagnostic only"\);/g;assert.equal([...s.matchAll(a)].length,1,"exact integrated native review guard");return s.replace(a,'if'+guard+'throw Error("Private host-bound file review only");');});
const tech="technical/native-reliability/";
put("destination-record-review.html",readFileSync(tech+"destination-record-review.html"));
put("destination-record-review.mjs",readFileSync(tech+"destination-record-review.mjs","utf8").replaceAll("https://bfit-restore-fixture.invalid",b.origin).replaceAll("/bfit/app-rehearsal/",b.basePath));
put("runtime/review-imported-5k-disposition.mjs",readFileSync(tech+"review-imported-5k-disposition.mjs"));
const paths=[...blocked.entries.map(e=>e.path),"destination-record-review.html","destination-record-review.mjs","runtime/review-imported-5k-disposition.mjs"].sort();
assert.equal(new Set(paths).size,paths.length);
for(const p of paths){
 assert(!/seedNativeRestored|synthetic-restoration-transaction|native-restored-controller-seed|protected-transfer-rehearsal/.test(p));
 if(/\.m?js$/.test(p))execFileSync(process.execPath,["--check",join(app,p)],{stdio:"ignore"});
}
const entries=paths.map(path=>{const raw=readFileSync(join(app,path));return {path,bytes:raw.length,sha256:sha(raw)};});
put(manifest,JSON.stringify({scope:"private host-bound non-writing integration review",releaseAdmission:false,stats:{files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)},entries},null,2));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",app],{stdio:"inherit"});
// Configuration proposal outside candidate; intentionally not a wrangler.jsonc
// or public directory. Offline worker use is denied during this review.
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
const config={scope:"private configuration proposal; no deploy command",name:"bfit-app",origin:b.origin,basePath:b.basePath,assets:{html_handling:"none",not_found_handling:"none"},headers,workers_dev:true,preview_urls:false,deploy:false,releaseAdmission:false};
writeFileSync(join(root,"host-config-review.json"),JSON.stringify(config,null,2)+"\n",{flag:"wx"});
const report={sourceSeal:b.sourceSeal,candidateSeal:sha(readFileSync(join(app,manifest))),routeIntakeSha256:sha(readFileSync("production-transition-intake.json")),configSha256:sha(readFileSync(join(root,"host-config-review.json"))),routes:handoff.routes,changes,scope:"private host-bound runtime with hard-denied writes and file review only",remainingDiagnosticReferences:paths.filter(p=>/\.(?:html|m?js|json|webmanifest)$/.test(p)).flatMap(p=>{const s=read(p);return /127\.0\.0\.1|app-rehearsal|bfit-local-public-rehearsal|fictional/i.test(s)?[p]:[];}),offlineAuthorized:false,productionWrites:false,restoreAuthorized:false,trainingAuthorized:false,releaseAdmission:false,deploy:false};
writeFileSync(join(root,"integration-review.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({files:entries.length+1,bytes:entries.reduce((n,e)=>n+e.bytes,0),routes:report.routes.length,changedModules:changes.length,candidateSeal:report.candidateSeal,remainingDiagnosticReferences:report.remainingDiagnosticReferences.length,deploy:false}));
