import { inspectPortableMigrationBundle } from "./portable-migration.mjs";
export const ENCRYPTED_MIGRATION_FORMAT = "bfit.personal.encrypted-portable-migration";
export const ENCRYPTED_MIGRATION_VERSION = 1;
// These parameters are part of the versioned backup format; changing them requires a compatible reader and explicit format migration.
export const PBKDF2_ITERATIONS = 310_000;
// Authenticate the format/version context with the ciphertext, not just the encrypted payload.
const AAD = new TextEncoder().encode(ENCRYPTED_MIGRATION_FORMAT + "|" + ENCRYPTED_MIGRATION_VERSION);
const text = value => typeof value === "string" && value.length > 0;
const toBase64 = bytes => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
};
// Reject malformed or oversized encoded input before decoding or deriving a key.
const fromBase64 = value => {
  if (!text(value) || value.length > 40_000_000 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new TypeError("Invalid encrypted backup encoding.");
  const binary = atob(value), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};
// Use Web Crypto to derive a non-exportable AES key from the passphrase and per-file salt.
async function deriveKey(passphrase, salt, cryptoProvider) {
  const material = await cryptoProvider.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return cryptoProvider.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  );
}
function validatePassphrase(passphrase, minimumLength = 16) {
  if (typeof passphrase !== "string" || [...passphrase].length < minimumLength || passphrase.length > 1024) {
    throw new TypeError("Use a passphrase with at least " + minimumLength + " characters.");
  }
}

export async function encryptPortableMigrationBundle(bundle, passphrase, {
  cryptoProvider = globalThis.crypto, createdAt = new Date().toISOString()
} = {}) {
  // New backup creation enforces the current minimum passphrase length.
  validatePassphrase(passphrase, 16);
  if (!cryptoProvider?.subtle || typeof cryptoProvider.getRandomValues !== "function") throw new Error("Web Crypto encryption is unavailable.");
  if (!bundle || bundle.format !== "bfit.personal.portable-migration" || !bundle.integrity?.digest) throw new TypeError("A verified portable migration bundle is required.");
  const verified = await inspectPortableMigrationBundle(bundle, { targetOrigin: bundle.source?.origin, cryptoProvider });
  if (!verified.valid) throw new TypeError("Portable migration bundle integrity must pass before encryption.");
  // Generate a fresh salt and GCM nonce for every encryption; neither is a secret or a reusable constant.
  const salt = cryptoProvider.getRandomValues(new Uint8Array(16));
  const iv = cryptoProvider.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, cryptoProvider);
  const plaintext = new TextEncoder().encode(JSON.stringify(bundle));
  if (plaintext.byteLength > 25_000_000) throw new Error("Backup exceeds the 25 MB encryption limit.");
  // Authenticated encryption covers the complete serialized bundle; the inner digest is still checked on restore.
  const ciphertext = new Uint8Array(await cryptoProvider.subtle.encrypt({ name: "AES-GCM", iv, additionalData: AAD, tagLength: 128 }, key, plaintext));
  return {
    format: ENCRYPTED_MIGRATION_FORMAT, formatVersion: ENCRYPTED_MIGRATION_VERSION,
    cipher: "AES-256-GCM", kdf: "PBKDF2-SHA-256", iterations: PBKDF2_ITERATIONS,
    createdAt, salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(ciphertext)
  };
}

export async function decryptPortableMigrationBundle(envelope, passphrase, {
  cryptoProvider = globalThis.crypto
} = {}) {
  // The reader retains compatibility with older 12-character passphrases without relaxing new-file creation.
  validatePassphrase(passphrase, 12);
  if (!cryptoProvider?.subtle) throw new Error("Web Crypto decryption is unavailable.");
  if (!envelope || envelope.format !== ENCRYPTED_MIGRATION_FORMAT ||
      envelope.formatVersion !== ENCRYPTED_MIGRATION_VERSION || envelope.cipher !== "AES-256-GCM" ||
      envelope.kdf !== "PBKDF2-SHA-256" || envelope.iterations !== PBKDF2_ITERATIONS ||
      !text(envelope.createdAt) || !Number.isFinite(Date.parse(envelope.createdAt))) throw new TypeError("Unsupported encrypted BFit backup.");
  const salt = fromBase64(envelope.salt), iv = fromBase64(envelope.iv), ciphertext = fromBase64(envelope.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 17 || ciphertext.length > 25_000_016) throw new TypeError("Encrypted backup dimensions are invalid.");
  try {
    const key = await deriveKey(passphrase, salt, cryptoProvider);
    // Authenticate before decoding JSON; invalid credentials and corrupted ciphertext share a non-disclosing failure path.
    const plaintext = await cryptoProvider.subtle.decrypt({ name: "AES-GCM", iv, additionalData: AAD, tagLength: 128 }, key, ciphertext);
    const bundle = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plaintext));
    if (bundle?.format !== "bfit.personal.portable-migration") throw new Error("Wrong payload.");
    const verified = await inspectPortableMigrationBundle(bundle, { targetOrigin: bundle.source?.origin, cryptoProvider });
    // Validate the decrypted portable payload as well as the encrypted envelope.
    if (!verified.valid) throw new Error("Invalid migration payload.");
    return bundle;
  } catch {
    throw new Error("Could not unlock this BFit backup. Check the passphrase and keep the original file unchanged.");
  }
}

export function downloadEncryptedMigrationFile(envelope, {
  documentRef = globalThis.document, URLRef = globalThis.URL
} = {}) {
  if (!documentRef?.createElement || !URLRef?.createObjectURL) throw new Error("File download is unavailable in this browser.");
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" });
  const url = URLRef.createObjectURL(blob);
  try {
    const anchor = documentRef.createElement("a");
    anchor.href = url;
    anchor.download = `bfit-personal-encrypted-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.hidden = true;
    documentRef.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // Allow the browser download to consume the URL before releasing the temporary object reference.
    setTimeout(() => URLRef.revokeObjectURL(url), 60_000);
  }
}

export function createEncryptedMigrationDownload(envelope, { URLRef = globalThis.URL } = {}) {
  if (!URLRef?.createObjectURL) throw new Error("File download is unavailable in this browser.");
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" });
  const url = URLRef.createObjectURL(blob);
  return {
    url,
    filename: `bfit-personal-encrypted-backup-${new Date().toISOString().slice(0, 10)}.json`,
    revoke: () => URLRef.revokeObjectURL(url)
  };
}
