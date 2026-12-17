import { inspectLegacyBrowserStorage, createLegacyBrowserExport } from "../shared/personal-migration/browser-legacy-export.mjs";
import { encryptPortableMigrationBundle, decryptPortableMigrationBundle, createEncryptedMigrationDownload } from "../shared/personal-migration/encrypted-portable-migration.mjs";
import { inspectPortableMigrationBundle } from "../shared/personal-migration/portable-migration.mjs";

const byId = id => document.getElementById(id);
const status = byId("status"), summary = byId("summary"), held = byId("held");
const exportButton = byId("export"), verifyButton = byId("verify");
const exportResult = byId("result"), verifyResult = byId("verify-result");
const collections = byId("collections"), downloadReady = byId("download-ready");
const passphrase = byId("passphrase"), confirmation = byId("passphrase-confirm");
let activeDownload = null;
const backupFile = byId("backup-file"), unlockPassphrase = byId("unlock-passphrase");
let inventoryReady = false;

function showInventory(inventory) {
  byId("record-count").textContent = String(inventory.recordCount);
  const groups = Object.entries(inventory.recordCountsByCollection);
  byId("collection-count").textContent = String(groups.length);
  collections.replaceChildren(...groups.map(([name, count]) => {
    const item = document.createElement("li");
    item.textContent = name.replace(/^legacy\./, "").replaceAll(".", " · ") + ": " + count;
    return item;
  }));
  summary.classList.remove("hidden");
}
function updateExportControl() {
  const valid = inventoryReady && [...passphrase.value].length >= 12 &&
    passphrase.value === confirmation.value;
  exportButton.disabled = !valid;
  if (inventoryReady) exportButton.textContent = valid
    ? "Prepare encrypted BFit backup"
    : "Enter and confirm a 12+ character passphrase";
}
function updateVerifyControl() {
  const file = backupFile.files?.[0];
  verifyButton.disabled = !(file && file.size <= 40_000_000 && [...unlockPassphrase.value].length >= 12);
}
passphrase.addEventListener("input", updateExportControl);
confirmation.addEventListener("input", updateExportControl);
backupFile.addEventListener("change", updateVerifyControl);
unlockPassphrase.addEventListener("input", updateVerifyControl);

async function initialize() {
  exportButton.disabled = true;
  verifyButton.disabled = true;
  try {
    const inspection = await inspectLegacyBrowserStorage();
    if (inspection.inventory) showInventory(inspection.inventory);
    if (!inspection.ready) {
      status.textContent = "Some saved BFit data needs a compatibility check before a complete backup can be made.";
      held.classList.remove("hidden");
      byId("held-copy").textContent = inspection.held.length +
        " storage item(s) could not be safely matched to the known BFit record formats. Nothing was changed. Keep this browser data in place and contact Coach Bryan before clearing site data or changing devices.";
      exportButton.textContent = "Backup needs review";
      return;
    }
    inventoryReady = true;
    status.textContent = "The known BFit records were read successfully. No records were changed.";
    updateExportControl();
    updateVerifyControl();
  } catch {
    status.textContent = "BFit could not inspect this browser's saved records. Nothing was changed.";
    held.classList.remove("hidden");
    byId("held-copy").textContent = "Keep this browser data in place. Do not clear site data or switch hosts until the records can be checked.";
    exportButton.textContent = "Backup unavailable";
  }
}

exportButton.addEventListener("click", async () => {
  if (exportButton.disabled || !inventoryReady) return;
  exportButton.disabled = true;
  verifyButton.disabled = true;
  exportButton.textContent = "Preparing encrypted backup…";
  exportResult.textContent = "Reading records and encrypting the backup. Keep this page open.";
  try {
    const exported = await createLegacyBrowserExport();
    const envelope = await encryptPortableMigrationBundle(exported.bundle, passphrase.value);
    activeDownload?.revoke();
    const prepared = createEncryptedMigrationDownload(envelope);
    activeDownload = prepared;
    const link = document.createElement("a");
    link.href = prepared.url;
    link.download = prepared.filename;
    link.textContent = "Save encrypted BFit backup";
    downloadReady.replaceChildren(link);
    downloadReady.classList.remove("hidden");
    setTimeout(() => prepared.revoke(), 10 * 60 * 1000);
    exportResult.textContent = "Your encrypted backup is ready (" + exported.inventory.recordCount +
      " records). Tap Save encrypted BFit backup below. Store the passphrase separately. Your original records are unchanged.";
    passphrase.value = "";
    confirmation.value = "";
  } catch (error) {
    exportResult.textContent = error?.message?.includes("Export held")
      ? "The inventory changed or contains an item that needs review. Nothing was changed. Refresh this page to check again."
      : "The encrypted backup could not be completed. Your original BFit records were not changed.";
  } finally {
    updateExportControl();
    updateVerifyControl();
  }
});

addEventListener("pagehide", () => activeDownload?.revoke(), { once: true });

verifyButton.addEventListener("click", async () => {
  const file = backupFile.files?.[0];
  if (!file || unlockPassphrase.value.length < 12 || verifyButton.disabled) {
    if (file?.size > 40_000_000) verifyResult.textContent = "This backup file is larger than the supported 40 MB verification limit.";
    return;
  }
  verifyButton.disabled = true;
  exportButton.disabled = true;
  verifyResult.textContent = "Unlocking the backup and checking its integrity. No records will be imported or changed.";
  try {
    const envelope = JSON.parse(await file.text());
    const bundle = await decryptPortableMigrationBundle(envelope, unlockPassphrase.value);
    const inspection = await inspectPortableMigrationBundle(bundle, { targetOrigin: location.origin });
    if (!inspection.valid) throw new Error("Backup validation failed.");
    verifyResult.textContent = "Backup verified: " + inspection.recordCount + " records from " +
      inspection.sourceOrigin + ". " + (inspection.crossOrigin ? "It is from a different host." : "It is from this host.") +
      " Nothing was imported and your current records were not changed.";
  } catch {
    verifyResult.textContent = "The backup could not be verified. Check the passphrase and keep the original file unchanged.";
  } finally {
    unlockPassphrase.value = "";
    updateVerifyControl();
    updateExportControl();
  }
});

void initialize();
