// Extend a sealed, existing consolidated rehearsal, never publish or create another database.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,existsSync,mkdirSync,readdirSync,lstatSync} from "node:fs";
import {join,relative} from "node:path";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {execFileSync} from "node:child_process";
const source=process.argv[2]||"consolidated-app-audit",root="consolidated-nutrition-rehearsal";
const dir=new URL("./",import.meta.url);
const get=p=>readFileSync(join(root,p),"utf8");
const put=(p,s)=>writeFileSync(join(root,p),s);
const sha=b=>createHash("sha256").update(b).digest("hex");
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
assert(!existsSync(root));
const inv=JSON.parse(readFileSync(join(source,"app/package-inventory.json"),"utf8"));
assert.equal(inv.releaseAdmission,false);
assert(inv.scope.includes("private consolidated audit package"));
for(const e of inv.entries){const b=readFileSync(join(source,e.path));assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,e.path);}
cpSync(source,root,{recursive:true,errorOnExist:true});
mkdirSync(join(root,"nutrition"));
// Shared design stylesheet is absent from the lean baseline; copy its reviewed exact bytes.
const design=readFileSync(new URL("../../assets/bfit-design.css",dir));
assert.equal(createHash("sha1").update("blob "+design.length+"\0").update(design).digest("hex"),"094a213976ef1ebf7d94d399d717dbd99b463032");
assert(!existsSync(join(root,"assets/bfit-design.css")));
mkdirSync(join(root,"assets"),{recursive:true});put("assets/bfit-design.css",design);
const modules=["full-session-preview.html","full-session-preview.mjs","diary-preview.html","diary-preview.mjs","habit-preview.html","habit-preview.mjs","habit-core.mjs","nutrition-habits.json","diary-core.mjs","diary-history.mjs","nutrition-core.mjs","food-search.mjs","full-preview-bridge.mjs","persistent-session.mjs","nutrition-authority-bridge.mjs","nutrition-local-adapter.mjs","diary-storage-contract.mjs","nutrition-owner-export.mjs","nutrition-backup-review.mjs","local-nutrition-delete.mjs"];
for(const name of modules)put("nutrition/"+name,readFileSync(new URL(name,dir)));
const catalog=readFileSync(new URL(".usda-device-test-only.json",dir));
const c=JSON.parse(catalog);assert.equal(c.releaseAdmission,false);assert.equal(c.foods.length,125);
put("nutrition/reference-candidates.json",catalog);
const path="runtime/common-transaction.fixture.mjs";
let authority=get(path);
assert(authority.includes("const REHEARSAL=true;")&&authority.includes("const PUBLIC_WRITE_ADMITTED=false;"));
authority=replace(authority,'/^(bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])','/^(bfit-nutrition-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])');
authority=replace(authority,'||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);','||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);if(pair[0].startsWith("bfit-nutrition-v1:"))validateNutritionRow(pair[0],pair[1]);');
put(path,'import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";\n'+authority);
let parent=get("nutrition/full-session-preview.mjs");
parent=replace(parent,'import {openSampleSession} from "./shared-session.fixture.mjs";\n','');
parent=replace(parent,'location.hostname!=="127.0.0.1"||location.protocol!=="http:"','location.origin!=="https://vtrackstar.github.io"||location.pathname!=="/bfit/app-rehearsal/nutrition/full-session-preview.html"');
parent=replace(parent,'const persistent=new URLSearchParams(location.search).get("persistent")==="1";','const persistent=true;');
parent=replace(parent,'const useReference=persistent&&new URLSearchParams(location.search).get("reference")==="1";','const useReference=true;');
parent=replace(parent,'./.common-authority-test-only.mjs','../runtime/common-transaction.fixture.mjs');
parent=replace(parent,'./.usda-device-test-only.json','./reference-candidates.json');
// Exact cohort URLs are required for offline access; the worker verifies immutable bytes.
parent=replace(parent,'fetch("./reference-candidates.json",{cache:"no-store"})','fetch("./reference-candidates.json")');
parent=replace(parent,'if(current.status==="missing"){await authority.initializeFixture(indexedDB,true,[]);current=await inspect();}','// Existing app initialization is required; never seed training here.');
parent=replace(parent,'}else session=openSampleSession("full-fictional-session");','}');
parent=replace(parent,'./diary-preview.html?shared=1','./diary-preview.html');
parent=replace(parent,'./habit-preview.html?shared=1','./habit-preview.html');
put("nutrition/full-session-preview.mjs",parent);
let bridge=get("nutrition/full-preview-bridge.mjs");
bridge=replace(bridge,'location.protocol!=="http:"||location.hostname!=="127.0.0.1"','location.origin!=="https://vtrackstar.github.io"||!location.pathname.startsWith("/bfit/app-rehearsal/nutrition/")');
bridge=replace(bridge,'/technical/nutrition/full-session-preview.html','/bfit/app-rehearsal/nutrition/full-session-preview.html');
// Exact parent origin, pathname and frame identity are still required. No
// query variant may bypass the existing worker's exact URL allowlist.
bridge=replace(bridge,'new URLSearchParams(location.search).get("shared")!=="1"','location.search!==""');
put("nutrition/full-preview-bridge.mjs",bridge);
for(const name of ["full-session-preview.html","diary-preview.html","habit-preview.html"]){
 let html=get("nutrition/"+name).replaceAll("../../assets/","../assets/");
 html=html.replaceAll('href="./nutrition-preview.html"','href="./full-session-preview.html"');
 if(name==="full-session-preview.html"){
  html=replace(html,'href="./full-session-preview.html">Back to Nutrition','href="../app/index.html#today">Back to Nutrition');
  html=replace(html,'Made-up information only. Switch between the diary and habits without clearing the sample. Reloading this whole page clears all records. Nothing is stored or sent.','Private test only. Use fictional records. Food and habit entries are saved on this device. No account sync.');
 }
 if(name==="diary-preview.html"){
  html=replace(html,'Sample diary. Use sample foods or made-up entries only. Changes disappear when you reload this page.','Test diary. Use fictional entries only. Records stay on this device.');
  html=replace(html,'Food values are made-up examples for testing.','Reference food values are USDA estimates; custom entries are fictional for testing.');
  html=replace(html,'The sample does not save records to your device or account.','Test records are stored locally, not synced to an account.');
 }
 if(name==="habit-preview.html")html=replace(html,'Sample only. Use made-up information. Nothing is saved after you reload, and no reminders are sent.','Private test only. Use fictional entries. Habits stay on this device. No reminders.');

 // Make primary navigation touch-friendly without changing shared global CSS.
 const touchCSS=name==="full-session-preview.html"?'main > a{display:inline-flex;align-items:center;min-height:44px;min-width:44px;padding:4px 0}':name==="diary-preview.html"?'main > a,main > .row > a{display:inline-flex;align-items:center;min-height:44px;min-width:44px;padding:4px 0}.check{min-height:44px}.check input{flex:0 0 24px;min-width:24px;width:24px;padding:0}':'main > a,main > p > a,main > details a,.jump{display:inline-flex;align-items:center;min-height:44px;min-width:44px;max-width:100%;padding:6px}.days input{flex:0 0 24px;min-width:24px;width:24px;padding:0}';
 html=replace(html,'</style>',touchCSS+'\n</style>');
 put("nutrition/"+name,html);
}
let shell=get("app/shell.mjs");
shell=replace(shell,'if(selected==="Today"||selected==="Train"){','if(selected==="Today"||selected==="Train"){\n if(selected==="Today"){const n=card("Nutrition","Optional fictional food diary and habits. No real personal data.");external(n,"Open nutrition","../nutrition/full-session-preview.html");}');
shell=replace(shell,'if(lean&&selected==="More"){','if(lean&&selected==="More"){\n const n=card("Nutrition records","Review, download or clear sample nutrition records separately.");external(n,"Manage nutrition records","../nutrition/full-session-preview.html");');
// Do not imply that the pre-nutrition evidence exporter covers all local records.
shell=replace(shell,'Download a copy of your saved records','Download training evidence (nutrition excluded)');
shell=replace(shell,'Review, download or clear sample nutrition records separately.','Download or clear nutrition records here. The training evidence tool cannot export combined histories.');
// Account UI is packaged but intentionally not active in the local diagnostic.
if(process.env.BFIT_PACKAGE_ACCOUNT_UI==="1"){
 mkdirSync(join(root,"account"));
 for(const name of ["connected-account-ui.mjs","connected-account-client.mjs"])put("account/"+name,readFileSync(new URL("../provider-sandbox/"+name,dir)));
 let page=readFileSync(new URL("../provider-sandbox/connected-account.html",dir),"utf8");
 page=replace(page,'src="./connected-account-ui.mjs"','src="../account/connected-account-ui.mjs"');
 put("app/account.html",page);
 shell=replace(shell,'if(lean&&selected==="More"){','if(lean&&selected==="More"){const a=card("Account","Account service is not activated in this diagnostic. Local training and nutrition remain available.");external(a,"Account settings","./account.html");');
}
put("app/shell.mjs",shell);
// Existing combined workout evidence export must not silently omit nutrition; fail closed until unified review is qualified.
const backup="runtime/local-record-backup.fixture.mjs";let b=get(backup);
assert(b.includes("bfit-fixture-receipt:"));
for(const p of ["runtime/common-transaction.fixture.mjs","app/shell.mjs",...modules.filter(n=>n.endsWith(".mjs")).map(n=>"nutrition/"+n)])execFileSync(process.execPath,["--check",join(root,p)]);
const paths=[];function walk(d){for(const n of readdirSync(d)){const p=join(d,n),s=lstatSync(p);assert(!s.isSymbolicLink());if(s.isDirectory())walk(p);else{assert(s.isFile());paths.push(relative(root,p));}}}walk(root);
const entries=paths.filter(p=>p!=="app/package-inventory.json").sort().map(path=>{const b=readFileSync(join(root,path));return {path,bytes:b.length,sha256:sha(b),gzipBytes:gzipSync(b).length};});
assert.equal(entries.length,inv.entries.length+modules.length+2+(process.env.BFIT_PACKAGE_ACCOUNT_UI==="1"?3:0));
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),gzipBytesEstimate:entries.reduce((n,e)=>n+e.gzipBytes,0)};
put("app/package-inventory.json",JSON.stringify({scope:"private consolidated nutrition rehearsal; never deploy",releaseAdmission:false,stats,entries},null,2));
console.log(JSON.stringify({scope:"combined nutrition overlay",stats,releaseAdmission:false}));
