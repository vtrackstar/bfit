import {
  inspectLegacyBrowserStorage,
  createLegacyBrowserExport
} from "../shared/personal-migration/browser-legacy-export.mjs";
import { encryptPortableMigrationBundle, downloadEncryptedMigrationFile } from "../shared/personal-migration/encrypted-portable-migration.mjs";

const byId = id => document.getElementById(id);
const status = byId("status"), summary = byId("summary"), held = byId("held");
const exportButton = byId("export"), result = byId("result");
const collections = byId("collections"), passphrase = byId("passphrase"), confirmation = byId("passphrase-confirm");
let inventoryReady = false;

function showInventory(inventory) {
  byId("record-count").textContent = String(inventory.recordCount);
  const groups = Object.entries(inventory.recordCountsByCollection);
  byId("collection-count").textContent = String(groups.length);
  collections.replaceChildren(...groups.map(([name, count]) => {
    const item = document.createElement("li");
    const readable = name.replace(/^legacy\./, "").replaceAll(".", " · ");
    item.textContent = readable + ": " + count;
    return item;
  }));
  summary.classList.remove("hidden");
}
function canExport() {
  return inventoryReady && passphrase.value.length >= 12 && passphrase.value === confirmation.value;
}
function updateExportControl() {
  if (!inventoryReady) return;
  exportButton.disabled = !canExport();
  exportButton.textContent = canExport() ? "Download encrypted BFit backup" : "Enter and confirm a 12+ character passphrase";
}
passphrase.addEventListener("input", updateExportControl);
confirmation.addEventListener("input", updateExportControl);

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
    updateExportControl();
  } catch {
    status.textContent = "BFit could not inspect this browser's saved records. Nothing was changed.";
    held.classList.remove("hidden");
    byId("held-copy").textContent = "Keep this browser data in place. Do not clear site data or switch hosts until the records can be checked.";
    exportButton.textContent = "Backup unavailable";
  }
}

exportButton.addEventListener("click", async () => {
  if (!canExport() || exportButton.disabled) return;
  exportButton.disabled = true;
  exportButton.textContent = "Preparing encrypted backup…";
  result.textContent = "Reading records and encrypting the backup. Keep this page open.";
  try {
    const exported = await createLegacyBrowserExport();
    const encrypted = await encryptPortableMigrationBundle(exported.bundle, passphrase.value);
    downloadEncryptedMigrationFile(encrypted);
    result.textContent = "Encrypted backup downloaded (" + exported.inventory.recordCount +
      " records). Keep the file and passphrase private. Your original BFit records are still in this browser.";
    passphrase.value = "";
    confirmation.value = "";
    exportButton.textContent = "Enter a passphrase to download another copy";
  } catch (error) {
    result.textContent = error?.message?.includes("Export held")
      ? "The inventory changed or contains an item that needs review. Nothing was changed. Refresh this page to check again."
      : "The encrypted backup could not be completed. Your original BFit records were not changed.";
    exportButton.textContent = "Try again";
  } finally {
    updateExportControl();
  }
});

void initialize();
