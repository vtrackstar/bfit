// Prepare exact Cloudflare asset layout in private review directory. No deploy command.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,lstatSync,copyFileSync} from "node:fs";
import {join,dirname,relative} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {proposedBoundary as b} from "../app-integration/production-authority-intake.mjs";
const final=process.env.BFIT_FINAL_CANDIDATE==="1",parent=final?"beta-conflict-stop-overlay":"installable-beta-candidate",source=parent+"/candidate",root="cloudflare-beta-handoff",publicDir=root+"/assets",manifest="app/package-inventory.json",prefix=b.basePath.slice(1),hash=x=>createHash("sha256").update(x).digest("hex");
const expected=final?"3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee":"4471e7394815384a84f1f5029c04271f7df7b8ef3b05909b5bb7b195a2513a11";
assert(!existsSync(root));const raw=readFileSync(source+"/"+manifest),inventory=JSON.parse(raw),review=JSON.parse(readFileSync(parent+"/review.json","utf8"));
assert.equal(hash(raw),expected);assert.equal(review.candidateSeal,expected);assert.equal(review.origin,b.origin);assert.equal(review.basePath,b.basePath);
assert.equal(review.startUrl,b.basePath+"app/index.html");assert.equal(review.deploy,false);assert.equal(review.releaseAdmission,false);
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",source],{stdio:"inherit"});
mkdirSync(root);
const entries=[...inventory.entries,{path:manifest,bytes:raw.length,sha256:expected}].map(e=>{
 const p=prefix+e.path,dst=join(publicDir,p),src=join(source,e.path);mkdirSync(dirname(dst),{recursive:true});copyFileSync(src,dst);assert.equal(hash(readFileSync(dst)),e.sha256);return {...e,path:p};
});
const h=review.headers;
assert.equal(h["Cache-Control"],"no-store");assert.equal(h["X-Robots-Tag"],"noindex, nofollow");
assert(h["Content-Security-Policy"].includes("worker-src 'self'")&&h["Content-Security-Policy"].includes("manifest-src 'self'"));
const lines=Object.entries(h).map(([k,v])=>{assert(!/[\r\n]/.test(k+v));return "  "+k+": "+v;}).join("\n");
const headers=b.basePath+"*\n"+lines+"\n\n"+b.basePath+"install-worker.js\n  Service-Worker-Allowed: "+b.basePath+"\n";
writeFileSync(publicDir+"/_headers",headers,{flag:"wx"});
// Stored OUTSIDE assets and intentionally not named wrangler.jsonc. The
// reviewed configuration can become active only through explicit release gate.
const config={name:"bfit-app",compatibility_date:"2026-12-08",workers_dev:true,preview_urls:false,assets:{directory:"./assets",html_handling:"none",not_found_handling:"none"}};
writeFileSync(root+"/wrangler-config-review.json",JSON.stringify(config,null,2)+"\n",{flag:"wx"});
const walk=(d)=>readdirSync(d).flatMap(n=>{const p=join(d,n),s=lstatSync(p);assert(!s.isSymbolicLink());return s.isDirectory()?walk(p):[relative(publicDir,p)];});
assert.deepEqual(walk(publicDir).sort(),[...entries.map(e=>e.path),"_headers"].sort());
const report={scope:"private Cloudflare layout and readback contract; never deploy this review without separate release approval",candidateSeal:expected,origin:b.origin,basePath:b.basePath,entry:review.startUrl,entries,headers:h,workerScope:b.basePath,headersFileSha256:hash(headers),configSha256:hash(readFileSync(root+"/wrangler-config-review.json")),forbiddenPaths:["/","/bfit/app/","/bfit/app/probe.html","/bfit/app/offline/pilot.html","/bfit/app/app/migration.html","/bfit/app/app/coaching.html","/_headers","/wrangler-config-review.json"],releaseAdmission:false,deploy:false};
writeFileSync(root+"/host-readback-contract.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),contractSeal:hash(readFileSync(root+"/host-readback-contract.json")),candidateSeal:expected,deploy:false}));
