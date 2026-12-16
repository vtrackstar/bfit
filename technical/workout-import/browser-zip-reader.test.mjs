import assert from "node:assert/strict";
import { readSafeZip } from "./browser-zip-reader.mjs";

const fixture = Buffer.from("UEsDBBQAAAAIAKCMj13niI2aGQAAAB4AAAAPAAAAeGwvd29ya2Jvb2sueG1ssynPL8pOys/PtrMpzkhNLSnWt7PRh4sBAFBLAQIUAxQAAAAIAKCMj13niI2aGQAAAB4AAAAPAAAAAAAAAAAAAACAAQAAAAB4bC93b3JrYm9vay54bWxQSwUGAAAAAAEAAQA9AAAARgAAAAAA", "base64");
const archive = await readSafeZip(new Uint8Array(fixture));
assert.equal(archive.entryCount, 1);
assert.equal(archive.has("xl/workbook.xml"), true);
assert.equal(new TextDecoder().decode(await archive.get("xl/workbook.xml")), "<workbook><sheets/></workbook>");
assert.equal(await archive.get("../escape.xml"), null);
await assert.rejects(() => readSafeZip(new Uint8Array([1,2,3])), /Unsafe or unsupported ZIP archive/);
await assert.rejects(() => readSafeZip(new Uint8Array(fixture), { maxArchiveBytes: 20 }), /size is outside supported bounds/);
const corrupt = new Uint8Array(fixture);
corrupt[40] ^= 0x01;
await assert.rejects(() => readSafeZip(corrupt), /Unsafe or unsupported ZIP archive/);
console.log("PASS bounded ZIP reader: deflate-raw, central directory, entry lookup, size limits and corruption rejection");
