import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium, webkit } from "playwright";
import { decryptPortableMigrationBundle } from "./encrypted-portable-migration.mjs";
import { inspectPortableMigrationBundle } from "./portable-migration.mjs";

const root = resolve("artifacts/personal-import-package/candidate");
const basePath = "/bfit/app/";
const type = path => ({ html:"text/html; charset=utf-8", mjs:"text/javascript; charset=utf-8", js:"text/javascript; charset=utf-8", json:"application/json", css:"text/css" })[path.toLowerCase().split(".").pop()] ?? "application/octet-stream";
const server = createServer((request, response) => {
  const pathname = new URL(request.url, "http://127.0.0.1").pathname;
  if (!pathname.startsWith(basePath)) { response.writeHead(404).end(); return; }
  const relative = decodeURIComponent(pathname.slice(basePath.length));
  const file = resolve(root, relative);
  if (file !== root && !file.startsWith(root + sep)) { response.writeHead(403).end(); return; }
  try {
    if (!statSync(file).isFile()) throw Error("not a file");
    response.writeHead(200, { "Content-Type": type(file), "Cache-Control": "no-store" });
    response.end(readFileSync(file));
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const engine = process.env.BFIT_IMPORT_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch({ headless: true, timeout: 20000 });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 } });
const origin = "http://127.0.0.1:" + server.address().port;
const page = await context.newPage();
try {
  page.on("pageerror", error => console.error("BACKUP_PAGE_ERROR", error.message));
  await page.goto(origin + basePath + "app/data-transfer.html");
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("read successfully"));
  const mobileLayout = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  assert.equal(mobileLayout.content <= mobileLayout.viewport, true, "Backup page must not overflow a 390px mobile viewport");
  const seeded = await page.evaluate(async () => {
    const open = (name, storeName) => new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const put = async (name, storeName, key, value) => {
      const db = await open(name, storeName);
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, "readwrite");
          tx.objectStore(storeName).put(value, key);
          tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    };
    localStorage.setItem("bfit-50plus-v1", JSON.stringify({ goals: ["balance"] }));
    localStorage.setItem("bfit-safety-v1:hold:123", JSON.stringify({ version: 1, active: true }));
    localStorage.setItem("bfit-nutrition-v1:owner-1", JSON.stringify({ owner: "owner-1", rows: [] }));
    await put("bfit-guest-records-v1", "authority", "snapshot", {
      schema: 1, revision: 7, quarantined: false,
      rows: [["bfit-50plus-v1", JSON.stringify({ goals: ["balance"] })]]
    });
    await put("bfit-display-preferences-v1", "display", "training-focus", JSON.stringify({ schema: 1, revision: 2 }));
    await put("bfit-local-public-unconfirmed-v1", "drafts", "first-5k", { schema: 1, action: { method: "start" } });
    await put("bfit-fixture-cohort-metadata", "state", "current", { authoritative: true, revision: 1, active: null, selected: [], retained: [], history: {}, everCommitted: [], staging: [] });
    return { databases: (await indexedDB.databases()).map(x => x.name), localKeys: Object.keys(localStorage) };
  });
  assert.equal(seeded.databases.length, 4);
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("read successfully"));
  assert.equal(await page.locator("#record-count").textContent(), "7");
  assert.equal(await page.locator("#collection-count").textContent(), "5");
  await page.locator("#passphrase").fill("BFit private backup phrase 2026");
  await page.locator("#passphrase-confirm").fill("BFit private backup phrase 2026");
  await page.locator("#export").click();
  await page.locator("#download-ready a").waitFor({ state: "visible" });
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#download-ready a").click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^bfit-personal-encrypted-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();
  const envelope = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(envelope.format, "bfit.personal.encrypted-portable-migration");
  assert.equal(envelope.cipher, "AES-256-GCM");
  assert.equal(envelope.kdf, "PBKDF2-SHA-256");
  assert.equal(envelope.iterations, 310000);
  const bundle = await decryptPortableMigrationBundle(envelope, "BFit private backup phrase 2026");
  const verification = await inspectPortableMigrationBundle(bundle, { targetOrigin: origin });
  assert.equal(verification.valid, true);
  assert.equal(bundle.records.length, 7);
  assert.equal(bundle.source.origin, origin);
  assert.equal(bundle.integrity.algorithm, "sha256");
  assert.equal(bundle.records.some(record => record.collection === "legacy.localStorage" && record.id === "bfit-safety-v1:hold:123"), true);
  assert.equal(bundle.records.some(record => record.collection === "legacy.localStorage" && record.id === "bfit-nutrition-v1:owner-1"), true);
  assert.equal(bundle.records.some(record => record.collection === "legacy.indexeddb.bfit-fixture-cohort-metadata.state" && record.id === "s:current"), true);
  assert.equal(bundle.records.some(record => record.collection === "legacy.indexeddb.bfit-guest-records-v1.authority" && record.payload.value.revision === 7), true);
  await page.locator("#backup-file").setInputFiles(file);
  await page.locator("#unlock-passphrase").fill("wrong passphrase");
  await page.locator("#verify").click();
  await page.waitForFunction(() => document.querySelector("#verify-result")?.textContent.includes("could not be verified"));
  await page.locator("#unlock-passphrase").fill("BFit private backup phrase 2026");
  await page.locator("#verify").click();
  await page.waitForFunction(() => document.querySelector("#verify-result")?.textContent.includes("Backup verified"));
  const afterDownload = await page.evaluate(async () => {
    const read = async (database, storeName, key) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(database);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, "readonly"), request = tx.objectStore(storeName).get(key);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      } finally { db.close(); }
    };
    return {
      localValue: localStorage.getItem("bfit-50plus-v1"),
      safetyValue: localStorage.getItem("bfit-safety-v1:hold:123"),
      nutritionValue: localStorage.getItem("bfit-nutrition-v1:owner-1"),
      databases: (await indexedDB.databases()).map(x => x.name).sort(),
      authority: await read("bfit-guest-records-v1", "authority", "snapshot"),
      focus: await read("bfit-display-preferences-v1", "display", "training-focus"),
      draft: await read("bfit-local-public-unconfirmed-v1", "drafts", "first-5k"),
      cohort: await read("bfit-fixture-cohort-metadata", "state", "current")
    };
  });
  assert.equal(afterDownload.localValue, JSON.stringify({ goals: ["balance"] }));
  assert.equal(afterDownload.safetyValue, JSON.stringify({ version: 1, active: true }));
  assert.equal(afterDownload.nutritionValue, JSON.stringify({ owner: "owner-1", rows: [] }));
  assert.deepEqual(afterDownload.databases, seeded.databases.sort());
  assert.equal(afterDownload.authority.revision, 7);
  assert.equal(afterDownload.authority.rows.length, 1);
  assert.equal(afterDownload.focus, JSON.stringify({ schema: 1, revision: 2 }));
  assert.deepEqual(afterDownload.draft, { schema: 1, action: { method: "start" } });
  assert.deepEqual(afterDownload.cohort, { authoritative: true, revision: 1, active: null, selected: [], retained: [], history: {}, everCommitted: [], staging: [] });

  await page.evaluate(() => localStorage.setItem("bfit-new-unmapped-v1", "keep-me"));
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("compatibility check"));
  assert.equal(await page.locator("#export").isDisabled(), true);
  assert.equal(await page.locator("#held").isVisible(), true);
  assert.equal(await page.locator("#result").textContent(), "");
  console.log("PASS browser backup page " + (process.env.BFIT_IMPORT_BROWSER || "chromium") + ": storage inventory, AES-256-GCM encrypted download, passphrase unlock, integrity verification, no source writes, unknown-key hold.");
} finally {
  await context.close();
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
