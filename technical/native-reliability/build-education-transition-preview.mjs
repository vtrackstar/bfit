// Isolated education transition overlay. No publication or training admission.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const root="education-transition-preview",source="main-source";
const inventory=JSON.parse(readFileSync("supported-route-bridge-inventory.json","utf8"));
const sha=b=>createHash("sha256").update(b).digest("hex");
const pin=inventory.source;
assert.equal(pin,"d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca");
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:source,encoding:"utf8"}).trim(),pin);
assert.equal(inventory.deploy,false);
const routes=inventory.routes.filter(x=>x.kind==="education-safety");assert.equal(routes.length,7);
mkdirSync(root);
const put=(path,raw)=>{const dest=join(root,path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,raw,{flag:"wx"});};
const scripts=html=>[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const anchors=html=>[...html.matchAll(/\b(?:id|name)\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1]).sort();
const allowed=new Set(["../../exercise-library/glossary.js","../../shared/free-guide-book.js","../../shared/guide-navigation.js"]);
const retired=new Set(["../../shared/safety-ledger.js","../../shared/manual-safety.js","../../shared/free-guide-education.js"]);
const output=[];
for(const route of routes){
 const raw=readFileSync(join(source,route.path),"utf8");assert.equal(sha(raw),route.sourceSha256);
 const removed=[],kept=[];
 let html=raw.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(all,attrs,body)=>{
  const src=attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
  if(retired.has(src)){removed.push(src);return "";}
  if(src){assert(allowed.has(src),"Unexpected script: "+src);kept.push(src);return all;}
  assert.equal(route.path,"guides/foundation/example-week.html");assert(!/localStorage|sessionStorage|indexedDB|BFitSafetyLedger|BFitManualSafety|fetch\s*\(|serviceWorker|document\.cookie/.test(body));
  kept.push("inline-energy-estimate");return all;
 });
 assert.equal(removed.length,3);assert.equal(new Set(removed).size,3);
 // Replace only the existing fallback safety-control container contents.
 const safety=/<div id="manual-safety">[\s\S]*?<\/div>/g;
 assert.equal([...html.matchAll(safety)].length,1);
 html=html.replace(safety,'<div id="manual-safety"><p>Training is not available in this private reading test. Keep any existing training pause. You can continue reading.</p><p><a href="/bfit/record-review/index.html">Review saved website records</a></p></div>');
 assert(/<main\b[^>]*>/i.test(html));
 html=html.replace(/<main\b[^>]*>/i,m=>m+'<aside role="note" data-transition-reading-note style="padding:12px;border:1px solid currentColor"><strong>BFit private reading test.</strong> Examples are for reading only. Do not start or resume affected training. <a href="/bfit/record-review/index.html">Review saved website records</a></aside>');
 assert(/<html\b[^>]*>/i.test(html));
 html=html.replace(/<html\b[^>]*>/i,m=>m.slice(0,-1)+' data-example-safety="paused">');
 assert(!html.includes('src="../../shared/manual-safety.js"'));
 assert(!html.includes('src="../../shared/safety-ledger.js"'));
 assert(!html.includes('src="../../shared/free-guide-education.js"'));
 assert.deepEqual(anchors(html),anchors(raw),route.path+" static identifiers changed");
 assert.equal(scripts(html).length,scripts(raw).length-3);
 put(route.path,html);
 output.push({path:route.path,sourceSha256:route.sourceSha256,previewSha256:sha(html),removed,kept,staticIdentifierCount:anchors(raw).length,trainingAuthorized:false});
}
const deps={"shared/free-guide-book.js":"2e8ec9f7b607671b91f429a445f8d1520d522dc5","shared/guide-navigation.js":"87ac0a58c091b62f49e558962757194b93d5001e","exercise-library/glossary.js":"fab523c5a1e1731074a056c7d812571ce38d74cd"};
for(const [path,blob] of Object.entries(deps)){
 assert.equal(execFileSync("git",["hash-object",path],{cwd:source,encoding:"utf8"}).trim(),blob);
 let text=readFileSync(join(source,path),"utf8");
 if(path.endsWith("glossary.js")){
  const old="try{localStorage.setItem(key,enabled?'on':'off')}catch{}";
  assert.equal(text.split(old).length,2);
  text=text.replace(old,"/* reading preference remains in memory in private preview */");
 }
 assert(!/\b(?:localStorage|sessionStorage)\s*\.\s*(?:setItem|removeItem|clear)\s*\(/.test(text));
 put(path,text);
}
put("education-transition-manifest.json",JSON.stringify({source:pin,routes:output,scope:"private reading overlay only",physicalBrowserQualification:false,legacyWriterExclusionProven:false,trainingAuthorized:false,deploy:false},null,2)+"\n");
console.log(JSON.stringify({educationPreviews:output.length,staticIdentifierCandidates:output.reduce((n,r)=>n+r.staticIdentifierCount,0),removedSafetyScriptReferences:21,sourceChanges:0,deploy:false}));
