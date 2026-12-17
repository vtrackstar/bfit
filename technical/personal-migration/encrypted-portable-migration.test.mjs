import assert from "node:assert/strict";
import { createPortableMigrationBundle } from "./portable-migration.mjs";
import { encryptPortableMigrationBundle, decryptPortableMigrationBundle, PBKDF2_ITERATIONS, ENCRYPTED_MIGRATION_FORMAT, ENCRYPTED_MIGRATION_VERSION } from "./encrypted-portable-migration.mjs";

const bundle = await createPortableMigrationBundle({
  sourceOrigin: "https://bfit-app.trainwithbfit.workers.dev",
  exportedAt: "2026-12-17T17:00:00.000Z",
  records: [{ collection: "legacy.localStorage", id: "bfit-50plus-v1", schemaVersion: 1, updatedAt: "2026-12-17T17:00:00.000Z", payload: { value: "{\"goals\":[\"balance\"]}" } }]
});
const passphrase = "Correct horse battery staple 2026";
const encrypted = await encryptPortableMigrationBundle(bundle, passphrase);
assert.equal(encrypted.format, "bfit.personal.encrypted-portable-migration");
assert.equal(encrypted.iterations, PBKDF2_ITERATIONS);
assert.equal(encrypted.cipher, "AES-256-GCM");
assert.equal(JSON.stringify(encrypted).includes("bfit-50plus-v1"), false);
const decrypted = await decryptPortableMigrationBundle(encrypted, passphrase);
assert.deepEqual(decrypted, bundle);
const legacyPassphrase = "LegacyPhrase12";
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(legacyPassphrase), "PBKDF2", false, ["deriveKey"]);
const legacyKey = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const aad = new TextEncoder().encode(ENCRYPTED_MIGRATION_FORMAT + "|" + ENCRYPTED_MIGRATION_VERSION);
const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad, tagLength: 128 }, legacyKey, new TextEncoder().encode(JSON.stringify(bundle)));
const base64 = bytes => btoa(String.fromCharCode(...bytes));
const legacyEnvelope = {
  format: ENCRYPTED_MIGRATION_FORMAT, formatVersion: ENCRYPTED_MIGRATION_VERSION,
  cipher: "AES-256-GCM", kdf: "PBKDF2-SHA-256", iterations: PBKDF2_ITERATIONS,
  createdAt: "2026-12-17T17:00:00.000Z", salt: base64(salt), iv: base64(iv), ciphertext: base64(new Uint8Array(ciphertext))
};
assert.deepEqual(await decryptPortableMigrationBundle(legacyEnvelope, legacyPassphrase), bundle);
const invalidBundle = structuredClone(bundle);
invalidBundle.records[0].payload.value = "tampered";
await assert.rejects(() => encryptPortableMigrationBundle(invalidBundle, passphrase), /integrity must pass/);
await assert.rejects(() => decryptPortableMigrationBundle(encrypted, "Wrong passphrase 2026"), /Could not unlock/);
const tampered = structuredClone(encrypted);
tampered.ciphertext = tampered.ciphertext.slice(0, -4) + "AAAA";
await assert.rejects(() => decryptPortableMigrationBundle(tampered, passphrase), /Could not unlock/);
await assert.rejects(() => encryptPortableMigrationBundle(bundle, "short"), /at least 16/);
await assert.rejects(() => encryptPortableMigrationBundle(bundle, "SixteenChars123"), /at least 16/);
await assert.rejects(() => decryptPortableMigrationBundle({ ...encrypted, iterations: 1 }, passphrase), /Unsupported encrypted/);
console.log("PASS encrypted Personal backup: PBKDF2-SHA-256, AES-256-GCM, round-trip, wrong-password rejection, tamper rejection.");
