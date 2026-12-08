// Focused launch safeguard layered on exact qualified installable candidate.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,cpSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const parent="installable-beta-candidate",root="beta-conflict-stop-overlay",out=root+"/candidate",manifest="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(parent+"/candidate/"+manifest),inventory=JSON.parse(raw),meta=JSON.parse(readFileSync(parent+"/review.json","utf8"));
const pinned="4471e7394815384a84f1f5029c04271f7df7b8ef3b05909b5bb7b195a2513a11";
assert.equal(hash(raw),pinned);assert.equal(meta.candidateSeal,pinned);assert(!existsSync(root));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",parent+"/candidate"],{stdio:"inherit"});
mkdirSync(root);cpSync(parent+"/candidate",out,{recursive:true,errorOnExist:true});
const core="runtime/common-transaction.fixture.mjs",shell="app/shell.mjs",marker="bfit-later-known-record-stop-v1";
let authority=readFileSync(out+"/"+core,"utf8");
assert(authority.includes("function scanLegacy()")&&authority.includes("async function inspectAuthority(idb)")&&authority.includes("async function mutateUnwrapped("));
// Persistent, non-personal marker participates in the already-qualified
// baseline scan. A failed IDB quarantine cannot make the changed baseline safe.
// Independent storage channels: if both fail, explicitly report unconfirmed stop.
authority+=`
export async function stopForEarlierRecords(idb,{confirmed=false}={}){
 if(location.origin!==${JSON.stringify(meta.origin)}||location.pathname!==${JSON.stringify(meta.startUrl)}||globalThis.isSecureContext!==true||confirmed!==true)fail("Explicit record review required");
 watchLegacy(idb);
 let markerSaved=false;
 try{const k=${JSON.stringify(marker)};if(localStorage.getItem(k)===null)localStorage.setItem(k,"review-required");markerSaved=localStorage.getItem(k)!==null;}catch{}
 observedLegacyEvent=true;
 try{await mutateUnwrapped(idb,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true,error:"Earlier BFit records reported"})});}catch{}
 let durable=false;try{durable=(await inspectUnwrapped(idb)).status==="quarantined";}catch{}
 return {status:durable?"stopped":markerSaved?"stop-marker-saved":"stop-unconfirmed",markerSaved,durable,releaseAdmission:false};
}
`;
let ui=readFileSync(out+"/"+shell,"utf8");
const anchor='  external(data,"Check a saved file (does not replace your records)","../destination-record-review.html");';
assert.equal(ui.split(anchor).length,2);
ui=ui.replace(anchor,anchor+`
  const earlier=el("fieldset"),legend=el("legend","Found older BFit training records?"),consent=el("label"),choice=el("input"),message=el("p");
  choice.type="checkbox";consent.append(choice,document.createTextNode(" I found earlier BFit records. Pause training here so I can review them."));
  message.setAttribute("role","status");earlier.append(legend,el("p","Keep your old browser and saved files. This pauses training in this app without replacing your saved workouts. You cannot undo this from the app."),consent,message);
  const stop=action(earlier,"Pause training for record review",async()=>{
   if(!choice.checked||stop.disabled)return;
   stop.disabled=true;choice.disabled=true;
   try{
    const m=await import("../runtime/common-transaction.fixture.mjs"),r=await m.stopForEarlierRecords(indexedDB,{confirmed:true});
    message.textContent=r.status==="stopped"?"Training paused. Your saved workouts remain. Review your earlier records before continuing.":r.status==="stop-marker-saved"?"Review is required. A local stop marker was saved, but the database pause could not be confirmed. Close other BFit tabs and do not continue training.":"The pause could not be confirmed. Close other BFit tabs and do not continue training. Keep your original records.";
   }catch{message.textContent="The pause could not be confirmed. Close other BFit tabs and do not continue training. Keep your original records.";}
  });
  stop.disabled=true;choice.onchange=()=>{stop.disabled=!choice.checked;};data.append(earlier);
`);
writeFileSync(out+"/"+core,authority);writeFileSync(out+"/"+shell,ui);
for(const p of [core,shell])execFileSync(process.execPath,["--check",out+"/"+p],{stdio:"inherit"});
const entries=inventory.entries.map(e=>{const b=readFileSync(out+"/"+e.path);const n={path:e.path,bytes:b.length,sha256:hash(b)};if(![core,shell].includes(e.path))assert.deepEqual(n,e);return n;});
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(out+"/"+manifest,JSON.stringify({scope:"private launch conflict-stop review; not deployment approval",releaseAdmission:false,stats,entries},null,2));
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",out],{stdio:"inherit"});
const report={...meta,scope:"private conflict-stop overlay; never deploy without qualification",parentSeal:pinned,candidateSeal:hash(readFileSync(out+"/"+manifest)),stats,changed:[core,shell],stopMarker:marker,releaseAdmission:false,deploy:false};
writeFileSync(root+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify({stats,candidateSeal:report.candidateSeal,changed:report.changed,deploy:false}));
