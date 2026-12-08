// Adversarial private package integrity regression. Mutates only disposable copies.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,mkdtempSync,rmSync,symlinkSync,mkdirSync,renameSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {createHash} from "node:crypto";
import {inspectHostReview} from "./host-bound-package-integrity.mjs";
const original=resolve("host-bound-production-review"),intake=resolve("production-transition-intake.json"),expected="5216b4d77be979de203814fa791cd7b7a63bdd22399c7dc3428628cc4e569862";
const hash=x=>createHash("sha256").update(x).digest("hex");
const check=(r,why)=>{assert.equal(r.status,"blocked",why);assert.equal(r.releaseAdmission,false);assert.equal(r.deploy,false);assert.equal(r.productionWrites,false);checks+=4;};
const base=inspectHostReview(original,intake,expected);assert.equal(base.status,"integrity-reviewed",JSON.stringify(base));assert.equal(base.files,112);assert.equal(base.routes,23);assert.equal(base.aliases,39);assert.equal(base.releaseAdmission,false);let checks=5;
const temp=mkdtempSync(join(tmpdir(),"bfit-review-integrity-"));
function scenario(name,mutate,seal=expected){
 const root=join(temp,name);cpSync(original,root,{recursive:true,errorOnExist:true});const handoff=join(temp,name+".json");cpSync(intake,handoff);
 mutate(root,handoff);check(inspectHostReview(root,handoff,seal),name);
}
function edit(path,fn){const a=JSON.parse(readFileSync(path,"utf8"));fn(a);writeFileSync(path,JSON.stringify(a,null,2)+"\n");}
const app=root=>join(root,"candidate"),manifest=root=>join(app(root),"app/package-inventory.json"),report=root=>join(root,"integration-review.json"),config=root=>join(root,"host-config-review.json");
try{
 check(inspectHostReview(original,intake,"0".repeat(64)),"wrong reviewed seal");
 check(inspectHostReview(original,intake,null),"missing reviewed seal");
 scenario("extra-public-file",r=>writeFileSync(join(app(r),"unreviewed.html"),"unexpected"));
 scenario("extra-root-config",r=>writeFileSync(join(r,"wrangler.jsonc"),"{}"));
 scenario("asset-mutated",r=>writeFileSync(join(app(r),"destination-record-review.html"),"changed"));
 scenario("asset-missing",r=>rmSync(join(app(r),"destination-record-review.mjs")));
 scenario("asset-symlink",r=>{const p=join(app(r),"destination-record-review.html");rmSync(p);symlinkSync(join(original,"candidate/destination-record-review.html"),p);});
 scenario("symlink-directory",r=>symlinkSync(join(original,"candidate/app"),join(app(r),"unreviewed")));
 scenario("manifest-release-flag",r=>edit(manifest(r),x=>x.releaseAdmission=true));
 scenario("manifest-path-traversal",r=>edit(manifest(r),x=>x.entries[0].path="../unsafe"));
 scenario("duplicate-inventory-entry",r=>edit(manifest(r),x=>x.entries.push(x.entries[0])));
 scenario("host-substitution",r=>edit(config(r),x=>x.origin="https://unreviewed.invalid"));
 scenario("caching-change",r=>edit(config(r),x=>x.headers["Cache-Control"]="public, max-age=3600"));
 scenario("deployment-enabled",r=>edit(report(r),x=>x.deploy=true));
 scenario("training-enabled",r=>edit(report(r),x=>x.trainingAuthorized=true));
 scenario("offline-enabled",r=>edit(report(r),x=>x.offlineAuthorized=true));
 scenario("route-tamper",(r,h)=>edit(h,x=>x.routes[0].proposedDestination="https://unreviewed.invalid"));
 scenario("forged-route-binding",(r,h)=>{edit(h,x=>x.routes[0].proposedDestination="https://unreviewed.invalid");edit(report(r),x=>x.routeIntakeSha256=hash(readFileSync(h)));});
 scenario("forged-config-binding",r=>{edit(config(r),x=>x.preview_urls=true);edit(report(r),x=>x.configSha256=hash(readFileSync(config(r))));});
 scenario("fixture-extra",r=>writeFileSync(join(app(r),"synthetic-restoration-transaction.mjs"),"export const fake=1;"));
 scenario("wrong-source-seal",r=>edit(report(r),x=>x.sourceSeal="0".repeat(64)));
 assert.deepEqual(inspectHostReview(original,intake,expected),base,"original review unchanged");
 checks++;
 console.log(JSON.stringify({checks,scenarios:22,files:base.files,bytes:base.bytes,seal:expected,scope:"exact sealed private review integrity; not independent signature, rollback or live deployment qualification",deploy:false,releaseAdmission:false}));
}finally{rmSync(temp,{recursive:true,force:true});}
