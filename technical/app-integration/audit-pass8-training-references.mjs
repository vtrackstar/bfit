// Pass 8 reference reconciliation, no writes to source or production.
import assert from "node:assert/strict";
import {sourcePins} from "../native-reliability/local-app-build-contract.mjs";
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {join} from "node:path";
const pin=sourcePins["main-source"],main="main-source",root="consolidated-app-audit";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:main,encoding:"utf8"}).trim(),pin);
const read=(dir,path)=>readFileSync(join(dir,path),"utf8");
const hash=s=>createHash("sha256").update(s).digest("hex");
const embedded=h=>JSON.parse(h.match(/<script\b[^>]*id=["']catalog["'][^>]*>([\s\S]*?)<\/script>/i)[1]);
const published=JSON.parse(read(main,"exercise-library/catalog.json")),source=embedded(read(main,"exercise-library/index.html")),candidate=embedded(read(root,"exercise-library/index.html"));
assert.deepEqual(source,published,"published and embedded catalogs differ");
assert.deepEqual(candidate,source,"assembled exercise content drift");
const ids=new Set(source.entries.map(e=>e.id));
assert.equal(ids.size,source.entries.length,"duplicate exercise identifiers");
assert([...ids].every(id=>/^BFIT-\d{5}$/.test(id)));
const glossary=read(main,"exercise-library/glossary.js");
assert.equal(read(root,"exercise-library/glossary.js"),glossary,"glossary drift");
const terms=new Set([...glossary.matchAll(/\["([a-z0-9-]+)","[^"]+","[^"]+",/g)].map(m=>m[1]));
assert(terms.size>0);
const pages=["guides/mobility/example-week.html","guides/run-strong/example-week.html","guides/understanding-macros/index.html","guides/foundation/example-week.html","guides/athleticism/example-week.html","guides/conditioning/example-week.html","guides/gamer-fit/walkthrough.html","guides/50-plus/example-week.html","guides/build-your-glutes/index.html","guides/build-your-mobility/index.html","guides/build-your-conditioning/index.html","guides/weekend-warrior/index.html","guides/50-plus/plan/index.html","milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/index.html","milestones/first-5k/index.html"];
const unique=s=>[...new Set(s)].sort();
// The integration extracts the original inline workout controller to a
// module. Count references in the page plus its explicitly loaded native
// controller, not unrelated scripts or the entire library.
const movedControllers=new Map([
 ["guides/build-your-glutes/index.html","guides/build-your-glutes/transactional-routine.mjs"],
 ["guides/build-your-mobility/index.html","guides/build-your-mobility/transactional-routine.mjs"],
 ["guides/weekend-warrior/index.html","guides/weekend-warrior/transactional-routine.mjs"],
 ["milestones/first-push-up/index.html","milestones/first-push-up/native-transaction-controller.js"],
 ["milestones/first-pull-up/index.html","milestones/first-pull-up/native-transaction-controller.js"]
]);
const scan=(dir,path)=>{
 const html=read(dir,path),files=[{path,sha256:hash(html)}];let s=html;
 if(dir===root&&movedControllers.has(path)){
  const module=movedControllers.get(path),basename=module.split("/").at(-1);
  const direct=[...html.matchAll(/<script\b[^>]*src=["']([^"']+)["']/g)].some(m=>m[1]===basename||m[1]==="./"+basename);
  // Push/Pull deliberately load the controller only after the confirmed
  // authority is available. Verify the exact existing loader pattern.
  const gated=basename==="native-transaction-controller.js"&&html.includes('const s=document.createElement("script");s.src="native-transaction-controller.js";document.body.append(s);');
  assert(direct||gated,path+" moved controller not loaded");
  const code=read(dir,module);files.push({path:module,sha256:hash(code)});s+="\n"+code;
 }
 const refs=unique(s.match(/BFIT-\d{5}/g)??[]),gloss=unique([...s.matchAll(/exercise-library\/\?term=([a-z0-9-]+)/g)].map(m=>m[1]));
 return {refs,gloss,files};
};
const report=pages.map(path=>{const old=scan(main,path),next=scan(root,path);
 for(const id of [...old.refs,...next.refs])assert(ids.has(id),path+" missing exercise "+id);
 for(const term of [...old.gloss,...next.gloss])assert(terms.has(term),path+" missing glossary "+term);
 // Any changed reference is surfaced rather than silently accepted.
 return {path,source:old,candidate:next,added:next.refs.filter(x=>!old.refs.includes(x)),removed:old.refs.filter(x=>!next.refs.includes(x)),addedTerms:next.gloss.filter(x=>!old.gloss.includes(x)),removedTerms:old.gloss.filter(x=>!next.gloss.includes(x))};
});
const changed=report.filter(x=>x.added.length||x.removed.length||x.addedTerms.length||x.removedTerms.length);
const inventory=read(root,"app/package-inventory.json");assert.equal(JSON.parse(inventory).releaseAdmission,false);
const result={scope:"static exact public source and sealed candidate exercise ID/glossary reconciliation; no clinical or human validation",pin,inventorySha256:hash(inventory),catalogCount:ids.size,glossaryCount:terms.size,sourcePages:report.length,sourceReferences:report.reduce((n,r)=>n+r.source.refs.length,0),sourceDistinctReferences:unique(report.flatMap(r=>r.source.refs)).length,candidateReferences:report.reduce((n,r)=>n+r.candidate.refs.length,0),changed:changed.map(({path,added,removed,addedTerms,removedTerms})=>({path,added,removed,addedTerms,removedTerms})),releaseAdmission:false};
writeFileSync("pass8-training-reference-audit.json",JSON.stringify({...result,pages:report},null,2));
console.log(JSON.stringify(result));
assert.equal(changed.length,0,"review reference changes before qualification");
