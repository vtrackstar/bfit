import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium, webkit } from "playwright";

const root = resolve("artifacts/personal-import-package/candidate");
assert(existsSync(join(root, "runtime/guest-record-authority.mjs")), "sealed candidate authority module is required");
const origin = "https://bfit-app.trainwithbfit.workers.dev";
const browserType = process.env.BFIT_IMPORT_BROWSER === "webkit" ? webkit : chromium;
const browser = await browserType.launch({ headless: true });

async function openIsolatedAuthorityPage() {
  const context = await browser.newContext();
  const diagnostics = { responses: [], failures: [] };
  context.on("requestfailed", request => diagnostics.failures.push(request.url() + " :: " + request.failure()?.errorText));
  context.on("response", response => { if (response.url().startsWith(origin + "/bfit/app/")) diagnostics.responses.push(response.status() + " " + response.url()); });
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || !url.pathname.startsWith("/bfit/app/")) { await route.continue(); return; }
    const relative = url.pathname.replace(/^\/bfit\/app\//, "");
    if (relative === "authority-transaction-test.html" || relative === "app/import.html") {
      await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><meta charset=utf-8><title>Authority transaction test</title><body>ready</body>" });
      return;
    }
    const file = join(root, relative);
    if (!file.startsWith(root + "/") || !existsSync(file)) { await route.fulfill({ status: 404, body: "Not found" }); return; }
    const type = relative.endsWith(".js") || relative.endsWith(".mjs") ? "text/javascript; charset=utf-8" : "application/octet-stream";
    await route.fulfill({ status: 200, contentType: type, path: file });
  });
  const page = await context.newPage();
  await page.goto(origin + "/bfit/app/app/import.html");
  assert.equal(await page.evaluate(() => isSecureContext), true);
  try { await page.evaluate(async () => { await import("/bfit/app/runtime/guest-record-authority.mjs"); }); }
  catch (error) { throw new Error("Production authority module import failed. Responses: " + diagnostics.responses.join(" | ") + ". Failed requests: " + diagnostics.failures.join(" | ") + ". Cause: " + error.message); }
  return { context, page };
}

const firstEvent = { version: 1, id: "abcdefghijklmnop", source: "first-push-up", scope: "local", day: "2026-12-17" };
const secondEvent = { version: 1, id: "qrstuvwxyzabcdef", source: "first-push-up", scope: "local", day: "2026-12-17" };

try {
  {
    const { context, page } = await openIsolatedAuthorityPage();
    try {
      const initialized = await page.evaluate(async () => await (await import("/bfit/app/runtime/guest-record-authority.mjs")).initializeGuestAuthority(indexedDB, { confirmed: true }));
      assert.equal(initialized.status, "fresh-guest-ready");
      const sidecars = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectAdmissionFixture(indexedDB)));
      assert.equal(sidecars.admission.kind, "fresh-local");
      assert.equal(sidecars.admission.releaseAdmission, false);
      assert.equal(sidecars.conflict, null, "fresh authority has no external conflict sidecar");
      const first = await page.evaluate(async event => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 0, decide(storage) { storage.setItem("bfit-safety-v1:hold:abcdefghijklmnop", JSON.stringify(event)); return { ok: true }; } });
      }, firstEvent);
      assert.equal(first.ok, true);
      assert.equal(first.revision, 1);
      const postWriteSidecars = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectAdmissionFixture(indexedDB)));
      assert.equal(postWriteSidecars.admission.kind, "fresh-local", "admission sidecar must survive a successful authority mutation");
      assert.equal(postWriteSidecars.admission.releaseAdmission, false);
      assert.equal(postWriteSidecars.conflict, null);
      const second = await page.evaluate(async event => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 0, allowStaleSafety: true, decide(storage) { storage.setItem("bfit-safety-v1:hold:qrstuvwxyzabcdef", JSON.stringify(event)); return { ok: true }; } });
      }, secondEvent);
      assert.equal(second.ok, true, "stale Safety action may append a new event");
      assert.equal(second.revision, 2);
      const before = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectGuestAuthority(indexedDB)).snapshot);
      const overwrite = await page.evaluate(async event => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 0, allowStaleSafety: true, decide(storage) { storage.setItem("bfit-safety-v1:hold:abcdefghijklmnop", JSON.stringify({ ...event, day: "2026-12-18" })); return { ok: true }; } });
      }, firstEvent);
      assert.equal(overwrite.ok, false, "stale Safety overwrite must fail closed");
      const after = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectGuestAuthority(indexedDB)).snapshot);
      assert.equal(after.quarantined, true, "rejected stale overwrite quarantines the authority for review");
      const original = after.rows.find(([key]) => key === "bfit-safety-v1:hold:abcdefghijklmnop");
      assert.equal(original[1], JSON.stringify(firstEvent), "rejected overwrite must preserve original event bytes");
      assert.equal(before.rows.find(([key]) => key === "bfit-safety-v1:hold:abcdefghijklmnop")[1], original[1]);
    } finally { await context.close(); }
  }
  {
    const { context, page } = await openIsolatedAuthorityPage();
    try {
      await page.evaluate(async () => await (await import("/bfit/app/runtime/guest-record-authority.mjs")).initializeGuestAuthority(indexedDB, { confirmed: true }));
      await page.evaluate(async event => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 0, decide(storage) { storage.setItem("bfit-safety-v1:hold:abcdefghijklmnop", JSON.stringify(event)); return { ok: true }; } });
      }, firstEvent);
      const deletion = await page.evaluate(async () => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 0, allowStaleSafety: true, decide(storage) { storage.removeItem("bfit-safety-v1:hold:abcdefghijklmnop"); return { ok: true }; } });
      });
      assert.equal(deletion.ok, false, "stale Safety deletion must fail closed");
      const after = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectGuestAuthority(indexedDB)).snapshot);
      assert.equal(after.quarantined, true);
      assert.equal(after.rows.find(([key]) => key === "bfit-safety-v1:hold:abcdefghijklmnop")[1], JSON.stringify(firstEvent));
    } finally { await context.close(); }
  }
  {
    const { context, page } = await openIsolatedAuthorityPage();
    try {
      await page.evaluate(async () => await (await import("/bfit/app/runtime/guest-record-authority.mjs")).initializeGuestAuthority(indexedDB, { confirmed: true }));
      const failed = await page.evaluate(async event => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 0, decide(storage) {
          storage.setItem("bfit-safety-v1:hold:qrstuvwxyzabcdef", JSON.stringify(event));
          return { ok: false, error: "simulated downstream rejection" };
        } });
      }, secondEvent);
      assert.equal(failed.ok, false);
      assert.equal(failed.quarantined, true, "failed partial mutation must quarantine for review");
      const after = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectGuestAuthority(indexedDB)).snapshot);
      assert.equal(after.quarantined, true);
      assert.equal(after.rows.some(([key]) => key === "bfit-safety-v1:hold:qrstuvwxyzabcdef"), false, "failed staged Safety event must not persist");
      assert.equal(after.revision, 1, "quarantine state is revisioned without persisting staged rows");
    } finally { await context.close(); }
  }
  {
    const { context, page } = await openIsolatedAuthorityPage();
    try {
      await page.evaluate(async () => await (await import("/bfit/app/runtime/guest-record-authority.mjs")).initializeGuestAuthority(indexedDB, { confirmed: true }));
      const receipt = { id: "00000000-0000-4000-8000-000000000001", action: "save-personal-program" };
      const first = await page.evaluate(async receipt => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 0, receipt, decide() { return { ok: true }; } });
      }, receipt);
      assert.equal(first.ok, true);
      assert.equal(first.revision, 1);
      const duplicate = await page.evaluate(async receipt => {
        const m = await import("/bfit/app/runtime/guest-record-authority.mjs");
        return m.mutateGuestAuthority(indexedDB, { expectedRevision: 1, receipt, decide(storage) { storage.setItem("bfit-safety-v1:hold:qrstuvwxyzabcdef", JSON.stringify({ version: 1, id: "qrstuvwxyzabcdef", source: "first-push-up", scope: "local", day: "2026-12-17" })); return { ok: true }; } });
      }, receipt);
      assert.equal(duplicate.ok, false, "duplicate receipt must prevent replay");
      const after = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectGuestAuthority(indexedDB)).snapshot);
      assert.equal(after.revision, 1, "duplicate receipt must not advance the revision");
      assert.equal(after.rows.filter(([key]) => key.startsWith("bfit-fixture-receipt:")).length, 1);
      assert.equal(after.rows.some(([key]) => key === "bfit-safety-v1:hold:qrstuvwxyzabcdef"), false, "duplicate action callback must not run");
    } finally { await context.close(); }
  }

  {
    const { context, page } = await openIsolatedAuthorityPage();
    try {
      await page.evaluate(async () => await (await import("/bfit/app/runtime/guest-record-authority.mjs")).initializeGuestAuthority(indexedDB, { confirmed: true }));
      await page.evaluate(async () => {
        const source = `bfit-guest-records-v1|${location.origin}|/bfit/app/app/index.html`;
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
        const legacyObservation = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        const db = await new Promise((resolve, reject) => {
          const request = indexedDB.open("bfit-guest-records-v1", 1);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        await new Promise((resolve, reject) => {
          const tx = db.transaction("authority", "readwrite", { durability: "strict" });
          const store = tx.objectStore("authority");
          const request = store.get("authority-admission-v1");
          request.onsuccess = () => {
            const admission = request.result;
            admission.destinationObservation = legacyObservation;
            store.put(admission, "authority-admission-v1");
          };
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error ?? new Error("legacy admission fixture failed"));
        });
        db.close();
      });
      const inspection = await page.evaluate(async () => (await (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectGuestAuthority(indexedDB)));
      assert.equal(inspection.status, "ready", "legacy shell-page admission must remain valid from the importer route");
      assert.equal(inspection.snapshot.revision, 0);
    } finally { await context.close(); }
  }
  console.log("PASS production IndexedDB authority: bootstrap and same-transaction readback, revisioned mutation, append-only stale Safety writes, overwrite/deletion rejection");
} finally { await browser.close(); }