import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Exercise current protected admission and the actual retired entrypoint shell.
import "../progress-release/protected-release-gate.test.mjs";
const prepare = readFileSync("technical/combined-qualification/prepare-personal-import-host.py", "utf8");
const hostCheck = readFileSync("technical/combined-qualification/check-personal-import-host.mjs", "utf8");

// Preserve legacy host-layout assertions for nondeploying historical rehearsals.
// The retired workflow's original executable-contract assertions remain in the
// accepted main history; they must not require reintroducing legacy deployment.
assert(prepare.includes('if target == "rehearsal":'));
assert(prepare.includes('assert review["releaseAdmission"] is False'));
assert(prepare.includes('assert review["deploy"] is False'));
assert(prepare.includes('assert review["releaseAdmission"] is True'));
assert(prepare.includes('assert review["deploy"] is True'));
assert(prepare.includes('approval.get("acceptanceStage") == "closed-beta-cbt-after-deployment"'), "host preparation must allow deployment before device CBT");
assert(prepare.includes('"run_worker_first": ["/bfit/api/*", "/bfit/app/*"]'), "all guest app assets must be routed through the Worker asset binding before static fallback");
assert(!prepare.includes('approval.get("deviceAcceptance")'), "physical-device acceptance must not gate deployment");
assert(hostCheck.includes('if (target === "rehearsal")'));
assert(hostCheck.includes('assert.equal(review.releaseAdmission, false)'));
assert(hostCheck.includes('assert.equal(review.deploy, false)'));
assert(hostCheck.includes('assert.equal(review.releaseAdmission, true)'));
assert(hostCheck.includes('assert.equal(review.deploy, true)'));
assert(hostCheck.includes('review.productionApproval?.acceptanceStage, "closed-beta-cbt-after-deployment"'), "runtime verifier must preserve post-deployment CBT stage");
assert(!hostCheck.includes("deviceAcceptance"), "physical-device acceptance must not gate deployment");
assert(readFileSync("docs/BFIT-PERSONAL-IMPORT-IPHONE-ACCEPTANCE.md", "utf8").includes("post-deployment CBT"), "physical-device acceptance must be documented as post-deployment CBT");
console.log("PASS historical importer host-layout admission and device-stage checks; current protected release and retired entrypoint contract");
