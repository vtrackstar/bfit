// Build a private release-boundary candidate, not a deployable training app.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join} from "node:path";
import {productionBoundary as boundary} from "../app-integration/local-production-isolation.mjs";
const source=readFileSync(new URL("./common-transaction.fixture.mjs",import.meta.url),"utf8");
function section(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+1);assert(i>=0&&j>i,a);assert.equal(source.split(a).length,2,a);return source.slice(i,j);}
const nativeKeys=["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1"];
const schema=section("function valid(s){","async function connection(");
const scope='(/^(bfit-workout-v1:|bfit-paid-attempt-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1","bfit-fixture-personalized-v1","bfit-fixture-video-v1","bfit-fixture-coaching-v1"].includes(pair[0]))';
assert.equal(schema.split(scope).length,2,"Review schema row allowlist");
const scoped=schema.replace(scope,'(/^(bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||'+JSON.stringify(nativeKeys)+'.includes(pair[0]))');
const connection=section("async function connection(","async function run(");
const guard=' if(globalThis.location?.hostname!=="127.0.0.1"||globalThis.location.protocol!=="http:")fail("Local diagnostic origin required");';
assert.equal(connection.split(guard).length,2);
const run=section("async function run(","export async function initializeFixture");
const inspect=section("export async function inspectFixture(","export function validateFixtureSnapshot").replace("inspectFixture","inspectAuthority");
function build({origin,base,db}){
 const conn=connection.replace(guard,` if(!admittedLocation())fail("Unsupported authority origin");\n if(create)fail("Read-only maintenance boundary");`);
 // The only reachable transaction mode is readonly; no transaction callback
 // receives a writable store and no initialization, restore or mutation API exists.
 const roRun=run.replace("async function run(idb,fn,{write=true,create=write}={}){","async function run(idb,fn){\n const write=false,create=false;").replace('value=fn(r.result,os);','value=fn(r.result);');
 assert(!roRun.includes("write=true"));
 return `// Generated read-only authority candidate. No write or recovery activation.
const DB=${JSON.stringify(db)},STORE="authority",KEY="snapshot";
const fail=message=>{throw Error(message)};
class MissingAuthority extends Error{}
function admittedLocation(){const p=globalThis.location?.pathname;return globalThis.isSecureContext===true&&globalThis.location?.origin===${JSON.stringify(origin)}&&typeof p==="string"&&p.startsWith(${JSON.stringify(base)})&&!/[\\\\%]/.test(p)&&!p.split("/").some(x=>x==="."||x==="..");}
${scoped}
${conn}
${roRun}
${inspect}
export async function inspectMaintenance(idb){
 const r=await inspectAuthority(idb);
 return {status:r.status,revision:r.snapshot?.revision??null,recordCount:r.snapshot?.rows.length??0,trainingAuthorized:false,restoreAuthorized:false,writeAuthorized:false};
}
export async function exportMaintenance(idb,confirmed){
 if(confirmed!==true)fail("Explicit export required");
 const r=await inspectAuthority(idb);
 if(!r.snapshot)fail("No verified structural authority available");
 return {kind:"bfit-local-maintenance-evidence",version:1,snapshot:r.snapshot,trainingAuthorized:false,restoreAuthorized:false,writeAuthorized:false};
}
`;
}
const root="production-authority-preview";
assert(!existsSync(root),"Refuse to replace previous candidate");
mkdirSync(root);
const production=build({origin:boundary.origin,base:boundary.basePath,db:boundary.authorityDB});
const mirror=build({origin:"http://127.0.0.1:8765",base:"/production-authority-preview/",db:"bfit-local-public-readonly-rehearsal-v1"});
for(const [name,raw] of [["authority.mjs",production],["authority-rehearsal.mjs",mirror]]){
 assert(!/export\s+(?:async\s+)?function\s+(initialize|mutate|stage|restore)/.test(raw));
 writeFileSync(join(root,name),raw);
}
writeFileSync(join(root,"index.html"),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFit | Training records</title><style>body{font:1rem/1.55 system-ui,sans-serif;margin:0;background:#f7f7f8;color:#202128}main{max-width:38rem;margin:auto;padding:1.5rem}h1{font-size:1.7rem;line-height:1.2}section{background:white;border:1px solid #ddd;border-radius:12px;padding:1rem;margin:1rem 0}button,a{font:inherit}button{min-height:44px;padding:.5rem 1rem}a:focus-visible,button:focus-visible{outline:3px solid #315a9c;outline-offset:3px}</style><main><p><strong>BFit Training</strong></p><h1>Training records under review</h1><p>The app is not ready for training changes yet. Your existing website records are not replaced.</p><section aria-labelledby="keep"><h2 id="keep">Keep your progress</h2><p>Keep using the browser where you started your training. Do not clear browser data or start a new record to fix a missing history.</p><p>Records stay in this browser. A different device or browser may not have your history.</p><p role="status" id="status">Checking records…</p><button id="download" disabled>Export existing records</button><p>Save any exported file privately. It may contain training and safety information. Exporting does not restore your records.</p></section><section><h2>While you wait</h2><p>You can return to the existing BFit website. Follow any current training pauses and healthcare advice.</p><p><a href="https://vtrackstar.github.io/bfit/">Return to BFit website</a></p></section></main><script type="module" src="maintenance.mjs"></script></html>');
writeFileSync(join(root,"maintenance.mjs"),'import {inspectMaintenance,exportMaintenance} from "./authority.mjs";const status=document.getElementById("status"),button=document.getElementById("download");try{const r=await inspectMaintenance(indexedDB);status.textContent=r.status==="ready"||r.status==="quarantined"?"Existing records found. Keep training changes paused.":"Records unavailable or not found. No records changed.";button.disabled=!(r.status==="ready"||r.status==="quarantined");}catch{status.textContent="Records could not be checked. No records changed.";}button.onclick=async()=>{try{const e=await exportMaintenance(indexedDB,true),url=URL.createObjectURL(new Blob([JSON.stringify(e)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="bfit-maintenance-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{status.textContent="Could not export. No records changed.";}};');
console.log(JSON.stringify({scope:"private read-only production maintenance candidate and isolated mirror",releaseAdmission:false,deploy:false,origin:boundary.origin,basePath:boundary.basePath}));
