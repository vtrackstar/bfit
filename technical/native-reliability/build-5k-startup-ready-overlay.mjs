// Minimal readiness-only overlay; never writes user records or deploys.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,cpSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const parent="beta-conflict-stop-overlay",root="beta-5k-startup-ready-overlay",out=root+"/candidate",manifest="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
const pinned="3233d08ae48e1df3562dbd072c2c8ae5e61f58b30db7eca1ee65591df4e42cee",raw=readFileSync(parent+"/candidate/"+manifest),inventory=JSON.parse(raw),meta=JSON.parse(readFileSync(parent+"/review.json","utf8"));
assert.equal(hash(raw),pinned);assert.equal(meta.candidateSeal,pinned);assert(!existsSync(root));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",parent+"/candidate"],{stdio:"inherit"});
mkdirSync(root);cpSync(parent+"/candidate",out,{recursive:true,errorOnExist:true});
const html="milestones/first-5k/index.html",read=p=>readFileSync(out+"/"+p,"utf8"),replace=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
const scripts=inventory.entries.filter(e=>e.path.startsWith("milestones/first-5k/")&&/\.m?js$/.test(e.path)&&read(e.path).includes('bind("intake",async()=>{')&&read(e.path).includes("await recovery.read();await refresh();"));
assert.equal(scripts.length,1,"Find actual generated 5K controller");const script=scripts[0].path;
const loading="Getting your running plan ready…",failure="Your running plan could not load. Keep your saved workouts. Check your connection and reload before continuing.";
let page=read(html);page=replace(page,'<form id="intake">','<form id="intake" aria-busy="true">');page=replace(page,'<button>Build my running plan</button>','<button disabled>Build my running plan</button>');page=replace(page,'<p id="status" role="status" aria-live="polite"></p>','<p id="status" role="status" aria-live="polite">'+loading+'</p>');
let js=read(script);
const end='else if(health.blocked)review("Training stopped. Review the confirmed safety record.");else render();}';
js=replace(js,end,'else if(health.blocked)review("Training stopped. Review the confirmed safety record.");else {render();$("intake").removeAttribute("aria-busy");$("intake").querySelector("button").disabled=false;if($("status").textContent==='+JSON.stringify(loading)+')msg("");}}');
// Only on successful record inspection and registered native handlers. Error
// and review paths leave the initial button disabled; no replay or new writes.
const tail=' catch(e){review("Confirmed records unavailable. Stop practice and review records.");}\n })();';
js=replace(js,tail,' catch(e){review("Confirmed records unavailable. Stop practice and review records.");}\n })().catch(()=>{const status=document.getElementById("status");if(status)status.textContent='+JSON.stringify(failure)+';const form=document.getElementById("intake");if(form){form.removeAttribute("aria-busy");form.querySelector("button").disabled=true;}});');
writeFileSync(out+"/"+html,page);writeFileSync(out+"/"+script,js);execFileSync(process.execPath,["--check",out+"/"+script],{stdio:"inherit"});
const changed=[html,script],entries=inventory.entries.map(e=>{const b=readFileSync(out+"/"+e.path),n={path:e.path,bytes:b.length,sha256:hash(b)};if(!changed.includes(e.path))assert.deepEqual(n,e);return n;});
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(out+"/"+manifest,JSON.stringify({scope:"private 5K readiness overlay; no release admission",releaseAdmission:false,stats,entries},null,2));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",out],{stdio:"inherit"});
const report={...meta,scope:"private 5K startup-ready overlay; no deployment",parentSeal:pinned,candidateSeal:hash(readFileSync(out+"/"+manifest)),stats,changed,releaseAdmission:false,deploy:false};
writeFileSync(root+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify(report));
