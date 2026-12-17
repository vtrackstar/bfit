import {
  inspectLegacyBrowserStorage,
  createLegacyBrowserExport
} from "../shared/personal-migration/browser-legacy-export.mjs";
import {
  encryptPortableMigrationBundle,
  decryptPortableMigrationBundle,
  downloadEncryptedMigrationFile
} from "../shared/personal-migration/encrypted-portable-migration.mjs";
import { inspectPortableMigrationBundle } from "../shared/personal-migration/portable-migration.mjs";

const byId = id => document.getElementById(id);
const status = byId("status"), summary = byId("summary"), held = byId("held");
const exportButton = byId("export"), verifyButton = byId("verify"), result = byId("result");
const collections = byId("collections");
let inventoryReady = false;

function showInventory(inventory) {
  byId("record-count").textContent = String(inventory.recordCount);
  const groups = Object.entries(inventory.recordCountsByCollection);
  byId("collection-count").textContent = String(groups.length);
  collections.replaceChildren(...groups.map(([name, count]) => {
    const item = document.createElement("li");
    item.textContent = name.replace(/^legacy\\./, "").replaceAll(".", " · ") + ": " + count;
    return item;
  }));
  summary.classList.remove("hidden");
}

async function initialize() {
  exportButton.disabled = true;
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
    exportButton.disabled = false;
    exportButton.textContent = "Create encrypted BFit backup";
  } catch {
    status.textContent = "BFit could not inspect this browser's saved records. Nothing was changed.";
    held.classList.remove("hidden");
    byId("held-copy").textContent = "Keep this browser data in place. Do not clear site data or switch hosts until the records can be checked.";
    exportButton.textContent = "Backup unavailable";
  }
}

exportButton.addEventListener("click", async () => {
  if (!inventoryReady || exportButton.disabled) return;
  const passphrase = byId("passphrase").value;
  if ([...passphrase].length < 12 || passphrase !== byId("passphrase-confirm").value) {
    result.textContent = "Enter a passphrase of at least 12 characters and confirm that both entries match.";
    return;
  }
  exportButton.disabled = true;
  verifyButton.disabled = true;
  exportButton.textContent = "Preparing encrypted backup…";
  result.textContent = "Reading records, encrypting the backup and checking its integrity. Keep this page open.";
  try {
    const exported = await createLegacyBrowserExport();
    const envelope = await encryptPortableMigrationBundle(exported.bundle, passphrase);
    downloadEncryptedMigrationFile(envelope);
    byId("passphrase").value = "";
    byId("passphrase-confirm").value = "";
    result.textContent = "Encrypted backup downloaded (" + exported.inventory.recordCount +
      " records). Store the passphrase separately. Your original BFit records are still in this browser.";
    exportButton.textContent = "Create another encrypted backup";
  } catch (error) {
    result.textContent = error?.message?.includes("Export held")
      ? "The inventory changed or contains an item that needs review. Nothing was changed. Refresh this page to check again."
      : "The encrypted backup could not be completed. Your original BFit records were not changed.";
    exportButton.textContent = "Try again";
  } finally {
    exportButton.disabled = false;
    verifyButton.disabled = false;
  }
});

verifyButton.addEventListener("click", async () => {
  const file = byId("backup-file").files?.[0];
  const passphrase = byId("verify-passphrase").value;
  if (!file || file.size > 40_000_000 || !passphrase) {
    result.textContent = "Choose a backup file under 40 MB and enter its passphrase.";
    return;
  }
  verifyButton.disabled = true;
  exportButton.disabled = true;
  result.textContent = "Unlocking the backup and checking its integrity. No records will be imported or changed.";
  try {
    const envelope = JSON.parse(await file.text());
    const bundle = await decryptPortableMigrationBundle(envelope, passphrase);
    const inspection = await inspectPortableMigrationBundle(bundle, { targetOrigin: location.origin });
    if (!inspection.valid) throw new Error("The backup contents failed validation.");
    result.textContent = "Backup verified. " + inspection.recordCount +
      " records from " + inspection.sourceOrigin + ". This check did not import or change any records.";
  } catch (error) {
    result.textContent = error?.message?.includes("Could not unlock")
      ? error.message
      : "This file could not be verified as a valid BFit backup. No records were changed.";
  } finally {
    byId("verify-passphrase").value = "";
    verifyButton.disabled = false;
    exportButton.disabled = false;
  }
});

void initialize();
