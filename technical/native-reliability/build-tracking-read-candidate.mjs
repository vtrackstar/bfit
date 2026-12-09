// Private exact-live projection experiment. No production changes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {registry} from "./training-read-model.mjs";
const src="tracking-live-source",out="tracking-read-candidate",sha=b=>createHash("sha256").update(b).digest("hex"),manifest="app/package-inventory.json";
assert(!existsSync(out));const raw=readFileSync(src+"/"+manifest);assert.equal(sha(raw),"d0ebf13cae7892b9c36b1aa4d89aede58d11222da7850fcbc2b411ad68b6ec6e");
const inv=JSON.parse(raw);assert.equal(inv.entries.length,89);
for(const e of inv.entries){const b=readFileSync(src+"/"+e.path);assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,e.path);}
cpSync(src,out,{recursive:true,errorOnExist:true});
const path="runtime/common-transaction.fixture.mjs",s=readFileSync(src+"/"+path,"utf8"),anchor='const shellKeys=new Set(["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1"]);';
assert.equal(s.split(anchor).length,2);
const patched=s.replace(anchor,"const shellKeys=new Set("+JSON.stringify(registry.map(x=>x.key))+");");
writeFileSync(out+"/"+path,patched);
for(const file of ["training-read-model.mjs","training-focus.mjs","training-focus-store.mjs","training-display-copy.mjs","training-dashboard.mjs","training-history-detail.mjs"])writeFileSync(out+"/app/"+file,readFileSync(new URL("./"+file,import.meta.url)));
// Integrate only the app shell; existing guide engines remain byte-identical.
let shell=readFileSync(out+"/app/shell.mjs","utf8");
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
shell=once(shell,'let selected=initialTab(),','let dashboard=null;\nlet selected=initialTab(),');
shell=once(shell,'evidence=next;unavailable=failed;rows=new Map(evidence?.snapshot.rows||[]);safetyKeys=[...rows.keys()].filter(k=>k.startsWith(BFitSafetyLedger.PREFIX));finish();',`evidence=next;unavailable=failed;rows=new Map(evidence?.snapshot.rows||[]);safetyKeys=[...rows.keys()].filter(k=>k.startsWith(BFitSafetyLedger.PREFIX));
 if(lean&&!unavailable){try{const mod=await import("./training-dashboard.mjs"),data=await mod.readDashboard(indexedDB);if(epoch!==viewEpoch)return;dashboard={mod,data};if(data.view.status!=="ready"){unavailable=true;storageState="unavailable";dashboard=null;}}catch{if(epoch!==viewEpoch)return;unavailable=true;storageState="unavailable";dashboard=null;}}
 else dashboard=null;finish();`);
shell=once(shell,'function homeHasSavedTraining(){','function homeHasSavedTraining(){\n if(dashboard){const o=dashboard.mod.homeTraining(dashboard.data);return !!(o.main||o.others.length);}');
shell=once(shell,'else if(hasTraining){const q=homeCard("Continue your training","Return to a routine you\'ve started, or review your next step in its guide.",true);action(q,"Open today\'s training",()=>navigate("Today"));}',`else if(dashboard?.data.view.priority==="review-records"||dashboard?.data.view.priority==="review-safety"){const q=homeCard("Check your saved workouts","Check the saved training in your guides before continuing.",true);q.classList.add("warning");action(q,"Review training",()=>navigate("Today"));}
 else if(hasTraining||dashboard?.data.prefs.value?.main){const q=homeCard("Continue your training","Review the next step in your main program or another guide.",true);const item=dashboard&&dashboard.mod.homeTraining(dashboard.data).main;if(item)q.append(el("p","Main program: "+item.title));action(q,"Open today's training",()=>navigate("Today"));}`);
shell=once(shell,'if(lean&&selected==="Progress"&&unavailable&&storageState==="missing")',`if(lean&&dashboard&&!unavailable&&["Today","Progress"].includes(selected)){const epoch=viewEpoch;dashboard.mod.renderDashboard(screen,selected,dashboard.data,{navigate,refresh:()=>refresh(),isCurrent:()=>epoch===viewEpoch,status});return;}
 if(lean&&selected==="Progress"&&unavailable&&storageState==="missing")`);
shell=once(shell,'if(selected==="Train"&&lean){const start=card','if(selected==="Train"&&lean&&dashboard){const epoch=viewEpoch;dashboard.mod.renderDashboard(screen,"Train",dashboard.data,{navigate,refresh:()=>refresh(),isCurrent:()=>epoch===viewEpoch,status});}\n  if(selected==="Train"&&lean){const start=card');
writeFileSync(out+"/app/shell.mjs",shell);
let html=readFileSync(out+"/app/index.html","utf8");
html=once(html,"</head>",'<style id="training-dashboard-layout">.training-management{border:1px solid var(--border);border-radius:12px;padding:12px;margin:12px 0}.training-management summary{min-height:44px;cursor:pointer;padding:8px 0}#screen :is(button,a,select,summary):focus-visible{outline:3px solid #c1e2fc;outline-offset:3px}.training-progress-results summary{min-height:44px;padding:8px 0;cursor:pointer}.training-management form{display:grid;gap:8px}.training-management label,#screen>label{display:block;font-weight:600;margin-top:8px}#screen select{font:inherit;color:var(--text);background:var(--panel);border:1px solid var(--border);border-radius:8px;min-height:48px;width:100%;max-width:100%;padding:8px}.training-progress-results{display:grid;gap:8px}.training-progress-results section{margin:4px 0}</style></head>');
writeFileSync(out+"/app/index.html",html);
const changed=inv.entries.filter(e=>sha(readFileSync(out+"/"+e.path))!==e.sha256).map(e=>e.path);assert.deepEqual(new Set(changed),new Set([path,"app/shell.mjs","app/index.html"]));
console.log(JSON.stringify({parent:sha(raw),changed,added:["app/training-read-model.mjs","app/training-focus.mjs","app/training-focus-store.mjs","app/training-display-copy.mjs","app/training-dashboard.mjs","app/training-history-detail.mjs"],scope:"private candidate, original inventory deliberately not resealed",deploy:false}));
