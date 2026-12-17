import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { readSafeZip, SafeZipLimits } from "./browser-zip-reader.mjs";

assert.equal(SafeZipLimits.maxArchiveBytes, 2_500_000);
assert.equal(SafeZipLimits.maxTotalBytes, 10_000_000);

const fixture = Buffer.from("UEsDBBQAAAAIAKCMj13niI2aGQAAAB4AAAAPAAAAeGwvd29ya2Jvb2sueG1ssynPL8pOys/PtrMpzkhNLSnWt7PRh4sBAFBLAQIUAxQAAAAIAKCMj13niI2aGQAAAB4AAAAPAAAAAAAAAAAAAACAAQAAAAB4bC93b3JrYm9vay54bWxQSwUGAAAAAAEAAQA9AAAARgAAAAAA", "base64");
const archive = await readSafeZip(new Uint8Array(fixture));
assert.equal(archive.entryCount, 1);
assert.equal(archive.has("xl/workbook.xml"), true);
assert.equal(archive.get("xl/workbook.xml") instanceof Uint8Array, true, "eager extraction preserves the synchronous get API");
assert.equal(new TextDecoder().decode(await archive.get("xl/workbook.xml")), "<workbook><sheets/></workbook>");
assert.equal(await archive.get("../escape.xml"), null);
await assert.rejects(() => readSafeZip(new Uint8Array([1,2,3])), /Unsafe or unsupported ZIP archive/);
await assert.rejects(() => readSafeZip(new Uint8Array(fixture), { maxArchiveBytes: 20 }), /size is outside supported bounds/);
const corrupt = new Uint8Array(fixture);
corrupt[40] ^= 0x01;
await assert.rejects(() => readSafeZip(corrupt), /Unsafe or unsupported ZIP archive/);

function crc32(bytes) {
  let crc=0xffffffff;
  for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^(0xedb88320&-(crc&1));}
  return (crc^0xffffffff)>>>0;
}
function zipFixture(entries) {
  const locals=[],centrals=[];let offset=0;
  for(const [name,value] of entries){
    const nameBytes=Buffer.from(name,"utf8"),data=Buffer.from(value),compressed=deflateRawSync(data),crc=crc32(data);
    const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x0800,6);local.writeUInt16LE(8,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(nameBytes.length,26);
    locals.push(local,nameBytes,compressed);
    const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x0800,8);central.writeUInt16LE(8,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(compressed.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(nameBytes.length,28);central.writeUInt32LE(offset,42);
    centrals.push(central,nameBytes);offset+=local.length+nameBytes.length+compressed.length;
  }
  const centralBytes=Buffer.concat(centrals),localBytes=Buffer.concat(locals),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(centralBytes.length,12);end.writeUInt32LE(localBytes.length,16);
  return Buffer.concat([localBytes,centralBytes,end]);
}
const largePayload=Buffer.alloc(4_000_000);
let randomState=0x12345678;
for(let i=0;i<largePayload.length;i++){randomState^=randomState<<13;randomState^=randomState>>>17;randomState^=randomState<<5;largePayload[i]=randomState&255;}
const largeArchive=zipFixture([
  ["xl/workbook.xml",Buffer.from("<workbook><sheets/></workbook>")],
  ["xl/vbaProject.bin",largePayload]
]);
const lazy=await readSafeZip(new Uint8Array(largeArchive),{
  maxArchiveBytes:5_000_000,maxEntries:10,maxDeclaredEntryBytes:5_000_000,
  maxDeclaredTotalBytes:5_000_000,maxSelectedEntryBytes:1_000_000,
  maxSelectedTotalBytes:1_000_000,maxCompressionRatio:200,lazyEntries:true
});
assert.equal(lazy.has("xl/vbaProject.bin"),true);
assert.ok(lazy.declaredTotalBytes>=4_000_000);
assert.equal(lazy.extractedBytes,0);
assert.equal(new TextDecoder().decode(await lazy.get("xl/workbook.xml")),"<workbook><sheets/></workbook>");
assert.ok(lazy.extractedBytes<1_000);
await assert.rejects(()=>lazy.get("xl/vbaProject.bin"),/selected entry exceeds extraction limit/);
await assert.rejects(()=>readSafeZip(new Uint8Array(largeArchive),{
  maxArchiveBytes:5_000_000,maxEntries:10,maxDeclaredEntryBytes:5_000_000,
  maxDeclaredTotalBytes:1_000_000,maxSelectedEntryBytes:1_000_000,
  maxSelectedTotalBytes:1_000_000,maxCompressionRatio:200,lazyEntries:true
}),/declared archive expansion limit exceeded/);
const oversizedPayload=Buffer.alloc(100_000);let oversizedState=0x2468ace1;
for(let i=0;i<oversizedPayload.length;i++){oversizedState^=oversizedState<<13;oversizedState^=oversizedState>>>17;oversizedState^=oversizedState<<5;oversizedPayload[i]=oversizedState&255;}
const dishonest=zipFixture([["xl/data.bin",oversizedPayload]]);
const dishonestEocd=dishonest.length-22,dishonestCentral=dishonest.readUInt32LE(dishonestEocd+16),dishonestLocal=dishonest.readUInt32LE(dishonestCentral+42);
dishonest.writeUInt32LE(1_000,dishonestCentral+24);
dishonest.writeUInt32LE(1_000,dishonestLocal+22);
const boundedDishonest=await readSafeZip(new Uint8Array(dishonest),{
  maxArchiveBytes:1_000_000,maxEntries:10,maxDeclaredEntryBytes:1_000_000,
  maxDeclaredTotalBytes:1_000_000,maxSelectedEntryBytes:1_000,
  maxSelectedTotalBytes:1_000,maxCompressionRatio:200,lazyEntries:true
});
await assert.rejects(()=>boundedDishonest.get("xl/data.bin"),/expanded beyond its declared size/);

console.log("PASS bounded ZIP reader: eager DOCX path, lazy large-workbook inventory, selective extraction, metadata and corruption rejection");
