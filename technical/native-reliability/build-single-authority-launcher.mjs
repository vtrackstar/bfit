// Optional narrower release candidate, NOT the integrated offline training app.
import assert from "node:assert/strict";
import {mkdirSync,existsSync,writeFileSync,readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const root="single-authority-launcher-preview",main="d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca";
assert(!existsSync(root));
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:"main-source",encoding:"utf8"}).trim(),main);
const entries=[
 ["Your First Push-Up","milestones/first-push-up/index.html","Build toward your first full push-up."],
 ["Your First Pull-Up","milestones/first-pull-up/index.html","Progress toward your first pull-up."],
 ["Your First Pistol Squat","milestones/first-pistol-squat/index.html","Build single-leg strength and control."],
 ["Your First 5K","milestones/first-5k/index.html","Work toward completing a 5K."]
];
for(const [,path] of entries)assert(existsSync("main-source/"+path));
const cards=entries.map(([name,path,description])=>'<li><a href="/bfit/'+path+'"><strong>'+name+'</strong><span>'+description+'</span></a></li>').join("");
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>BFit | Training</title><link rel="stylesheet" href="./style.css"></head><body><main><header><p class="brand">BFit Training</p><h1>Your training</h1><p>Choose a program to open the existing BFit training guide. Your progress remains in the browser where you started.</p></header><section aria-labelledby="training"><h2 id="training">Choose your training</h2><ul>'+cards+'</ul></section><section aria-labelledby="more"><h2 id="more">Explore BFit</h2><ul><li><a href="/bfit/">Training Hub</a></li><li><a href="https://bfittraining.tiiny.site/" rel="noreferrer">Personalized training and coaching</a></li><li><a href="/bfit/policies/privacy/">Privacy</a></li></ul></section><p class="note">Use your original browser for existing training records. This page does not create, copy, or sync records. Guide availability offline depends on the existing website.</p></main></body></html>';
const css='*{box-sizing:border-box}body{font:1rem/1.5 system-ui,sans-serif;margin:0;color:CanvasText;background:Canvas}main{max-width:42rem;margin:auto;padding:clamp(1rem,4vw,2rem)}h1{font-size:clamp(1.75rem,6vw,2.5rem);line-height:1.15;margin:.25em 0}h2{font-size:1.2rem}section{margin:2rem 0}.brand{font-weight:700}ul{list-style:none;padding:0;display:grid;gap:.65rem}a{color:inherit;display:block;border:1px solid GrayText;border-radius:12px;padding:1rem;min-height:48px;text-decoration:underline;text-underline-offset:3px}a strong,a span{display:block}a span{margin-top:.25rem;text-decoration:none}a:focus-visible{outline:3px solid #d4558a;outline-offset:3px}.note{font-size:.9rem}';
mkdirSync(root);
writeFileSync(root+"/index.html",html);writeFileSync(root+"/style.css",css);
const paths=["index.html","style.css"],inventory=paths.map(path=>{const b=readFileSync(root+"/"+path);return {path,bytes:b.length,sha256:createHash("sha256").update(b).digest("hex")}});
writeFileSync(root+"/candidate.json",JSON.stringify({scope:"navigation-only; existing website training remains sole writer",main,productionWrites:false,offlineTrainingClaim:false,releaseAdmission:false,requiresOwnerScopeApproval:true,deploy:false,entries:inventory},null,2));
console.log(JSON.stringify({scope:"optional single-authority launcher candidate",routes:entries.length,bytes:inventory.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false}));
