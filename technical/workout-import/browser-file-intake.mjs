import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";

export const BFitImportLimits = Object.freeze({
  maxBytes: 500_000,
  maxRows: 5_000,
  maxColumns: 64,
  maxCellCharacters: 8_192
});

const allowed = new Map([
  [".csv", ","],
  [".tsv", "\t"]
]);

function hold(reason, details = {}) {
  return {
    status: "HOLD",
    reason,
    source: details.source ?? null,
    preview: null,
    draft: null,
    authority: "none",
    saveAuthorized: false,
    executionAuthorized: false
  };
}

function fileExtension(name) {
  const match = typeof name === "string" ? name.toLowerCase().match(/(\.[a-z0-9]+)$/) : null;
  return match?.[1] ?? "";
}

export async function readDelimitedWorkoutFile(file, options = {}) {
  try {
    if (!file || typeof file !== "object" ||
        typeof file.name !== "string" || typeof file.size !== "number" ||
        typeof file.arrayBuffer !== "function") return hold("A local CSV or TSV file is required");
    const extension = fileExtension(file.name);
    const delimiter = allowed.get(extension);
    if (!delimiter) return hold("This browser intake step accepts CSV and TSV files only", {
      source: { name: file.name, extension }
    });
    if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > BFitImportLimits.maxBytes)
      return hold("File is empty or exceeds the 500 KB import limit", {
        source: { name: file.name, extension, size: file.size }
      });
    const bytes = await file.arrayBuffer();
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== file.size ||
        bytes.byteLength > BFitImportLimits.maxBytes) return hold("File changed or exceeded the import limit");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!text.trim()) return hold("File has no workout content");
    const preview = previewImport(text, { mode: "prescription", delimiter });
    const draft = assembleReviewDraft(preview, options);
    return {
      status: draft.status,
      reason: draft.reason ?? null,
      source: {
        name: file.name,
        extension,
        bytes: bytes.byteLength,
        encoding: "utf-8"
      },
      preview,
      draft,
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
  } catch (error) {
    return hold(error instanceof TypeError ? "File is not valid UTF-8 text" : "File could not be safely reviewed", {
      error: String(error?.message ?? error).slice(0, 240)
    });
  }
}
