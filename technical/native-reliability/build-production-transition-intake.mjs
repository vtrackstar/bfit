// Integrate exact previously qualified route previews into a review-only host handoff manifest.
// This creates metadata only, never a deployable directory or live replacement.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {proposedBoundary,reviewProposedBoundary,matchesProposedPage} from "../app-integration/production-authority-intake.mjs";
const json=p=>JSON.parse(readFileSync(p,"utf8"));
const sha=p=>createHash("sha256").update(readFileSync(p)).digest("hex");
const inventory=json("supported-route-bridge-inventory.json");
const a=json("supported-route-bridge-preview/transition-manifest.json");
const b=json("education-transition-preview/education-transition-manifest.json");
const c=json("additional-legacy-entry-preview/additional-entry-manifest.json");
const bookmarks=json("training-bookmark-review.json");
const proposal=reviewProposedBoundary({...proposedBoundary});
assert.equal(proposal.status,"proposal-ready-for-owner-review");assert.equal(proposal.releaseAdmission,false);
for(const x of [a,b,c,bookmarks]){assert.equal(x.source,inventory.source);assert.equal(x.deploy,false);}
const rows=[];
function add(entry,kind,sourceHash,dir,preview,related=null){
 assert.equal(sha("main-source/"+entry.path),sourceHash,entry.path+" original");
 assert.equal(sha(dir+"/"+entry.path),preview,entry.path+" preview");
 const destinationPath=kind==="training-entry"?proposedBoundary.basePath+entry.path:null;
 if(destinationPath)assert(matchesProposedPage({origin:proposedBoundary.origin,pathname:destinationPath},true));
 rows.push({path:entry.path,aliases:entry.aliases,kind,sourceHash,previewHash:preview,proposedDestination:destinationPath?proposedBoundary.origin+destinationPath:null,relatedReading:related,disposition:"review-only; retain live route until qualified",originalPreserved:true,automaticRedirect:false});
}
for(const entry of inventory.routes){
 const r=a.routes.find(x=>x.path===entry.path);assert(r);assert.deepEqual(r.aliases,entry.aliases);
 if(entry.kind==="training-entry"){assert(r.rendered);add(entry,entry.kind,entry.sourceSha256,"supported-route-bridge-preview",r.previewSha256);}
 else{const e=b.routes.find(x=>x.path===entry.path);assert(e);add(entry,entry.kind,entry.sourceSha256,"education-transition-preview",e.previewSha256);}
}
for(const entry of c.routes){const r=inventory.additional.find(x=>x.path===entry.path);assert(r&&r.sha256===entry.originalSha256);assert(inventory.routes.some(x=>x.path===entry.current&&x.kind==="education-safety"));add(entry,"historic-entry",entry.originalSha256,"additional-legacy-entry-preview",entry.previewSha256,entry.current);}
assert.equal(rows.length,23);assert.equal(new Set(rows.map(x=>x.path)).size,23);
assert.equal(rows.flatMap(x=>x.aliases).length,39);assert.equal(new Set(rows.flatMap(x=>x.aliases)).size,39);
assert.equal(rows.filter(x=>x.proposedDestination).length,12);
assert.equal(rows.filter(x=>x.kind==="education-safety").length,7);
assert.equal(rows.filter(x=>x.kind==="historic-entry").length,4);
assert.equal(bookmarks.semanticEquivalenceProven,false);
const report={version:1,source:inventory.source,sourceSeal:proposedBoundary.sourceSeal,proposedBoundary:{...proposedBoundary},routes:rows,trainingBookmarkCandidates:bookmarks.routes.reduce((n,r)=>n+r.fragments.length,0),historicUnmappedIdentifiers:c.routes.reduce((n,r)=>n+r.unmappedStaticIdentifiers.length,0),reviewEvidence:{routePreviewManifest:sha("supported-route-bridge-preview/transition-manifest.json"),educationPreviewManifest:sha("education-transition-preview/education-transition-manifest.json"),additionalPreviewManifest:sha("additional-legacy-entry-preview/additional-entry-manifest.json"),bookmarkReview:sha("training-bookmark-review.json")},scope:"private integration intake, not deployable",sourceChanges:0,productionWrites:false,legacyWriterExclusionProven:false,restoreAuthorized:false,trainingAuthorized:false,releaseAdmission:false,deploy:false};
writeFileSync("production-transition-intake.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({routes:rows.length,aliases:39,proposedTrainingDestinations:12,education:7,historic:4,trainingBookmarkCandidates:report.trainingBookmarkCandidates,historicUnmappedIdentifiers:report.historicUnmappedIdentifiers,sourceChanges:0,deploy:false}));
