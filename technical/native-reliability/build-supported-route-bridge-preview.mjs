// Isolated supported training route bridge. No publication, restore or authority admission.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,readdirSync,lstatSync} from "node:fs";
import {dirname,join} from "node:path";
import {createHash} from "node:crypto";
const root="supported-route-bridge-preview",sourceRoot="main-source";
const inventory=JSON.parse(readFileSync("supported-route-bridge-inventory.json","utf8"));
const sha=b=>createHash("sha256").update(b).digest("hex");
const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const titles={"first-push-up":"Your First Push-Up","first-pull-up":"Your First Pull-Up","first-pistol-squat":"Your First Pistol Squat","first-5k":"Your First 5K","build-glutes":"Build Your Glutes","build-mobility":"Build Your Mobility","build-conditioning":"Build Your Conditioning","keep-moving":"Keep Moving 50+","weekend-warrior":"Weekend Warrior"};
const expectedReview="/bfit/record-review/index.html";
assert.equal(inventory.source,"d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca");
assert.equal(inventory.routes.length,19);assert.equal(inventory.deploy,false);
mkdirSync(root);
const manifest=[];
const put=(path,raw)=>{const out=join(root,path);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,raw,{flag:"wx"});};
for(const entry of inventory.routes){
 const original=readFileSync(join(sourceRoot,entry.path));assert.equal(sha(original),entry.sourceSha256,entry.path);
 const anchors=[...new Set([...original.toString("utf8").matchAll(/\b(?:id|name)\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1]))].sort();
 if(entry.kind==="education-safety"){
  manifest.push({path:entry.path,aliases:entry.aliases,sourceSha256:entry.sourceSha256,staticAnchorCandidates:anchors,disposition:"education-content-and-safety-dependency-review-required",rendered:false,trainingAuthorized:false});continue;
 }
 assert.equal(entry.kind,"training-entry");assert(titles[entry.id],entry.id);
 const title=esc(titles[entry.id]);
 // Do not replay historical form handlers, timer scripts, inline JS, or silently
 // redirect away from the origin that actually owns the legacy browser storage.
 const page='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+title+' | BFit private transition test</title><style>body{font:1rem/1.55 system-ui,sans-serif;background:Canvas;color:CanvasText;margin:0}main{max-width:38rem;padding:1rem;margin:auto;overflow-wrap:anywhere}a{display:inline-flex;align-items:center;min-height:44px}a:focus-visible{outline:3px solid currentColor;outline-offset:3px}</style></head><body><main><p>BFit Training · private transition test</p><h1>'+title+'</h1><p>Before moving training, check the records saved in this browser. Keep your original records, including any existing training pauses.</p><p><a href="'+expectedReview+'">Review saved website records</a></p><p>This test does not activate training or replace the original guide. Keep your existing bookmark. A record check is not clearance to resume training.</p></main></body></html>\n';
 assert(!/<script|<form|<meta[^>]+http-equiv|\bon(?:click|load)=/i.test(page));
 put(entry.path,page);
 manifest.push({path:entry.path,aliases:entry.aliases,sourceSha256:entry.sourceSha256,previewSha256:sha(page),staticAnchorCandidates:anchors,disposition:"training-entry-preview-only",rendered:true,automaticRedirect:false,trainingAuthorized:false});
}
const uiFiles={"index.html":"legacy-source-review-ui.html","legacy-source-review-ui.mjs":"legacy-source-review-ui.mjs","legacy-export-review.mjs":"legacy-export-review.mjs"};
for(const [dest,source] of Object.entries(uiFiles))put("record-review/"+dest,readFileSync(new URL("./"+source,import.meta.url)));
assert.equal(manifest.filter(x=>x.rendered).length,12);
assert.equal(manifest.filter(x=>!x.rendered).length,7);
const aliases=new Set(manifest.flatMap(x=>x.aliases));assert.equal(aliases.size,31);
for(const entry of manifest){assert.equal(sha(readFileSync(join(sourceRoot,entry.path))),entry.sourceSha256);}
put("transition-manifest.json",JSON.stringify({version:1,source:inventory.source,origin:"https://legacy.bfit.invalid",routes:manifest,additionalDependencyReview:inventory.additional,staticAnchorsSemanticallyPreserved:false,educationTransitionComplete:false,oldTabsExcluded:false,trainingAuthorized:false,restoreAuthorized:false,deploy:false},null,2)+"\n");
function files(dir){return readdirSync(dir).flatMap(n=>{const p=join(dir,n);return lstatSync(p).isDirectory()?files(p):[p];});}
assert.equal(files(root).length,16);
console.log(JSON.stringify({trainingEntryPreviews:12,educationRoutesStillGated:7,aliases:31,sourceReviewFiles:3,sourceBytesChanged:0,anchorSemanticsVerified:false,deploy:false}));
