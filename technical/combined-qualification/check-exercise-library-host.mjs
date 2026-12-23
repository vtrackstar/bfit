import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const target = process.env.HOST_TARGET || "rehearsal";
assert(["rehearsal", "production"].includes(target));
const origin = process.env.HOST_ORIGIN || "http://127.0.0.1:8787";
const base = origin + "/bfit/app/";
const candidate = "athlete-first-package/candidate";
const inventory = JSON.parse(readFileSync(candidate + "/app/package-inventory.json", "utf8"));
const review = JSON.parse(readFileSync("athlete-first-package/review.json", "utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

// The rehearsal Worker is intended for public beta testers; a Cloudflare Access login redirect is a release-blocking failure.
if (process.env.HOST_ORIGIN) {
  const parsedOrigin = new URL(origin);
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(parsedOrigin.hostname);
  const expectedOrigin = target === "production" ? review.origin : review.stagingOrigin;
  if (!localHost) assert.equal(parsedOrigin.origin, expectedOrigin, "hosted package must be checked against the selected Worker");
  const probe = await fetch(new URL("app/index.html", base), { redirect: "manual", cache: "no-store" });
  assert.equal(probe.status, 200, "public beta host must not redirect to Cloudflare Access or another login");
}
const get = async path => {
  const initial = new URL(path, base);
  const response = await fetch(initial, { redirect: "manual", cache: "no-store" });
  if (![301, 302, 303, 307, 308].includes(response.status)) return response;
  const location = response.headers.get("location");
  assert(location, "hosted asset redirect must include a Location header");
  const target = new URL(location, initial);
  assert.equal(target.origin, new URL(origin).origin, "hosted asset redirect must remain same-origin");
  assert(target.pathname.startsWith("/bfit/app/"), "hosted asset redirect must remain inside the guest app path");
  const redirected = await fetch(target, { redirect: "manual", cache: "no-store" });
  assert(![301, 302, 303, 307, 308].includes(redirected.status), "hosted asset must not redirect more than once");
  return redirected;
};

const libraryRehearsal=review.kind==="private-exercise-library-candidate";
assert(review.kind==="private-personal-import-candidate"||libraryRehearsal);
if(libraryRehearsal){
 assert.equal(target,"rehearsal");
 assert.equal(review.parentSeal,"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca");
 assert.equal(review.deploy,false);
 assert.equal(review.releaseAdmission,false);
 assert.equal(inventory.entries.length,236);
 assert.equal(review.baselineReviewRequired,true);
 assert.equal(hash(readFileSync(candidate+"/app/package-inventory.json")),review.candidateSeal);
}
assert.equal(review.stagingOrigin, "https://bfit-host-rehearsal.trainwithbfit.workers.dev");
assert.deepEqual(review.allowedOrigins, ["https://bfit-app.trainwithbfit.workers.dev", "https://bfit-host-rehearsal.trainwithbfit.workers.dev"]);
if (target === "rehearsal") {
  assert.equal(review.releaseAdmission, false);
  assert.equal(review.deploy, false);
} else {
  assert.equal(review.releaseAdmission, true);
  assert.equal(review.deploy, true);
  assert.equal(review.productionApproval?.confirmation, "DEPLOY-BFIT-GUEST-BETA");
  // Closed-beta deployment precedes physical-device CBT; acceptance is intentionally post-deployment.
  assert.equal(review.productionApproval?.acceptanceStage, "closed-beta-cbt-after-deployment");
  assert(review.productionApproval?.runId && review.productionApproval?.actor);
}
assert.equal(review.accountSync, false);
assert.equal(review.paidEntitlements, false);
assert.equal(inventory.entries.length, review.stats.files);

const indexResponse = await get("app/index.html");
assert.equal(indexResponse.status, 200);
const index = await indexResponse.text();
const start = index.indexOf('<nav class="navigation"');
const end = index.indexOf("</nav>", start);
assert(start >= 0 && end >= 0, "primary navigation missing");
const nav = index.slice(start, end + 6);
assert.equal((nav.match(/data-tab=/g) || []).length, 4);
for (const tab of ["Today", "Train", "Progress", "More"]) assert(nav.includes('data-tab="' + tab + '"'), "missing " + tab);
assert(!["Home", "Personal", "Learn"].some(tab => nav.includes('data-tab="' + tab + '"')));
assert(index.toLowerCase().includes("nutrition") && index.toLowerCase().includes("offline"));

for (const path of [
  "app/import.html", "app/import.mjs", "app/programs.html", "app/programs.mjs",
  "runtime/guest-record-authority.mjs",
  "shared/workout-import/guest-authority-snapshot-validator.mjs",
  "shared/workout-import/personal-records.mjs",
  "app/native-recovery-review.mjs", "app/routine-record-review.mjs"
]) assert.equal((await get(path)).status, 200, "missing hosted authority/import asset " + path);

const worker = await get("install-worker.js");
assert.equal(worker.status, 200);
assert.equal(worker.headers.get("service-worker-allowed"), "/bfit/app/");
const nutrition = await get("nutrition/full-session-preview.html");
assert.equal(nutrition.status, 200);
const nutritionCsp = nutrition.headers.get("content-security-policy") || "";
assert(nutritionCsp.includes("frame-ancestors 'self'"));
assert(!nutritionCsp.includes("frame-ancestors 'none'"));

const api = await fetch(origin + "/bfit/api/guest-release-check", { cache: "no-store" });
assert.equal(api.status, 503, "guest API must remain denied");
const encodedApi = await fetch(origin + "/bfit/%2561pi/guest-release-check", { cache: "no-store" });
assert([404, 503].includes(encodedApi.status), "encoded API path must never reach a public API");
assert.equal((await get("this-path-must-not-exist.txt")).status, 404);

const first = readFileSync(candidate + "/install-worker.js", "utf8").split("\n", 1)[0];
const cohort = JSON.parse(first.slice("const COHORT=".length, -1));
assert.equal(cohort.id, review.cohort.id);
assert(cohort.entries.some(entry => entry.path === "runtime/guest-record-authority.mjs"));
assert(cohort.entries.some(entry => entry.path === "shared/workout-import/guest-authority-snapshot-validator.mjs"));
assert(cohort.entries.some(entry => entry.path === "shared/workout-import/personal-records.mjs"));
if(libraryRehearsal){
 const paths=["index.html","catalog.json","app.js","catalog-feed.js","feed-config.js","glossary.js"].map(n=>"exercise-library/"+n);
 assert(paths.every(path=>cohort.entries.some(entry=>entry.path===path)));
 assert.equal(cohort.entries.length,181);
 const shell=await get("app/shell.mjs");assert.equal(shell.status,200);
 assert.equal((await shell.text()).split('"Find an exercise","../exercise-library/index.html"').length,3);
 const page=await get("exercise-library/index.html");assert.equal(page.status,200);
 const html=await page.text();assert(html.includes("Back to BFit App"));
 const response=await get("exercise-library/catalog.json");assert.equal(response.status,200);
 const catalog=await response.json();
 assert.equal(catalog.entries.length,264);
 assert.equal(catalog.entries.filter(e=>!/^WITHHELD/.test(e.readiness)).length,263);
 const embedded=html.match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/);
 assert(embedded);assert.deepEqual(JSON.parse(embedded[1]),catalog);
}

let verified = 0;
for (let i = 0; i < inventory.entries.length; i += 12) {
  const batch = inventory.entries.slice(i, i + 12);
  const paths = await Promise.all(batch.map(async entry => {
    // Cloudflare's global static-asset layer can briefly serve the previous object's
    // bytes immediately after a Worker deployment. Retry propagation, but only pass
    // when the response exactly matches the qualified package's byte count and hash.
    const remoteProduction = target === "production" && process.env.HOST_ORIGIN;
    const attempts = remoteProduction ? 40 : 1;
    let last = "no response";
    for (let attempt = 0; attempt < attempts; attempt++) {
      const response = await get(entry.path);
      if (response.status === 200) {
        const bytes = Buffer.from(await response.arrayBuffer());
        const actualHash = hash(bytes);
        if (bytes.length === entry.bytes && actualHash === entry.sha256) return entry.path;
        last = `HTTP 200, bytes ${bytes.length}/${entry.bytes}, sha256 ${actualHash}/${entry.sha256}`;
      } else {
        last = `HTTP ${response.status}`;
      }
      if (attempt + 1 < attempts) await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.fail(`hosted asset did not converge to the qualified package: ${entry.path} (${last})`);
  }));
  verified += paths.length;
}
console.log("BFIT_PERSONAL_IMPORT_HOST_RUNTIME_PASS " + JSON.stringify({
  target,
  files: verified,
  offlineAssets: cohort.entries.length,
  productionOwnedAuthority: true,
  importer: true,
  programsLibrary: true,
  nutrition: true,
  apiDenied: true,
  encodedApiDenied: true,
  unknownPath404: true,
  releaseAdmission: review.releaseAdmission,
  deploy: review.deploy
}));
