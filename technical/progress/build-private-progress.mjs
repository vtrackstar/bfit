// Private overlay on the exact independently qualified Personal artifact.
// Retain the existing authority, routes, records and offline packaging contract.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from "node:fs";
import {dirname,join} from "node:path";
import {execFileSync} from "node:child_process";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
const recovery=process.argv.includes("--recovery");
assert(process.argv.slice(2).every(x=>x==="--recovery"),"Unknown package option");
const output=recovery?"artifacts/progress-compatible-recovery":"artifacts/unified-progress";
const root="parent-package/candidate",dest=output+"/candidate",inv="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex"),blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const parentSeal="eae103f92fded47a6b66e1446c5d78586a356f6925d36ff3109a9b03dfaede4f",parentCohort="454e29eb752458511b2c181b69b96622f71ae50cfc99257b3e8995268762da0c";
const raw=read(join(root,inv));assert.equal(hash(raw),parentSeal);
const old=JSON.parse(raw),review=JSON.parse(read("parent-package/review.json"));assert.equal(old.releaseAdmission,false);assert.equal(review.candidateSeal,parentSeal);assert.equal(review.deploy,false);assert.equal(old.entries.length,228);
const files=new Map(old.entries.map(e=>{assert(/^[A-Za-z0-9_./-]+$/.test(e.path)&&!e.path.startsWith("/")&&!e.path.split("/").includes(".."));const b=read(join(root,e.path));assert.equal(hash(b),e.sha256,e.path);assert.equal(b.length,e.bytes);return [e.path,b];}));assert.equal(files.size,228);
const worker=files.get("install-worker.js").toString(),first=worker.split("\n")[0];assert(first.startsWith("const COHORT=")&&first.endsWith(";"));const parent=JSON.parse(first.slice(13,-1));assert.equal(parent.id,parentCohort);assert.equal(hash(JSON.stringify(parent.entries)),parent.id);assert.equal(parent.entries.length,173);
for(const e of parent.entries){const b=files.get(e.path);assert.equal(hash(b),e.sha256,e.path);assert.equal(b.length,e.bytes);}
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,"Reviewed anchor missing or repeated: "+a.slice(0,70));return s.replace(a,b);};
const put=(p,b)=>files.set(p,Buffer.from(b));const patch=(p,a,b)=>put(p,replace(files.get(p).toString(),a,b));
assert.equal(blob(files.get("app/training-dashboard.mjs")),"5f14200c21dd03667b2f9adbc282c92a9d7bdbd0");
assert.equal(blob(files.get("app/shell.mjs")),"400493ca7d188523eb72bb59abf4752f1d6b0f76");
// Converge exact Nutrition source and UI patches into the SAME qualified Personal package.
const nutritionSource=".progress-nutrition/technical/nutrition/";
const nutritionPaths=["nutrition/diary-history.mjs","nutrition/diary-core.mjs","nutrition/nutrition-local-adapter.mjs","nutrition/food-search.mjs","nutrition/diary-preview.mjs","nutrition/diary-preview.html"];
for(const [name,prior] of [["diary-history.mjs","355a2bf0717b8445916356943f72db4efb9d84a2"],["diary-core.mjs","ae44c3e7a9d0354deaec1946be021462dd3ca5ff"],["nutrition-local-adapter.mjs","c1f61c19558788632f2abf9c8248ffd89b3cfa5a"],["food-search.mjs","cd4313f5177694db05bf35485bcf7e3259183895"]]){
 assert.equal(blob(files.get("nutrition/"+name)),prior,"Exact parent module");put("nutrition/"+name,read(nutritionSource+name));
}
for(const [name,prior] of [["diary-preview.mjs","4d0ae3be4f13f44dc0be3b81add6962b8f607aa6"],["diary-preview.html","5f17d2beb5afee004520a415e09b2edf585c1ee9"]])assert.equal(blob(files.get("nutrition/"+name)),prior);
const nutritionPatches=JSON.parse(read(nutritionSource+"sealed-diary-ui-patches.json","utf8"));
for(const [name,before,after] of nutritionPatches){assert(["diary-preview.mjs","diary-preview.html"].includes(name));patch("nutrition/"+name,before,after);}
// Integrate the whole reviewed library in both candidates, not metadata alone.
const libraryPins={"index.html":"2ae6c1e1bbf5485f9218b5fb32b07ed1aa51e8cf","catalog.json":"4ac54481977a8b3c6e5089bf75e179d5f7cb82d6","app.js":"e50ac6a9057ea45939dbe55e92067bb5f2501050","catalog-feed.js":"a8302b681e0f21d43de9c1900af893494a45cf6c","feed-config.js":"09f0357ffa2589bffe97dbbe72c8b601c860f905","glossary.js":"fab523c5a1e1731074a056c7d812571ce38d74cd"};
const libraryPaths=Object.keys(libraryPins).map(n=>"exercise-library/"+n);
assert(!files.has("exercise-library/catalog.json"));
for(const [name,pin] of Object.entries(libraryPins)){const path="exercise-library/"+name,bytes=read(".progress-library/"+path);assert.equal(blob(bytes),pin,path);put(path,bytes);}
const catalog=JSON.parse(files.get("exercise-library/catalog.json"));assert.equal(catalog.entries.length,264);assert.equal(new Set(catalog.entries.map(e=>e.id)).size,264);assert.equal(catalog.entries.filter(e=>/^WITHHELD/.test(e.readiness)).length,1);
const embedded=files.get("exercise-library/index.html").toString().match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/);
assert(embedded);assert.deepEqual(JSON.parse(embedded[1]),catalog);assert(files.has("shared/guide-navigation.js"));
patch("exercise-library/index.html",'<main class="wrap" id="main" tabindex="-1">','<main class="wrap" id="main" tabindex="-1"><p><a class="bfit-nav-chip" href="../app/index.html#learn">Back to BFit App</a></p>');
const learn='external(intro,"Visit BFit Training Hub (website)","https://vtrackstar.github.io/bfit/");',more='action(learning,"Open learning resources",()=>navigate("Learn"));';
patch("app/shell.mjs",learn,'external(intro,"Find an exercise","../exercise-library/index.html");'+learn);
patch("app/shell.mjs",more,'external(learning,"Find an exercise","../exercise-library/index.html");'+more);
// Recovery retains the new library and Nutrition; restores only prior Progress.
if(!recovery){
patch("exercise-library/app.js","a.append(head);if(withheld)","a.append(head);if(!withheld)a.append(elt('a',{href:'../app/index.html#progress/'+e.id,class:'bfit-nav-chip'},'View my exercise history'));if(withheld)");
patch("app/shell.mjs",'const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Today"):(location.hash==="#learn"?"Learn":"Today");','const exerciseProgressRoute=()=>/^#progress\\/BFIT-\\d{5}$/.test(location.hash);\nconst initialTab=()=>lean?(exerciseProgressRoute()?"Progress":tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Today"):(location.hash==="#learn"?"Learn":"Today");');
patch("app/shell.mjs",'if(location.hash===""||tabs.some(t=>"#"+t.toLowerCase()===location.hash))','if(location.hash===""||exerciseProgressRoute()||tabs.some(t=>"#"+t.toLowerCase()===location.hash))');
for(const name of ["personal-progress-read-model.mjs","personal-progress-view.mjs"])put("app/"+name,read("technical/progress/"+name));
patch("app/training-dashboard.mjs",'import {deriveTrainingView,registry} from "./training-read-model.mjs";','import {deriveTrainingView,registry} from "./training-read-model.mjs";\nimport {readPersonalProgress} from "./personal-progress-read-model.mjs";\nimport {renderUnifiedProgress} from "./personal-progress-view.mjs";');
patch("app/training-dashboard.mjs","export async function readDashboard(idb){","export async function readDashboard(idb,{includeProgress=false}={}){");
patch("app/training-dashboard.mjs","}}),prefs};","}}),prefs,progress:includeProgress?await readPersonalProgress(observed,today):null};");
patch("app/training-dashboard.mjs",'if(tab==="Progress")button(host,"Refresh saved training",()=>controls.refresh());','if(tab==="Progress")button(host,"Refresh progress",()=>controls.refresh());');
patch("app/training-dashboard.mjs",'  section(host,"Your saved training",copy.progressIntro);\n  alerts(host,o);','  alerts(host,o);\n  renderUnifiedProgress(host,data.progress??{},controls,host=>{\n  section(host,"Your saved training",copy.progressIntro);');
patch("app/training-dashboard.mjs","select.onchange=range.onchange=draw;draw();return;","select.onchange=range.onchange=draw;draw();});return;");
patch("app/shell.mjs",'import {admitFreshFixture,exportFixture,inspectShellFixture} from "../runtime/guest-record-authority.mjs";','import {admitFreshFixture,exportFixture,inspectShellFixture} from "../runtime/guest-record-authority.mjs";\nimport {renderUnifiedProgress} from "./personal-progress-view.mjs";\nimport {derivePersonalProgress} from "./personal-progress-read-model.mjs";');
patch("app/shell.mjs","mod.readDashboard(indexedDB)","mod.readDashboard(indexedDB,{includeProgress:tab===\"Progress\"})");
patch("app/shell.mjs",'const q=card("Your progress starts with your first saved workout","Choose a training guide when you are ready. Your saved entries will appear here as you train.");action(q,"Explore training",()=>navigate("Train"));return;','const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");renderUnifiedProgress(screen,{7:derivePersonalProgress({status:"missing"},null,today,7),30:derivePersonalProgress({status:"missing"},null,today,30),90:derivePersonalProgress({status:"missing"},null,today,90),all:derivePersonalProgress({status:"missing"},null,today,"all")},{navigate},host=>{const q=el("section");q.append(el("h2","Your saved training"),el("p","Choose a training guide when you are ready. Your saved entries will appear here as you train."));action(q,"Explore training",()=>navigate("Train"));host.append(q);});return;');
patch("app/index.html",'</head>', '<style id="unified-progress-layout">.progress-subnav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:12px 0}.progress-subnav button{min-height:48px;padding:6px 3px;overflow-wrap:anywhere}.progress-subnav button[aria-pressed="true"]{background:var(--accent);color:#14251a;font-weight:700}.progress-subnav+#screen select{width:100%}#unified-progress-panel{min-width:0;overflow-wrap:anywhere}#unified-progress-panel label{display:block;margin-top:8px}#unified-progress-panel details summary{cursor:pointer;min-height:44px;padding:8px 0}#unified-progress-panel h3{font-size:1rem;margin:12px 0 4px}#unified-progress-panel p{margin:8px 0}.progress-bars{list-style:none;padding:0;margin:12px 0}.progress-bars li{display:grid;gap:4px;margin:8px 0}.progress-bars meter{width:100%;height:14px}</style></head>');
}
const added=["exercise-library/catalog.json",...(recovery?[]:["app/personal-progress-read-model.mjs","app/personal-progress-view.mjs"])];
const paths=[...new Set([...parent.entries.map(e=>e.path),...added,...libraryPaths])];const entries=()=>[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
const pre=Buffer.from(JSON.stringify({...old,entries:entries()})),seal=hash(pre);
const cohort=buildMobileCohort({inventory:pre,inventorySha256:seal,review:{inventorySha256:seal,releaseAdmission:false,paths},readBytes:p=>files.get(p)});
assert.equal(cohort.entries.length,recovery?174:176);assert(cohort.bytes<=5_000_000);
put("install-worker.js","const COHORT="+JSON.stringify({id:cohort.id,entries:cohort.entries})+";"+worker.slice(first.length));
put("install/download-info.json",JSON.stringify({...JSON.parse(files.get("install/download-info.json")),files:cohort.entries.length,bytes:cohort.bytes,releaseAdmission:false}));
const final=entries(),changed=final.filter(e=>e.sha256!==old.entries.find(x=>x.path===e.path)?.sha256);const allow=new Set([...added,...libraryPaths,"app/shell.mjs",...(recovery?[]:["app/index.html","app/training-dashboard.mjs"]),...nutritionPaths,"install-worker.js","install/download-info.json"]);assert(changed.every(e=>allow.has(e.path)));for(const path of [...added,...nutritionPaths,"exercise-library/index.html","app/shell.mjs","install-worker.js","install/download-info.json"])assert(changed.some(e=>e.path===path),path);assert.equal(final.length,recovery?229:231);
assert(!existsSync(dest));for(const [p,b] of files){const path=join(dest,p);mkdirSync(dirname(path),{recursive:true});write(path,b);}
const stats={files:final.length,bytes:final.reduce((n,e)=>n+e.bytes,0)},next=Buffer.from(JSON.stringify({...old,stats,entries:final},null,2));write(join(dest,inv),next);
for(const p of allow)if(p.endsWith(".mjs")||p.endsWith(".js"))execFileSync(process.execPath,["--check",join(dest,p)],{stdio:"inherit"});
const evidence={kind:recovery?"confirmation-compatible-recovery":"unified-progress",parentSeal,candidateSeal:hash(next),parentCohort,cohort,stats,changed,librarySource:"06da5254eacea7701d1b8325780926bcc27af8b0",libraryCatalogBlob:libraryPins["catalog.json"],releaseAdmission:false,deploy:false,accountSync:false};
write(output+"/review.json",JSON.stringify(evidence,null,2));console.log("BFIT_UNIFIED_PROGRESS_PACKAGE "+JSON.stringify({files:stats.files,offlineFiles:cohort.entries.length,offlineBytes:cohort.bytes,changed:changed.map(x=>x.path),releaseAdmission:false}));
