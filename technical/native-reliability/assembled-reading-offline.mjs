// Reuse the exact verified offline engine, durable metadata and worker on the app's new reading copies.
// Only generated public education bytes are eligible. No workout, private, paid, or authority module.
import assert from "node:assert/strict";
import {sourcePins} from "./local-app-build-contract.mjs";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {dirname} from "node:path";
import {createHash} from "node:crypto";
import {readingEntries} from "./assembled-reading-builder.mjs";
import {validateReadingEntries} from "./reading-resource-contract.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
export function buildOfflineReading(main,out,pilot="offline-source"){
 const git=(root,...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
 assert.equal(git(pilot,"rev-parse","HEAD"),sourcePins["offline-source"]);
 const pinned={"engine.js":"f36406ae61d259e01e2a78f6216112ca18b2f4ad","durable-store.js":"b4c25a324021371f42d2f0299d6503dbc4275e37","navigation.js":"6b5a5df00abb9c5a49a48c95a9be7042e8186732","maintenance.js":"5fc7416fd14b83e82ca45d7cdff1f515c4083d6c","advanced-worker.js":"95469582f8617b39a30a18afc28bf47ef513cbf7","pilot-ui.html":"c38595ed69b2e408a810ddad1f3603468dbb3919","pilot-ui.js":"e9e3129c108468daa63fc61de83dd0e2a16279c4"};
 const source=p=>readFileSync(pilot+"/technical/offline/native/"+p);
 for(const [p,h] of Object.entries(pinned))assert.equal(git(pilot,"hash-object","technical/offline/native/"+p),h,p);
 const put=(p,b)=>{mkdirSync(dirname(out+"/"+p),{recursive:true});writeFileSync(out+"/"+p,b);};
 const offline="offline/",id="app-reading-1",release=offline+"releases/"+id+"/";
 const files={},packs={},resources=[];
 const add=(path,b)=>{assert(!/(?:^|\/)(?:technical|private|paid|coaching|milestones|safety-ledger|manual-safety)(?:[/.]|$)/i.test(path));const bytes=Buffer.isBuffer(b)?b:Buffer.from(b);const previous=files[path];if(previous){assert.equal(previous.sha256,sha(bytes));return;}files[path]={bytes:bytes.length,sha256:sha(bytes)};put(release+path,bytes);};
 const common=["app/reading-boundary.js","shared/guide-navigation.js","exercise-library/glossary.js"];
 let boundary=readFileSync(out+"/app/reading-boundary.js","utf8");
 const anchor='if(!u.pathname.startsWith(root.pathname)){e.preventDefault();return;}';
 assert.equal(boundary.split(anchor).length,2);
 boundary=boundary.replace(anchor,'if(!u.pathname.startsWith(root.pathname)){if(a.hasAttribute("data-offline-back")&&u.href===new URL("../../pilot.html",root).href)return;e.preventDefault();return;}');
 add(common[0],boundary);
 for(const p of common.slice(1))add(p,readFileSync(out+"/"+p));
 const book=["shared/free-guide-book.css","shared/free-guide-book.js"],library=["exercise-library/app.js","exercise-library/catalog-feed.js","exercise-library/feed-config.js"],macros=["guides/guide-pages.js","guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx"];
 assert.equal(git(main,"hash-object",book[0]),"dafad13d899546a4ad800a15db8958f6e9181186");
 assert.equal(git(main,"hash-object",macros[1]),"8c540e32d592e1d0b60ed64c6e7cd0fafb55c60c");
 put(macros[1],readFileSync(main+"/"+macros[1]));
 for(const p of [...book,...library,...macros])add(p,readFileSync(out+"/"+p));
 validateReadingEntries(readingEntries);
 for(const [name,path,,,resourceId,profile] of readingEntries){
  const depth=path.split("/").length-1,back="../".repeat(depth+2)+"pilot.html",html=readFileSync(out+"/"+path,"utf8");
  const anchor='href="'+(depth===1?"../":"../../")+'app/index.html#learn">Back to BFit app';
  assert.equal(html.split(anchor).length,2);
  add(path,html.replace(anchor,'data-offline-back href="'+back+'">Back to downloads'));
  const deps=profile==="library"?library:profile==="macros"?macros:book;
  packs[resourceId]=[...new Set([path,...common,...deps])];
  resources.push({id:resourceId,name,entry:path});
 }
 const manifest={id,seq:1,files,packs,queryPages:{"exercise-library/index.html":["term","bfit_from","bfit_section"]}};
 assert(Object.values(files).reduce((s,f)=>s+f.bytes,0)<=15000000);
 const modules=["engine.js","durable-store.js","navigation.js","maintenance.js"];
 for(const p of modules)put(offline+p,source(p));
 // Retain the prior selectable download UI and engine. Single pinned cohort; no fabricated second release.
 const html=source("pilot-ui.html").toString().replace("<h1>BFit downloads</h1>","<h1>BFit downloads</h1><p><a href=\"../app/index.html#learn\">Back to BFit app</a></p>").replace("Test update","Update downloaded content");
 const ui="const pilotDownloadManifests="+JSON.stringify([manifest])+";\nconst pilotResources="+JSON.stringify(resources)+";\n"+source("pilot-ui.js").toString().replaceAll("native-1",id).replace("state.active!==\""+id+"\"","true");
 // Earlier UI uses single quotes; explicitly disable the test-update control.
 let normalized=ui.replace(/el\('update'\)\.disabled=[^;]+;/,"el('update').disabled=true;");
 // The parent training worker may already control this URL. Require the exact nested reading registration and controller, not any controller.
 const oldBoot="if(!navigator.serviceWorker.controller){const existing=await navigator.serviceWorker.getRegistration();if(!existing)await navigator.serviceWorker.register('advanced-worker.js');await navigator.serviceWorker.ready;}if(!navigator.serviceWorker.controller)await new Promise(resolve=>{navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});if(navigator.serviceWorker.controller)resolve();});registration=await navigator.serviceWorker.getRegistration();";
 assert.equal(normalized.split(oldBoot).length,2,'Pinned reading bootstrap anchor');
 normalized=normalized.replace(oldBoot,"const expected=new URL('advanced-worker.js',location.href).href,scope=new URL('./',location.href).href,correct=()=>navigator.serviceWorker.controller?.scriptURL===expected;let nested=await navigator.serviceWorker.getRegistration(scope);if(nested?.scope!==scope)nested=await navigator.serviceWorker.register(expected,{scope});if(nested.scope!==scope)throw Error('Reading scope mismatch');if(!correct())await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',check);reject(Error('Reading controller unavailable'));},15000);function check(){if(correct()){clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',check);resolve();}}navigator.serviceWorker.addEventListener('controllerchange',check);check();});registration=await navigator.serviceWorker.getRegistration(scope);if(registration?.scope!==scope||!correct())throw Error('Reading controller mismatch');");
 const shell={"pilot.html":Buffer.from(html),"pilot-ui.js":Buffer.from(normalized)};
 const shellFiles=Object.fromEntries(Object.entries(shell).map(([p,b])=>[p,sha(b)]));
 assert(Object.values(shell).reduce((s,b)=>s+b.length,0)<=500000);
 for(const [p,b] of Object.entries(shell))put(offline+p,b);
 const worker="const shellIdentity="+JSON.stringify(sha(JSON.stringify(shellFiles)))+";\nconst shellFiles="+JSON.stringify(shellFiles)+";\nimportScripts("+modules.map(JSON.stringify).join(",")+");\nconst manifests="+JSON.stringify([manifest])+";\n"+source("advanced-worker.js");
 put(offline+"advanced-worker.js",worker);
 put(offline+"reading-cohort-manifest.json",JSON.stringify({manifest,scope:"local public reading only",releaseAdmission:false},null,2));
 console.log(JSON.stringify({offlinePacks:resources.length,contentFiles:Object.keys(files).length,uniqueBytes:Object.values(files).reduce((s,f)=>s+f.bytes,0),releaseAdmission:false}));
}
