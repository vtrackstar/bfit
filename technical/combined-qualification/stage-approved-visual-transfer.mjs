// Stage only reviewed visual fragments, never replace a native page wholesale.
// Outputs are isolated transfer evidence, not an installable candidate or release.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {dirname,join} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const plan=JSON.parse(readFileSync(new URL("./approved-visual-source-map.json",import.meta.url)));
const parent="combined-mobile-candidate",dir=parent+"/candidate",out="combined-visual-transfer-draft";
const hash=b=>createHash("sha256").update(b).digest("hex");
const git=(root,...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("visual-source","rev-parse","HEAD"),plan.approvedCommit);
assert.equal(git("main-source","rev-parse","HEAD"),"d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca");
assert(!existsSync(out));
const raw=readFileSync(dir+"/app/package-inventory.json"),review=JSON.parse(readFileSync(parent+"/review.json"));
assert.equal(hash(raw),review.candidateSeal);assert.equal(review.releaseAdmission,false);
const map=new Map(JSON.parse(raw).entries.map(e=>[e.path,e]));
const readingPrefix="offline/releases/app-reading-3/",readingParent="combined-mobile-candidate/reading-successor-parent";
const readingParentMeta=JSON.parse(readFileSync(readingParent+".json"));
assert.equal(readingParentMeta.nextId,"app-reading-3");
function originalTarget(target){
 if(target.startsWith(readingPrefix)){
  const rel=target.slice(readingPrefix.length),e=readingParentMeta.files[rel];assert(e,target);
  const b=readFileSync(join(readingParent,rel));assert.equal(b.length,e.bytes,target);assert.equal(hash(b),e.sha256,target);return {entry:e,bytes:b};
 }
 const e=map.get(target);assert(e,target);const b=readFileSync(join(dir,target));assert.equal(b.length,e.bytes,target);assert.equal(hash(b),e.sha256,target);return {entry:e,bytes:b};
}
const oldPins={
 "milestones/first-push-up/index.html":"dc8ed026b9191034f28d6eaa20ffa62e96c96071",
 "milestones/first-pull-up/index.html":"782eed8f2415d09ad2e2a54d98227e1733bc9561",
 "milestones/first-pistol-squat/guide-preview.js":"2b8e305251c4e87698cc955b1baa0b2d66a10074",
 "guides/mobility/example-week.html":"737968b67db47b0b067d5c2bdce1975881dbcabd",
 "guides/foundation/example-week.html":"eed8dce2cc64843df729cff643782884edee59c5",
 "guides/50-plus/example-week.html":"e5ed672531f45b0f263d78c1dafc92c52fe4ab8c",
 "guides/50-plus/index.html":"7bbc1fd6533a63af267d34be9c5ef007426a7aa3"
};
function unique(s,a,label){assert(a&&s.split(a).length===2,"Exact visual anchor requires review: "+label);return s.indexOf(a);}
function fragment(s,selector){
 const {kind,name}=selector;
 if(kind==="function"){
  const prefix="function "+name+"(";
  const lines=s.split("\n").filter(l=>l.includes(prefix));
  if(lines.length===0)return null;
  assert.equal(lines.length,1,name);
  // The original teaching functions are single-line declarations. Retain
  // existing indentation, not surrounding native code.
  const line=lines[0].slice(lines[0].indexOf(prefix));
  assert(line.endsWith("}")||line.trimEnd().endsWith("}"),name);
  return line.trimEnd();
 }
 const re=kind==="figure"?/<figure\b[^>]*>[\s\S]*?<\/figure>/g:/<svg\b[^>]*>[\s\S]*?<\/svg>/g;
 const marker=kind==="figure"?'data-bfit-visual="'+name+'"':'aria-labelledby="'+name+'"';
 const matches=[...s.matchAll(re)].map(m=>m[0]).filter(t=>t.slice(0,t.indexOf(">")).includes(marker));
 assert(matches.length<=1,name);
 if(!matches.length)return null;
 if(kind==="svg-label"){
  const at=unique(s,matches[0],name),tail=s.slice(at+matches[0].length);
  const cap=tail.match(/^<figcaption>[\s\S]*?<\/figcaption>/);
  assert(cap,"Bone explanatory caption must accompany diagram");
  return matches[0]+cap[0];
 }
 return matches[0];
}
const stages=new Map(),placements=[];
for(const source of plan.sources){
 const approved=readFileSync(join("visual-source",source.path),"utf8"),old=readFileSync(join("main-source",source.path),"utf8");
 assert.equal(git("visual-source","hash-object",source.path),source.blob);
 assert.equal(git("main-source","hash-object",source.path),oldPins[source.path]);
 for(const target of source.targets){
  const {entry:e,bytes:original}=originalTarget(target);
  let s=stages.get(target)?.next??original.toString("utf8");
  const initial=s,operations=[];
  function replace(a,b,label){unique(s,a,label);s=s.replace(a,()=>b);operations.push([a,b]);}
  for(const selector of source.selectors){
   const next=fragment(approved,selector),prior=fragment(old,selector),observed=fragment(s,selector);
   assert(next,"Missing approved fragment "+selector.name);
   if(observed===next){placements.push({target,name:selector.name,status:"already-exact",sha256:hash(next)});continue;}
   const acceptedStageHash=selector.acceptedExistingStageSha256||selector.acceptedExistingSha256;
   if(acceptedStageHash&&observed&&hash(Buffer.from(observed))===acceptedStageHash){
    placements.push({target,name:selector.name,status:"accepted-existing",sha256:hash(observed),approvedSha256:hash(next)});continue;
   }
   if(prior){
    // No acceptance of changed figure semantics without separate review.
    assert.equal(observed,prior,"Existing visual source drift: "+target+" "+selector.name);
    replace(prior,next,target+" "+selector.name);
   }else if(selector.kind==="function"){
    assert.equal(selector.name,"supportedSquatFigure");
    assert.equal(observed,null);
    // Insert only the reviewed helper and the exact education-only call.
    // All training and safety functions remain unmodified.
    const anchor='function education(id){if(id==="learn"){';
    unique(approved,anchor,"approved pistol education");
    replace(anchor,next+"\n"+anchor,target+" pistol helper");
    const call='));safetyCard(root);actions(root,link("Next: What You Need to Work On"';
    const approvedCall='),supportedSquatFigure());safetyCard(root);actions(root,link("Next: What You Need to Work On"';
    unique(approved,approvedCall,"approved pistol figure call");
    replace(call,approvedCall,target+" pistol figure call");
   }else{
    assert.equal(selector.kind,"figure");assert.equal(observed,null);
    const i=unique(approved,next,selector.name);
    // The approved source adds a figure between existing teaching blocks.
    // Choose the exact 100 characters before and after; the old pinned
    // source must prove this is an insertion, not a prose replacement.
    const before=approved.slice(i-100,i),after=approved.slice(i+next.length,i+next.length+100);
    const anchor=before+after;
    unique(old,anchor,selector.name+" original insertion");
    replace(anchor,before+next+after,target+" "+selector.name);
   }
   assert.equal(fragment(s,selector),next,"Exact approved fragment readback");
   placements.push({target,name:selector.name,status:"staged-exact",sha256:hash(next)});
  }
  // Reversibility proof: outside the explicit reviewed edits every byte
  // remains equal to the source candidate, not merely equivalent HTML.
  let reversed=s;
  for(const [a,b] of operations.reverse()){unique(reversed,b,target+" inverse");reversed=reversed.replace(b,()=>a);}
  assert.equal(reversed,initial,target+" inverse byte check");
  stages.set(target,{original,next:s,originalSha:e.sha256,reading:target.startsWith("offline/")});
 }
}
assert.equal(placements.length,14);
assert.equal(stages.size,10);
assert.equal([...stages.values()].filter(x=>x.reading).length,3);
for(const [target,record] of stages){
 const dest=join(out,"files",target);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,record.next,{flag:"wx"});
 if(target.endsWith(".js"))execFileSync(process.execPath,["--check",dest],{stdio:"inherit"});
 assert.equal(hash(originalTarget(target).bytes),record.originalSha,"Parent unchanged");
}
const report={scope:"isolated visual transfer fragments only; not an installable or publishable package",sourceCommit:plan.approvedCommit,parentSeal:review.candidateSeal,placements,files:[...stages].map(([path,v])=>({path,oldSha256:v.originalSha,newSha256:hash(v.next),oldBytes:v.original.length,newBytes:Buffer.byteLength(v.next),reading:v.reading})),releaseAdmission:false,deploy:false,readingReleaseRebuildRequired:true,trainingCohortRebuildRequired:true};
writeFileSync(out+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
assert.equal(hash(readFileSync(dir+"/app/package-inventory.json")),review.candidateSeal);
console.log(JSON.stringify({audit:"approved-visual-fragments-staged",placements:placements.length,files:stages.size,readingCopies:3,exactApprovedFragments:true,inverseBytePreservation:true,parentUnchanged:true,releaseAdmission:false}));
