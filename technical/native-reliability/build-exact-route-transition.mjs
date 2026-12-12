// Isolated exact-URL overlay, not a deployment. Current website tree stays untouched.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const root="website-route-transition-rehearsal",pin="d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca";
assert(!existsSync(root));assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:"main-source",encoding:"utf8"}).trim(),pin);
const names=[["first-push-up","Your First Push-Up"],["first-pull-up","Your First Pull-Up"],["first-pistol-squat","Your First Pistol Squat"],["first-5k","Your First 5K"]];
const entries=[];
const sha=b=>createHash("sha256").update(b).digest("hex");
for(const [slug,title] of names){
 const path="milestones/"+slug+"/index.html",target="/bfit/app-rehearsal/"+path;
 assert(existsSync("main-source/"+path));assert(existsSync("production-controller-rehearsal/"+path));
 const original=readFileSync("main-source/"+path);
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | BFit</title></head><body><main><h1>'+title+'</h1><p>Open the shared BFit training guide. Keep your original browser data.</p><p><a href="'+target+'">Open shared training</a></p><p><a href="/bfit/app-rehearsal/app/migration.html">Review existing training records</a></p><p><a href="/bfit/">Back to Training Hub</a></p></main></body></html>';
 mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),html);
 entries.push({path,aliases:["/bfit/"+path,"/bfit/milestones/"+slug+"/"],canonical:target,sourceSha256:sha(original),replacementSha256:sha(html)});
}
writeFileSync(join(root,"transition.json"),JSON.stringify({source:pin,entries,scope:"exact former URLs in intercepted private HTTPS rehearsal",legacySafetyWritersRetired:false,oldTabsExcluded:false,deploy:false},null,2));
console.log(JSON.stringify({routes:entries.length,aliases:entries.reduce((n,x)=>n+x.aliases.length,0),deploy:false}));
