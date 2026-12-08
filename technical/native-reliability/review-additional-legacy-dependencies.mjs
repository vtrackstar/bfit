// Pinned source review, not proof of runtime reachability or writer exclusion.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const decisions=[
  [
    "exercise-library/app.js",
    "a7af4df4bfab002f338bedb16273ed7e59329b05",
    "reference-preferences-and-cache",
    "sessionStorage filter values; localStorage catalog cache; not training evidence",
    "retain reference functionality only after verifying exact key isolation"
  ],
  [
    "exercise-library/glossary.js",
    "fab523c5a1e1731074a056c7d812571ce38d74cd",
    "reference-preferences-and-cache",
    "bfit-reference-visible-v1 preference",
    "private overlay already suppresses preference writes"
  ],
  [
    "guides/50-plus/keep-moving.js",
    "bae8766c9f3cf77576d0e585bafb8dac042d7368",
    "training-controller",
    "bfit-50plus-v1 snapshot and shared ledger report",
    "exclude from four supported Keep Moving entry previews; review direct and cached execution"
  ],
  [
    "guides/50-plus/mobility-regression.test.cjs",
    "d1bc2a45e9091ab4c65efcba5732268683510e47",
    "node-test-fixture",
    "simulated document/storage and safety ledger",
    "exclude fixture from public package"
  ],
  [
    "guides/athleticism/index.html",
    "d5df56bb9f27883303b46b96414e6ed37d16250e",
    "additional-legacy-entry",
    "bfit-ui/completed/session-notes/performance-v2, backup replacement and manual safety",
    "preserve old records; route review required"
  ],
  [
    "guides/conditioning/preview.mjs",
    "06d848c3690da0aba2d63c2554872ef5643bcba1",
    "training-controller",
    "snapshot save and safety ledger report",
    "exclude from supported conditioning entry preview; trace import graph"
  ],
  [
    "guides/foundation/index.html",
    "28db5d35aeb53420f0f4b65d3422d4d942f07578",
    "additional-legacy-entry",
    "foundation-prototype-v1, chapter history and manual safety",
    "preserve old records; route review required"
  ],
  [
    "guides/gamer-fit/index.html",
    "a7fbf0dd19538db089b9f921265b0fad982d36d9",
    "additional-legacy-entry",
    "legacy persistent skills, resume/session preferences, manual safety",
    "preserve old records; route review required"
  ],
  [
    "guides/run-strong/index.html",
    "393d9badee2b9788e53975a51e18ad2dfafe1217",
    "additional-legacy-entry",
    "manual safety indirect writer, no direct snapshot write observed",
    "route review required"
  ],
  [
    "milestones/first-5k/test-interface-flow.cjs",
    "48cd701af81ba7d934bb5e2fa2cc0cd9a7482cd4",
    "node-test-fixture",
    "simulated DOM and localStorage",
    "exclude fixture from public package"
  ],
  [
    "milestones/first-5k/workout.js",
    "85de9f5035ce7b5990439f45c0ce6d9a5242cb07",
    "training-controller",
    "bfit-first-5k-dev-v1 and ledger report, import guard",
    "exclude from supported 5K entry preview"
  ],
  [
    "milestones/first-pistol-squat/guide-preview.js",
    "2b8e305251c4e87698cc955b1baa0b2d66a10074",
    "training-controller",
    "journal storage adapter and indirect ledger writer",
    "exclude from pistol entry preview; trace journal adapter"
  ],
  [
    "milestones/first-pistol-squat/test-preview-dom.cjs",
    "6fa66fbae9e407348e7bdf454c3a6de03e16c1e6",
    "node-test-fixture",
    "simulated DOM and ledger",
    "exclude fixture from public package"
  ],
  [
    "milestones/first-pull-up/test-engine.cjs",
    "4961935954644f53599108d65725f412b85c680a",
    "node-test-fixture",
    "node vm with fake localStorage",
    "exclude fixture from public package"
  ],
  [
    "milestones/test-push-up-pass2-flow.cjs",
    "2cad5ac85b8b576e6d7b2b1d5982b0799eb552d7",
    "node-test-fixture",
    "simulated DOM/storage reset and ledger",
    "exclude fixture from public package"
  ],
  [
    "shared/free-guide-education.js",
    "86dcd1e78859daea8d3763357c720b171fc18643",
    "shared-safety-writer-chain",
    "mounts BFitManualSafety on localStorage",
    "removed from seven private reading overlays; old pages unresolved"
  ],
  [
    "shared/manual-safety.js",
    "f5f5752d5256e7a6058a19e459179e88063af954",
    "shared-safety-writer-chain",
    "ledger.report and resolveOwn, mounts controls",
    "exclude from private overlay; later safety transition needed"
  ],
  [
    "shared/safety-ledger.js",
    "c248702c351b7c883d5daea35eed4e2417f894e4",
    "shared-safety-writer-chain",
    "storage.setItem immutable hold and return events",
    "preserve evidence; no active restoration; never delete ledger"
  ]
];
const inventory=JSON.parse(readFileSync("supported-route-bridge-inventory.json","utf8"));
const source="main-source";
assert.equal(inventory.source,"d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca");
assert.equal(decisions.length,18);
assert.equal(new Set(decisions.map(r=>r[0])).size,18);
assert.deepEqual(decisions.map(r=>r[0]).sort(),inventory.additional.map(r=>r.path).sort());
const reviewed=decisions.map(([path,blob,category,evidence,action])=>{
 const record=inventory.additional.find(r=>r.path===path);
 assert.equal(execFileSync("git",["hash-object",path],{cwd:source,encoding:"utf8"}).trim(),blob);
 assert.equal(createHash("sha256").update(readFileSync(source+"/"+path)).digest("hex"),record.sha256);
 return {...record,blob,category,evidence,action,qualifiedForRelease:false};
});
const counts=Object.fromEntries([...new Set(reviewed.map(r=>r.category))].map(c=>[c,reviewed.filter(r=>r.category===c).length]));
assert.deepEqual(counts,{"reference-preferences-and-cache":2,"training-controller":4,"node-test-fixture":5,"additional-legacy-entry":4,"shared-safety-writer-chain":3});
writeFileSync("additional-legacy-dependency-review.json",JSON.stringify({source:inventory.source,reviewed,counts,sourceChanges:0,legacyWriterExclusionProven:false,restoreAuthorized:false,deploy:false},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({reviewed:reviewed.length,counts,additionalLegacyEntries:reviewed.filter(r=>r.category==="additional-legacy-entry").map(r=>r.path),deploy:false}));
