// Build a private portable review closure from the exact qualified guest release.
// Only the browser-specific origin guard is adapted; no training math changes.
// No deployment, credentials, network access, or user data in the output.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,lstatSync} from "node:fs";
import {join,dirname,posix} from "node:path";
import {createHash} from "node:crypto";
const root="combined-guest-release2-source",out=join(process.env.RUNNER_TEMP,"bfit-portable-native-review");
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP);
const seal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564";
const hash=b=>createHash("sha256").update(b).digest("hex");
function read(p){const f=join(root,p),s=lstatSync(f);assert(s.isFile()&&!s.isSymbolicLink()&&s.size<=8000000);return readFileSync(f);}
const raw=read("app/package-inventory.json");assert.equal(hash(raw),seal);
const entries=JSON.parse(raw).entries;assert.equal(entries.length,95);
const manifest=new Map(),closure=new Map(),edits=[];
for(const e of entries){assert(typeof e.path==="string"&&e.path.split("/").every(s=>s&&s!=="."&&s!=="..")&&!e.path.includes("\\")&&!e.path.includes(":")&&!manifest.has(e.path));manifest.set(e.path,e);const b=read(e.path);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);}
function visit(p){
 if(closure.has(p))return;
 assert(manifest.has(p)&&/\.(?:m?js)$/.test(p),"unqualified dependency "+p);
 let s=read(p).toString("utf8");
 if(p==="app/native-recovery-review.mjs"){
  // This private module is not exposed as a browser asset or a route. Its
  // caller still has to independently verify the live account and session.
  // Adapt only the exact browser host guard; never edit the native validators.
  // The published fresh-beta package derives from the integrated candidate,
  // not necessarily the separate file-review-only build. Match either exact
  // generated guard form, only within the hash-verified source module.
  const guards=[
   /^\s*if\(location\.origin!=="https:\/\/bfit-app\.trainwithbfit\.workers\.dev"\|\|location\.pathname!=="\/bfit\/app\/destination-record-review\.html"\|\|globalThis\.isSecureContext!==true\)throw Error\("Private host-bound file review only"\);\s*$/gm,
   /^\s*if\(!\(globalThis\.isSecureContext===true&&location\.origin==="https:\/\/bfit-app\.trainwithbfit\.workers\.dev"&&location\.pathname\.startsWith\("\/bfit\/app\/"\)&&!\/\[\\\\%\]\/\.test\(location\.pathname\)\)\)throw Error\("Local diagnostic only"\);\s*$/gm
  ];
  const matches=guards.flatMap(g=>[...s.matchAll(g)]);
  if(matches.length!==1){
   // Sanitized source-code diagnostics only, from a public sealed JS module.
   // Never log training records, request headers or tokens.
   console.error(JSON.stringify({audit:"portable-native-guard-mismatch",lines:s.split("\n").filter(l=>/throw Error\("(?:Private host-bound file review only|Local diagnostic only)"\)/.test(l)).map(l=>l.trim().slice(0,400))}));
   throw Error("Unrecognized sealed native browser guard");
  }
  s=s.replace(matches[0][0],'\n if(!(typeof Deno!=="undefined" && typeof Deno.serve==="function") && !(typeof process!=="undefined" && process.env.CI==="true" && process.env.BFIT_SERVER_NATIVE_REVIEW==="1"))throw Error("Private server review only");\n');
  edits.push({path:p,sourceSha256:manifest.get(p).sha256,outputSha256:hash(s)});
 }
 closure.set(p,s);
 const deps=[...s.matchAll(/^\s*import\s+(?:[^\n;]*?\sfrom\s*)?["']([^"']+)["']/gm),...s.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),...s.matchAll(/^\s*export\s+[^\n;]+?\sfrom\s*["']([^"']+)["']/gm)];
 for(const m of deps){assert(m[1].startsWith("."),"external dependency");visit(posix.normalize(posix.join(posix.dirname(p),m[1])));}
}
visit("app/native-recovery-review.mjs");visit("app/routine-record-review.mjs");
assert.equal(edits.length,1);
assert(closure.has("runtime/common-transaction.fixture.mjs"));
for(const p of closure.keys())assert(!/worker|shell|routine-transaction|pistol-action-recovery|5k-page-lock/i.test(p),"unexpected controller "+p);
mkdirSync(out,{recursive:false});
for(const [p,s] of closure){const dest=join(out,p);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,s,{flag:"wx"});}
writeFileSync(join(out,"package.json"),'{"type":"module"}',{flag:"wx"});
for(const p of ["connected-native-family-report.mjs","connected-family-coverage.mjs"])writeFileSync(join(out,p),readFileSync(join("technical/app-integration",p)),{flag:"wx"});
writeFileSync(join(out,"review.mjs"),readFileSync("technical/provider-sandbox/portable-native-review.mjs"),{flag:"wx"});
const paths=[...closure.keys(),"package.json","connected-native-family-report.mjs","connected-family-coverage.mjs","review.mjs"].sort();
const inventory=paths.map(path=>{const b=readFileSync(join(out,path));return {path,bytes:b.length,sha256:hash(b)};});
writeFileSync(join(out,"review-inventory.json"),JSON.stringify({seal,edits,entries:inventory,releaseAdmission:false,uploadAuthorized:false},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({audit:"portable-native-review-closure",modules:closure.size,sourceSeal:seal,edits:edits.length,bytes:inventory.reduce((n,e)=>n+e.bytes,0),deploy:false}));
