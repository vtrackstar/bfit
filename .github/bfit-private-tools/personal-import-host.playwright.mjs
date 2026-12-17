import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { decryptPortableMigrationBundle } from "../../candidate-archive/candidate/shared/personal-migration/encrypted-portable-migration.mjs";
import { inspectPortableMigrationBundle } from "../../candidate-archive/candidate/shared/personal-migration/portable-migration.mjs";

const origin = "http://127.0.0.1:8788";
const basePath = "/bfit/app/";
const pageErrors = [];
const browser = await chromium.launch({headless:true, timeout:20000});
const context = await browser.newContext({acceptDownloads:true, viewport:{width:390,height:844}});
const page = await context.newPage();
try {
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(origin + basePath + "app/import.html");
  await page.locator("#status").waitFor();
  assert.match(await page.locator("#status").textContent(), /Choose a file to begin/);
  await page.goto(origin + basePath + "app/programs.html");
  await page.locator("#status").waitFor();
  await page.locator("#library").waitFor();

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
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    };
    localStorage.setItem("bfit-50plus-v1", JSON.stringify({goals:["balance"]}));
    localStorage.setItem("bfit-safety-v1:hold:123", JSON.stringify({version:1,active:true}));
    localStorage.setItem("bfit-nutrition-v1:owner-1", JSON.stringify({owner:"owner-1",rows:[]}));
    await put("bfit-guest-records-v1","authority","snapshot",{
      schema:1,revision:7,quarantined:false,
      rows:[["bfit-50plus-v1",JSON.stringify({goals:["balance"]})]]
    });
    await put("bfit-display-preferences-v1","display","training-focus",JSON.stringify({schema:1,revision:2}));
    await put("bfit-local-public-unconfirmed-v1","drafts","first-5k",{schema:1,action:{method:"start"}});
    await put("bfit-fixture-cohort-metadata","state","current",{authoritative:true,revision:1,active:null,selected:[],retained:[],history:{},everCommitted:[],staging:[]});
    return {databases:(await indexedDB.databases()).map(x=>x.name),localKeys:Object.keys(localStorage)};
  });
  assert.equal(seeded.databases.length,4);
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("read successfully"));
  assert.equal(await page.locator("#record-count").textContent(),"7");
  assert.equal(await page.locator("#collection-count").textContent(),"5");
  await page.locator("#passphrase").fill("BFit private backup phrase 2026");
  await page.locator("#passphrase-confirm").fill("BFit private backup phrase 2026");
  await page.locator("#export").click();
  await page.locator("#download-ready a").waitFor({state:"visible"});
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#download-ready a").click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(),/^bfit-personal-encrypted-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();
  const envelope = JSON.parse(readFileSync(file,"utf8"));
  assert.equal(envelope.format,"bfit.personal.encrypted-portable-migration");
  assert.equal(envelope.cipher,"AES-256-GCM");
  assert.equal(envelope.kdf,"PBKDF2-SHA-256");
  assert.equal(envelope.iterations,310000);
  const bundle = await decryptPortableMigrationBundle(envelope,"BFit private backup phrase 2026");
  const verification = await inspectPortableMigrationBundle(bundle,{targetOrigin:origin});
  assert.equal(verification.valid,true);
  assert.equal(bundle.records.length,7);
  assert.equal(bundle.source.origin,origin);
  assert.equal(bundle.integrity.algorithm,"sha256");
  assert.equal(bundle.records.some(record=>record.collection==="legacy.localStorage"&&record.id==="bfit-safety-v1:hold:123"),true);
  assert.equal(bundle.records.some(record=>record.collection==="legacy.localStorage"&&record.id==="bfit-nutrition-v1:owner-1"),true);
  assert.equal(bundle.records.some(record=>record.collection==="legacy.indexeddb.bfit-fixture-cohort-metadata.state"&&record.id==="s:current"),true);
  assert.equal(bundle.records.some(record=>record.collection==="legacy.indexeddb.bfit-guest-records-v1.authority"&&record.payload.value.revision===7),true);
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
          const tx = db.transaction(storeName,"readonly"), request = tx.objectStore(storeName).get(key);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      } finally { db.close(); }
    };
    return {
      localValue:localStorage.getItem("bfit-50plus-v1"),
      safetyValue:localStorage.getItem("bfit-safety-v1:hold:123"),
      nutritionValue:localStorage.getItem("bfit-nutrition-v1:owner-1"),
      databases:(await indexedDB.databases()).map(x=>x.name).sort(),
      authority:await read("bfit-guest-records-v1","authority","snapshot"),
      focus:await read("bfit-display-preferences-v1","display","training-focus"),
      draft:await read("bfit-local-public-unconfirmed-v1","drafts","first-5k"),
      cohort:await read("bfit-fixture-cohort-metadata","state","current")
    };
  });
  assert.equal(afterDownload.localValue,JSON.stringify({goals:["balance"]}));
  assert.equal(afterDownload.safetyValue,JSON.stringify({version:1,active:true}));
  assert.equal(afterDownload.nutritionValue,JSON.stringify({owner:"owner-1",rows:[]}));
  assert.deepEqual(afterDownload.databases,seeded.databases.sort());
  assert.equal(afterDownload.authority.revision,7);
  assert.equal(afterDownload.authority.rows.length,1);
  assert.equal(afterDownload.focus,JSON.stringify({schema:1,revision:2}));
  assert.deepEqual(afterDownload.draft,{schema:1,action:{method:"start"}});
  assert.deepEqual(afterDownload.cohort,{authoritative:true,revision:1,active:null,selected:[],retained:[],history:{},everCommitted:[],staging:[]});

  await page.evaluate(() => localStorage.setItem("bfit-new-unmapped-v1","keep-me"));
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("compatibility check"));
  assert.equal(await page.locator("#export").isDisabled(),true);
  assert.equal(await page.locator("#held").isVisible(),true);
  assert.equal(await page.locator("#result").textContent(),"");
  assert.deepEqual(pageErrors,[]);
  console.log("BFIT_PERSONAL_IMPORT_WORKER_BROWSER_PASS: import/program/backup pages, CSP-protected encrypted export, unlock, integrity verification, no source writes, and unknown-key hold.");
} finally {
  await context.close();
  await browser.close();
}
