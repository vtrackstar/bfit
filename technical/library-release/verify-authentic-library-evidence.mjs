// Consume only the exact GitHub artifact, downloaded by the read-only workflow.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {PIN,verifyLibraryEvidence} from "./library-discovery-evidence.mjs";
const [archive,metadata,root]=process.argv.slice(2);
assert(archive&&metadata&&root&&process.argv.length===5);
assert.equal("sha256:"+createHash("sha256").update(readFileSync(archive)).digest("hex"),PIN.digest);
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const {run,artifact}=read(metadata);
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>{assert(!e.isSymbolicLink());const p=join(dir,e.name);return e.isDirectory()?walk(p):[p];});
const paths=walk(root);
const one=name=>{const hits=paths.filter(p=>p.endsWith("/"+name));assert.equal(hits.length,1,name);return read(hits[0]);};
const review=one("private-candidate-review.json");
const host=one("library-host-layout-review.json");
const browsers=["chromium","webkit"].flatMap(engine=>[false,true].map(upgrade=>{
 const report=one("private-app-browser-"+engine+(upgrade?"-upgrade":"")+"-report.json");
 assert.equal(report.browser,engine);assert.equal(report.upgrade,upgrade);
 assert.equal(report.candidateSeal,PIN.candidate);assert.equal(report.releaseAdmission,false);
 assert.deepEqual(report.errors,[]);assert(Array.isArray(report.checks)&&new Set(report.checks).size===report.checks.length);
 return {...report,checks:report.checks.length};
}));
const result=verifyLibraryEvidence({run,artifact,review,browsers,host});
console.log("BFIT_LIBRARY_AUTHENTIC_EVIDENCE_PASS "+JSON.stringify(result));
