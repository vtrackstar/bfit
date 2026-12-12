// Private production-write candidate. Do not deploy. There is deliberately no
// runtime setting, query parameter or user-provided admission flag.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {productionBoundary as boundary} from "../app-integration/local-production-isolation.mjs";
const core=readFileSync(new URL("./common-transaction.fixture.mjs",import.meta.url),"utf8");
function replaceOnce(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
const oldScope='(/^(bfit-workout-v1:|bfit-paid-attempt-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1","bfit-fixture-personalized-v1","bfit-fixture-video-v1","bfit-fixture-coaching-v1"].includes(pair[0]))';
const newScope='(/^(bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1"].includes(pair[0]))';
const originGuard=' if(globalThis.location?.hostname!=="127.0.0.1"||globalThis.location.protocol!=="http:")fail("Local diagnostic origin required");';
function build({origin,base,db,rehearsal}){
 let s=replaceOnce(core,'const DB="bfit-common-native-fixture-v1",STORE="authority",KEY="snapshot";',
 `const DB=${JSON.stringify(db)},STORE="authority",KEY="snapshot";\nconst REHEARSAL=${rehearsal};\nconst PUBLIC_WRITE_ADMITTED=false;`);
 s=replaceOnce(s,oldScope,newScope);
 s=replaceOnce(s,originGuard,` const p=globalThis.location?.pathname;\n if(globalThis.isSecureContext!==true||globalThis.location?.origin!==${JSON.stringify(origin)}||typeof p!=="string"||!p.startsWith(${JSON.stringify(base)})||/[\\\\%]/.test(p)||p.split("/").some(x=>x==="."||x===".."))fail("Unsupported authority origin");\n if(create&&!REHEARSAL&&!PUBLIC_WRITE_ADMITTED)fail("Production cutover not admitted");`);
 s=replaceOnce(s," const db=await connection(idb,{create});"," if(write&&!REHEARSAL&&!PUBLIC_WRITE_ADMITTED)fail(\"Production cutover not admitted\");\n const db=await connection(idb,{create});");
 // Never initialize or stage over existing authority. Original strict transaction,
 // stale-revision, receipt, quarantine and validation code is retained exactly.
 s=replaceOnce(s,"export async function initializeFixture","export async function initializeAuthority");
 s=replaceOnce(s,"export async function mutateFixture","export async function mutateAuthority");
 s=replaceOnce(s,"export async function inspectFixture","export async function inspectAuthority");
 s=replaceOnce(s,"export async function exportFixture","export async function exportAuthority");
 s=replaceOnce(s,"export async function stageQuarantinedFixture","export async function stageQuarantinedAuthority");
 return "// Generated private write candidate; production admission is hard disabled.\n"+s;
}
const root="production-writer-preview";assert(!existsSync(root));mkdirSync(root);
const prod=build({origin:boundary.origin,base:boundary.basePath,db:boundary.authorityDB,rehearsal:false});
const mock=build({origin:"https://vtrackstar.github.io",base:"/bfit/app-rehearsal/",db:"bfit-local-public-writer-rehearsal-v1",rehearsal:true});
for(const [name,raw] of [["authority.mjs",prod],["authority-rehearsal.mjs",mock]])writeFileSync(join(root,name),raw);
console.log(JSON.stringify({scope:"production writer candidate hard disabled; isolated rehearsal writer only",releaseAdmission:false,deploy:false}));
