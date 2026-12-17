import assert from "node:assert/strict";
import { athleteFirstPersonalAuthority, athleteFirstGuestAuthority, athleteFirstPersonalImportCard } from "../combined-qualification/athlete-first-shell-candidate.mjs";
const source = [
  'import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";',
  '// Generated private write candidate; production admission is hard disabled.',
  '// Reusable isolated diagnostic transaction boundary. NOT a production database or migration.',
  'const admission={releaseAdmission:false,trainingAuthorized:true};',
  'const REHEARSAL=false;',
  'const PUBLIC_WRITE_ADMITTED=true;',
  'const errorCatalog=["No diagnostic database","Diagnostic database blocked","Diagnostic transaction aborted","Explicit fictional initialization required","Only empty fictional native starting records","Invalid fictional action receipt","Diagnostic authority quarantined","Diagnostic revision exhausted"];',
  'const fail=message=>{throw Error(message)};',
  'function valid(s){',
  ' if(!s||Object.keys(s).sort().join(",")!=="quarantined,revision,rows,schema"||s.schema!==1||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.quarantined!=="boolean"||!Array.isArray(s.rows)||s.rows.length>10000)fail("Invalid diagnostic authority");',
  ' let size=0;const seen=new Set();',
  ' for(const pair of s.rows){if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="string"||typeof pair[1]!=="string"||!(/^(bfit-nutrition-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||["bfit-50plus-v1","bfit-weekend-warrior-v1","bfit.conditioning.public.v1","bfit-mobility-draft-v1","bfit-glutes-v1","bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1"].includes(pair[0]))||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);if(pair[0].startsWith("bfit-nutrition-v1:"))validateNutritionRow(pair[0],pair[1]);size+=pair[0].length+pair[1].length;if(size>8000000)fail("Diagnostic record limit");}',
  ' return s;',
  '}',
  'function initializeAuthority(){} function mutateAuthority(){} function inspectAuthority(){} function exportAuthority(){} function stageQuarantinedAuthority(){}',
  'export function validateFixtureSnapshot(s){return valid(s);}',
  'const initializeAuthority=()=>{},mutateAuthority=()=>{},inspectAuthority=()=>{},exportAuthority=()=>{},stageQuarantinedAuthority=()=>{};',
  'export {initializeAuthority as initializeFixture,mutateAuthority as mutateFixture,inspectAuthority as inspectFixture,exportAuthority as exportFixture,stageQuarantinedAuthority as stageQuarantinedFixture};',
  'const shellKeys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1"]);',
  'export function projectShellRows(snapshot){const s=valid(snapshot);return {revision:s.revision,quarantined:s.quarantined,rows:s.rows.filter(([k])=>shellKeys.has(k)||k.startsWith("bfit-safety-v1:"))};}',
].join("\n");
const personalShellSource = [
  'const paid=homeCard("Personalized training · Coming to the app","The free training guides and interactive routines are available now. I\'m working on bringing purchased programs and individual coaching into the app.",true);',
  'paid.append(el("p","For now, explore programs and coaching options on the BFit services site. Purchases and delivery are separate from this app."));',
  'external(paid,"Explore personalized training","https://bfittraining.tiiny.site/");'
].join("\n");
const personalShell = athleteFirstPersonalImportCard(personalShellSource);
assert.ok(personalShell.includes('homeCard("Import a workout"'));
assert.ok(personalShell.includes('"./import.html"'));
assert.ok(!personalShell.includes("Personalized training · Coming to the app"));
assert.equal(athleteFirstPersonalImportCard(personalShell), personalShell);
const transformed = athleteFirstPersonalAuthority(source);
assert.notEqual(transformed, source);
assert.ok(transformed.includes("validatePersonalProgramsRow"));
assert.ok(transformed.includes("validatePersonalHistoryRow"));
assert.ok(transformed.includes('"bfit-personal-programs-v1"'));
assert.ok(transformed.includes('"bfit-personal-session-history-v1"'));
assert.equal(athleteFirstPersonalAuthority(transformed), transformed);

const graduated = athleteFirstGuestAuthority(source);
assert.ok(graduated.includes("BFit local guest authority"));
assert.ok(graduated.includes("validateGuestSnapshot"));
assert.ok(graduated.includes("validatePersonalProgramsRow"));
assert.ok(graduated.includes("validatePersonalHistoryRow"));
assert.ok(graduated.includes("releaseAdmission:false"));
assert.ok(!graduated.includes("diagnostic"));
assert.ok(!graduated.includes("fictional"));
assert.equal(athleteFirstGuestAuthority(graduated), graduated);
const importBlock = 'import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";\nimport {validatePersonalProgramsRow,validatePersonalHistoryRow} from "../shared/workout-import/personal-records.mjs";';
const stubs = 'const validateNutritionRow=()=>true;\nconst validatePersonalProgramsRow=(key,raw)=>{const v=JSON.parse(raw);if(v.schema!==1||!Array.isArray(v.programs))throw Error("bad programs");return v;};\nconst validatePersonalHistoryRow=(key,raw,programs)=>{const v=JSON.parse(raw);if(v.schema!==1||!Array.isArray(v.attempts)||!programs)throw Error("bad history");return v;};';
const executable = transformed.replace(importBlock, stubs) + "\nexport { valid };";
const module = await import("data:text/javascript;base64," + Buffer.from(executable).toString("base64"));
const snapshot = {schema:1,revision:2,quarantined:false,rows:[["bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[]})],["bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[]})],["bfit-first-pushup-v1","{}"]]};
assert.deepEqual(module.projectShellRows(snapshot).rows.map(x=>x[0]),["bfit-personal-programs-v1","bfit-personal-session-history-v1","bfit-first-pushup-v1"]);
assert.throws(()=>module.valid({...snapshot,rows:[...snapshot.rows,["unknown-key","{}"]]}),/Invalid diagnostic row/);
assert.throws(()=>module.valid({...snapshot,rows:[["bfit-personal-programs-v1","{broken"]]}));
console.log("PASS private Personal authority transform: allowlist, schema validation, projection, fail-closed and idempotence");
