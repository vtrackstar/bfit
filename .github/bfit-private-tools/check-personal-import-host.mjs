import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const origin = "http://127.0.0.1:8788";
const base = origin + "/bfit/app/";
const candidate = "candidate-archive/candidate";
const review = JSON.parse(readFileSync("candidate-archive/review.json", "utf8"));
const inventory = JSON.parse(readFileSync(candidate + "/app/package-inventory.json", "utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
assert.equal(review.kind, "private-personal-import-candidate");
for (const flag of ["releaseAdmission", "deploy", "accountSync", "paidEntitlements"]) assert.equal(review[flag], false, flag);
assert.equal(review.candidateSeal, hash(readFileSync(candidate + "/app/package-inventory.json")));
const get = path => fetch(base + path, {redirect:"manual", cache:"no-store"});
const required = [
  "app/index.html",
  "app/import.html", "app/import.mjs",
  "app/programs.html", "app/programs.mjs",
  "app/data-transfer.html", "app/data-transfer.mjs"
];
for (const path of required) {
  const response = await get(path);
  assert.equal(response.status, 200, "hosted Personal route missing: " + path);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(response.headers.get("cache-control"), "no-store");
}
for (let i=0; i<inventory.entries.length; i+=12) {
  const batch = inventory.entries.slice(i, i+12);
  await Promise.all(batch.map(async entry => {
    const response = await get(entry.path);
    assert.equal(response.status, 200, "missing hosted candidate asset: " + entry.path);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, entry.bytes, "hosted byte count: " + entry.path);
    assert.equal(hash(bytes), entry.sha256, "hosted SHA-256: " + entry.path);
  }));
}
const api = await fetch(origin + "/bfit/api/guest-release-check", {cache:"no-store"});
assert.equal(api.status, 503, "account/API route must remain denied");
assert((api.headers.get("content-type") || "").includes("application/json"));
const encodedApi = await fetch(origin + "/bfit/%2561pi/guest-release-check", {cache:"no-store"});
assert([404,503].includes(encodedApi.status), "encoded API route must remain denied");
const unknown = await get("no-such-candidate-file.txt");
assert.equal(unknown.status, 404);
console.log("BFIT_PERSONAL_IMPORT_HOST_RUNTIME_PASS " + JSON.stringify({
  files: inventory.entries.length,
  requiredRoutes: required,
  apiDenied: true,
  encodedApiDenied: true,
  releaseAdmission: false,
  deploy: false
}));
