import {
  createRecipientTransferPackage,
  encodeRecipientTransferPackage,
  decodeRecipientTransferPackage
} from "./program-lifecycle-candidate.mjs";
import { prepareRecipientTransferForPersonalImport } from "./recipient-transfer-personal-adapter.mjs";

const MAX_TRANSFER_BYTES = 2_000_000;
const FILE_EXTENSION = ".bfitprogram";

const hold = reason => ({
  status: "HOLD",
  reason,
  authority: "none",
  persistenceAuthorized: false,
  assignmentAuthorized: false,
  executionAuthorized: false
});

function validFileShape(file) {
  return !!file && typeof file === "object" &&
    typeof file.name === "string" && file.name.toLowerCase().endsWith(FILE_EXTENSION) &&
    Number.isFinite(file.size) && file.size >= 0 && file.size <= MAX_TRANSFER_BYTES &&
    typeof file.arrayBuffer === "function";
}

// Coach-side export preparation. This creates bytes for a download; it does not
// persist, assign, send, or prove purchase. Privacy review remains an explicit input.
export function prepareRecipientTransferDownload(releaseResult, handoff = {}) {
  const packaged = createRecipientTransferPackage(releaseResult, handoff);
  if (packaged.status !== "TRANSFER_PACKAGE_CANDIDATE" || packaged.authority !== "none") {
    return hold(packaged.reason ?? "A valid, privacy-reviewed approved release is required");
  }
  const encoded = encodeRecipientTransferPackage(packaged);
  if (encoded.status !== "TRANSFER_PACKAGE_ENCODED" ||
      typeof encoded.text !== "string" ||
      new TextEncoder().encode(encoded.text).byteLength > MAX_TRANSFER_BYTES) {
    return hold(encoded.reason ?? "The recipient package could not be safely encoded");
  }
  return {
    status: "TRANSFER_DOWNLOAD_READY",
    filename: `bfit-program-${handoff.releaseRef}.bfitprogram`,
    mimeType: "application/vnd.bfit.program+json",
    text: encoded.text,
    byteLength: new TextEncoder().encode(encoded.text).byteLength,
    authority: "none",
    persistenceAuthorized: false,
    assignmentAuthorized: false,
    executionAuthorized: false
  };
}

// Browser file intake. The file is decoded strictly and validated before any
// Personal candidate is prepared. The adapter still requires recipient acceptance.
export async function readRecipientTransferFile(file) {
  if (!validFileShape(file)) return hold("Choose a .bfitprogram file no larger than 2 MB");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength !== file.size || bytes.byteLength > MAX_TRANSFER_BYTES) {
      return hold("The transfer file size changed or exceeded the 2 MB limit");
    }
    const serialized = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const decoded = decodeRecipientTransferPackage(serialized);
    if (decoded.status !== "TRANSFER_PACKAGE_DECODED" || decoded.authority !== "none") {
      return hold(decoded.reason ?? "This is not a valid BFIT program transfer file");
    }
    return {
      status: "TRANSFER_FILE_VALIDATED",
      serialized,
      byteLength: bytes.byteLength,
      authority: "none",
      persistenceAuthorized: false,
      assignmentAuthorized: false,
      executionAuthorized: false
    };
  } catch {
    return hold("The transfer file could not be read as valid UTF-8");
  }
}

export async function prepareRecipientTransferFileForPersonalImport(file, options = {}) {
  const read = await readRecipientTransferFile(file);
  if (read.status !== "TRANSFER_FILE_VALIDATED") return read;
  return prepareRecipientTransferForPersonalImport(read.serialized, options);
}

// Small UI adapter for a real browser. Call only from a user-initiated download
// action; no automatic download, network request, or persistence is performed.
export function downloadRecipientTransfer(download, {
  BlobCtor = globalThis.Blob,
  URLApi = globalThis.URL,
  documentRef = globalThis.document,
  schedule = globalThis.setTimeout
} = {}) {
  if (!download || download.status !== "TRANSFER_DOWNLOAD_READY" ||
      typeof download.text !== "string" || typeof BlobCtor !== "function" ||
      !URLApi || typeof URLApi.createObjectURL !== "function" ||
      typeof URLApi.revokeObjectURL !== "function" ||
      !documentRef || typeof documentRef.createElement !== "function") {
    return hold("A validated transfer and browser download support are required");
  }
  const blob = new BlobCtor([download.text], { type: download.mimeType });
  const url = URLApi.createObjectURL(blob);
  try {
    const anchor = documentRef.createElement("a");
    anchor.href = url;
    anchor.download = download.filename;
    anchor.hidden = true;
    documentRef.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    const revoke = () => URLApi.revokeObjectURL(url);
    if (typeof schedule === "function") schedule(revoke, 1000);
    else revoke();
    return { status: "DOWNLOAD_STARTED", filename: download.filename, authority: "none" };
  } catch {
    URLApi.revokeObjectURL(url);
    return hold("The browser could not start the download");
  }
}
