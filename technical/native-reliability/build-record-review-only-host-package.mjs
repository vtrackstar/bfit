// Review-only host package, derived from the verified host-bound candidate.
// No production writer, recovery transaction, workout controller, SW or deploy script.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join,dirname,posix} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {proposedBoundary as b} from "../app-integration/production-authority-intake.mjs";
import {inspectHostReview} from "../app-integration/host-bound-package-integrity.mjs";
const root="record-review-only-host-package",src="host-bound-production-review/candidate",pub=join(root,"assets","bfit","app"),manifest="app/package-inventory.json";
const pinned="5216b4d77be979de203814fa791cd7b7a63bdd22399c7dc3428628cc4e569862";
const hash=x=>createHash("sha256").update(x).digest("hex");
const read=p=>readFileSync(join(src,p),"utf8");
const parent=JSON.parse(read(manifest));
assert.equal(inspectHostReview("host-bound-production-review","production-transition-intake.json",pinned).status,"integrity-reviewed");
assert(!existsSync(root));
const paths=new Set(parent.entries.map(x=>x.path)),output=new Map(),edits=[];
const exact=(s,a,t)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,t);};
const cut=(s,a,z)=>{const i=s.indexOf(a),j=s.indexOf(z,i+1);assert(i>=0&&j>i,a);assert.equal(s.split(a).length,2,a);return s.slice(i,j);};
function put(p,s){assert(!output.has(p),p);output.set(p,s);if(paths.has(p)&&read(p)!==s)edits.push({path:p,sourceSha256:hash(read(p)),outputSha256:hash(s)});}
const authority="runtime/common-transaction.fixture.mjs",backup="runtime/local-record-backup.fixture.mjs";
const core=read(authority);
// Exact validation logic only; no connection/run/initialize/mutate/import actions.
const validator=cut(core,"function valid(s){","async function connection(");
put(authority,'// Pure snapshot validation extracted from sealed candidate. No storage access.\nconst fail=message=>{throw Error(message)};\n'+validator+'\nexport function validateFixtureSnapshot(s){return valid(s);}\n');
const original=read(backup),parser=cut(original,"const LIMIT=32*1024*1024;","function payload("),parse=cut(original,"export async function parseBackup(file){","export async function reviewBackup(");
const review=cut(original,"export async function reviewNativeBackup(idb,file){","export async function stageBackup(");
let pure=exact(review,"reviewNativeBackup(idb,file)","reviewNativeBackup(file)");
pure=exact(pure,"const native=reviewNativeSnapshot(snapshot),current=await inspectFixture(idb);","const native=reviewNativeSnapshot(snapshot);");
pure=exact(pure," const same=current.snapshot!==null&&JSON.stringify(current.snapshot)===JSON.stringify(snapshot);\n","");
pure=exact(pure,'same?"already-present":current.status==="missing"?"archive-review-only":"keep-current-records"','"archive-review-only"');
put(backup,'// File-only native review. No database APIs.\nimport {validateFixtureSnapshot} from "./common-transaction.fixture.mjs";\n'+parser+parse+pure);
const ui="destination-record-review.mjs";
put(ui,exact(read(ui),"reviewNativeBackup(indexedDB,file)","reviewNativeBackup(file)"));
let html=read("destination-record-review.html");
html=exact(html,"BFit Training · private test with sample records","BFit Training · recovery review rehearsal");
html=exact(html,"BFit | Review a saved copy (private test)","BFit | Review a saved copy");
put("destination-record-review.html",html);
// Resolve the exact relative ESM dependency closure of the file-review page.
// Fail if a new dependency is not in the qualified parent inventory. No fallback.
function dependencies(p,s){
 const matches=[...s.matchAll(/^\s*import\s+(?:[^\n;]*?\sfrom\s*)?["']([^"']+)["']/gm),...s.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),...s.matchAll(/^\s*export\s+[^\n;]+?\sfrom\s*["']([^"']+)["']/gm)];
 return [...new Set(matches.map(m=>{assert(m[1].startsWith("."),p+" external dependency "+m[1]);const d=posix.normalize(posix.join(posix.dirname(p),m[1]));assert(paths.has(d),p+" missing dependency "+d);return d;}))];
}
const seen=new Set();
function visit(p){if(seen.has(p))return;seen.add(p);if(!output.has(p))put(p,read(p));for(const d of dependencies(p,output.get(p)))visit(d);}
visit(ui);
assert(seen.has(authority)&&seen.has(backup)&&seen.has("app/native-recovery-review.mjs")&&seen.has("app/routine-record-review.mjs"));
// Conditioning app-state imports its pure timer math for validation. This is
// not a UI controller, clock, lock or persistence adapter. Preserve native math.
const excluded=[...output.keys()].filter(p=>/worker|timer|shell|pistol-action-recovery|routine-transaction|migration\.html|empty-records|seedNativeRestored/i.test(p)&&p!=="guides/conditioning/timer.mjs");
assert.deepEqual(excluded,[],"Unexpected executable controller dependencies");
const timer=output.get("guides/conditioning/timer.mjs");
assert(timer&&timer.includes("Pure phase timer")&&!/\b(?:indexedDB|localStorage|sessionStorage|navigator|document|setInterval|setTimeout|fetch)\b/.test(timer),"Pure timer dependency only");
const legacyRefs=[];
for(const e of parent.entries){
 if(!/\.(?:html|m?js|json|webmanifest)$/.test(e.path))continue;
 const s=read(e.path),patterns={loopback:/127\.0\.0\.1/g,rehearsalPath:/app-rehearsal/g,rehearsalNamespace:/bfit-local-public-rehearsal/g,fictional:/fictional/gi};
 const counts=Object.fromEntries(Object.entries(patterns).map(([k,re])=>[k,[...s.matchAll(re)].length]));
 if(Object.values(counts).some(Boolean))legacyRefs.push({path:e.path,sha256:e.sha256,counts,disposition:output.has(e.path)?"retained-review-dependency; inspect exact remaining references":"excluded-from-recovery-only-surface; retained-in-private-parent"});
}
assert.equal(legacyRefs.length,16);
for(const [p,s] of output){const target=join(pub,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,s,{flag:"wx"});if(/\.m?js$/.test(p))execFileSync(process.execPath,["--check",target],{stdio:"ignore"});}
const entries=[...output].sort(([a],[z])=>a.localeCompare(z)).map(([path,s])=>({path:"bfit/app/"+path,sha256:hash(s),bytes:Buffer.byteLength(s)}));
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","Permissions-Policy":"camera=(), microphone=(), geolocation=()"};
const config={scope:"review-only configuration proposal; not deployable by this workflow",origin:b.origin,basePath:b.basePath,assets:{directory:"assets",html_handling:"none",not_found_handling:"none"},headers,deploy:false,releaseAdmission:false};
writeFileSync(join(root,"host-config-review.json"),JSON.stringify(config,null,2)+"\n",{flag:"wx"});
const report={scope:"private file-review-only host surface; no active migration",parentSeal:pinned,entries,assetBytes:entries.reduce((n,e)=>n+e.bytes,0),configSha256:hash(readFileSync(join(root,"host-config-review.json"))),edits,legacyRefs,deploy:false,releaseAdmission:false,trainingAuthorized:false,restoreAuthorized:false,productionWrites:false};
writeFileSync(join(root,"review-inventory.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({files:entries.length,bytes:report.assetBytes,excludedParentFiles:parent.entries.length-output.size,diagnosticReferenceFiles:legacyRefs.length,retainedDiagnosticReferenceFiles:legacyRefs.filter(x=>output.has(x.path)).length,inventorySha256:hash(readFileSync(join(root,"review-inventory.json"))),deploy:false}));
console.log(JSON.stringify({diagnosticReferenceReview:legacyRefs}));
