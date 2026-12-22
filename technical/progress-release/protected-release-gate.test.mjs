import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {admit,BASELINE,PINS} from "./protected-release-gate.mjs";
const main="a".repeat(40);
const good={event:"workflow_dispatch",repo:"vtrackstar/bfit",ref:"refs/heads/main",actor:"vtrackstar",triggeringActor:"vtrackstar",expectedMain:main,checkoutSha:main,remoteMain:main,mode:"normal",confirmation:"DEPLOY-BFIT-GUEST-BETA",seal:PINS.normal.seal,deviceDecision:"physical-device-accepted",currentVersion:BASELINE.version};
assert.equal(admit(good).artifactId,17504859233);
assert.equal(admit(good).expectedLiveSeal,BASELINE.seal);
assert.equal(admit({...good,deviceDecision:"owner-approved-closed-beta-device-checks-after-release"}).automaticLegacyRollback,false);
const recovery={...good,mode:"recovery",confirmation:"RECOVER-BFIT-GUEST-BETA",seal:PINS.recovery.seal,currentVersion:"11111111-2222-4333-8444-555555555555"};
assert.equal(admit(recovery).artifactId,17503959978);assert.equal(admit(recovery).expectedLiveSeal,PINS.normal.seal);
for(const [k,v] of Object.entries({event:"pull_request",repo:"fork/bfit",ref:"refs/heads/feature",actor:"other",triggeringActor:"other",expectedMain:"b".repeat(40),checkoutSha:"c".repeat(40),remoteMain:"d".repeat(40),mode:"legacy",confirmation:"yes",seal:PINS.recovery.seal,deviceDecision:"not-reviewed",currentVersion:"bad"}))assert.throws(()=>admit({...good,[k]:v}),undefined,k);
for(const change of [{currentVersion:BASELINE.version},{confirmation:good.confirmation},{seal:PINS.normal.seal},{deviceDecision:"not-reviewed"}])assert.throws(()=>admit({...recovery,...change}));
assert.throws(()=>admit({...good,currentVersion:recovery.currentVersion}));
console.log("PASS protected owner release and separate recovery; rejects PR, fork, branch, other actor, stale main, wrong seal, unapproved device gate and incompatible baseline");

// Retired workflow remains a discoverable, fail-closed entrypoint. Test its
// exact executable block, not a substitute shell script.
const retiredWorkflow=readFileSync(new URL("../../.github/workflows/bfit-personal-import-production.yml",import.meta.url),"utf8");
assert.match(retiredWorkflow,/^permissions: \{\}$/m);
assert.doesNotMatch(retiredWorkflow,/^\s*(?:environment|uses|env|secrets):/m);
assert.doesNotMatch(retiredWorkflow,/\$\{\{|wrangler deploy|curl |https:\/\/api\.cloudflare/i);
assert.equal((retiredWorkflow.match(/^\s+run: \|$/gm)||[]).length,1);
const block=retiredWorkflow.split("        run: |\n")[1].split("\n").map(line=>line.slice(10)).join("\n");
for(const [event,status] of [["pull_request",0],["workflow_dispatch",1],["push",1],["",1]]){
 const result=spawnSync("bash",["-c",block],{encoding:"utf8",env:{PATH:process.env.PATH,GITHUB_EVENT_NAME:event}});
 assert.ifError(result.error);assert.equal(result.status,status,event);assert.match(result.stdout,/No deployment or rollback is performed/);
}
console.log("PASS retired importer production lane rejects dispatch and contains no provider steps");
