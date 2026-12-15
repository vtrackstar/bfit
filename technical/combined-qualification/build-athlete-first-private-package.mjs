// PRIVATE ONLY. Construct a reviewable offline-cohort candidate from exact released bytes.
// No upload, provider writes, admission, migration or new routes/records.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from "node:fs";
import {dirname,join} from "node:path";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
import {athleteFirstShell,athleteFirstIndex,athleteFirstDashboard,athleteFirstNativeCSS,athleteFirstNativeRunner,athleteNativeDetailCSS,athleteNativeOtherCSS,athleteFirstCleanGuestAuthority,athleteFirstNutritionRefs} from "./athlete-first-shell-candidate.mjs";
const root=process.argv[2];assert(root?.includes("bfit-private-integration-"));assert.equal(process.env.CI,"true");
const out="artifacts/athlete-first-package",dest=join(out,"candidate");assert(!existsSync(dest));
const inv="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
const raw=read(join(root,inv)),parentSeal=hash(raw),old=JSON.parse(raw);
assert.equal(parentSeal,"dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054");
assert.equal(old.releaseAdmission,false);assert.equal(old.entries.length,176);
const files=new Map(old.entries.map(e=>{const b=read(join(root,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b];}));
assert.equal(files.size,176);
const worker=files.get("install-worker.js").toString(),first=worker.split("\n")[0];
assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
const parent=JSON.parse(first.slice("const COHORT=".length,-1));
assert.equal(parent.id,"c05e0e6c1ce59576f7fd654fe233a5f9b1ce9a2f07899ec0c5687d290efcf43d");
assert.equal(parent.entries.length,121);assert.equal(hash(JSON.stringify(parent.entries)),parent.id);
const paths=parent.entries.map(e=>e.path);
for(const e of parent.entries){const b=files.get(e.path);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);}
const edits={
 "app/index.html":athleteFirstIndex,
 "app/shell.mjs":athleteFirstShell,
 "app/training-dashboard.mjs":athleteFirstDashboard,
 "shared/focused-workout.css":s=>athleteFirstNativeCSS(s)+athleteNativeDetailCSS+athleteNativeOtherCSS,
 "shared/focused-workout.mjs":athleteFirstNativeRunner,
 "runtime/common-transaction.fixture.mjs":athleteFirstCleanGuestAuthority,\n "nutrition/full-session-preview.mjs":athleteFirstNutritionRefs
};
for(const [p,fn] of Object.entries(edits)){assert(paths.includes(p));const before=files.get(p).toString(),after=fn(before);assert.notEqual(before,after);files.set(p,Buffer.from(after));}
const entries=()=>[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
const pre=Buffer.from(JSON.stringify({releaseAdmission:false,entries:entries()})),preSeal=hash(pre);
const cohort=buildMobileCohort({inventory:pre,inventorySha256:preSeal,review:{inventorySha256:preSeal,releaseAdmission:false,paths},readBytes:p=>files.get(p)});
assert.equal(cohort.entries.length,121);assert.deepEqual(cohort.entries.map(e=>e.path).sort(),[...paths].sort());assert.notEqual(cohort.id,parent.id);
assert(!paths.includes("install-worker.js")&&!paths.includes("install/download-info.json"));
files.set("install-worker.js",Buffer.from("const COHORT="+JSON.stringify({id:cohort.id,entries:cohort.entries})+";"+worker.slice(first.length)));
files.set("install/download-info.json",Buffer.from(JSON.stringify({files:121,bytes:cohort.bytes,releaseAdmission:false})));
const final=entries(),changed=final.filter(e=>e.sha256!==old.entries.find(o=>o.path===e.path).sha256);
assert.deepEqual(changed.map(e=>e.path).sort(),[...Object.keys(edits),"install-worker.js","install/download-info.json"].sort());
const stats={files:176,bytes:final.reduce((n,e)=>n+e.bytes,0)},next=Buffer.from(JSON.stringify({...old,stats,entries:final},null,2));
const review={kind:"private-visual-candidate",parentSeal,candidateSeal:hash(next),parentCohort:parent.id,cohort,stats,changed,origin:"https://bfit-app.trainwithbfit.workers.dev",basePath:"/bfit/app/",releaseAdmission:false,deploy:false,accountSync:false,booksIncluded:false};
for(const [p,b] of files){const path=join(dest,p);mkdirSync(dirname(path),{recursive:true});write(path,b);}
write(join(dest,inv),next);write(join(out,"review.json"),JSON.stringify(review,null,2)+"\n");
console.log("BFIT_ATHLETE_FIRST_PRIVATE_PACKAGE "+JSON.stringify({parentSeal,candidateSeal:review.candidateSeal,cohort:cohort.id,files:177,offlineFiles:121,bytes:cohort.bytes,changed:changed.map(e=>e.path),releaseAdmission:false,deploy:false}));
