const LIMITS = Object.freeze({
  maxArchiveBytes: 2_500_000,
  maxEntries: 1_000,
  maxEntryBytes: 2_000_000,
  maxTotalBytes: 10_000_000,
  maxCompressionRatio: 100,
  lazyEntries: false
});
const decoder = new TextDecoder("utf-8", { fatal: true });
const u16 = (b, n) => b.getUint16(n, true);
const u32 = (b, n) => b.getUint32(n, true);
const fail = message => { throw new Error("Unsafe or unsupported ZIP archive: " + message); };

function safeName(name) {
  if (!name || name.length > 512 || name.startsWith("/") || name.startsWith("\\") ||
      name.includes("\\") || /[\u0000-\u001f\u007f]/.test(name) ||
      /^[A-Za-z]:/.test(name)) return false;
  const parts = name.split("/");
  const checked = name.endsWith("/") ? parts.slice(0, -1) : parts;
  return checked.length > 0 && checked.every(part => part.length > 0 && part !== ".." && part !== ".");
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
async function inflateRaw(bytes, maxOutputBytes) {
  if (typeof DecompressionStream !== "function") fail("deflate-raw decompression is unavailable in this browser");
  let stream;
  try {
    stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  } catch {
    fail("deflate-raw entry could not be decompressed");
  }
  const reader = stream.getReader(), chunks = [];
  let total = 0;
  while (true) {
    let part;
    try { part = await reader.read(); }
    catch { fail("deflate-raw entry could not be decompressed"); }
    if (part.done) break;
    total += part.value.byteLength;
    if (total > maxOutputBytes) {
      await reader.cancel();
      fail("entry expanded beyond its declared size");
    }
    chunks.push(part.value);
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}

export async function readSafeZip(input, suppliedLimits = LIMITS) {
  const limits = { ...LIMITS, ...suppliedLimits };
  const lazy = limits.lazyEntries === true;
  const bytes = input instanceof Uint8Array ? input : input instanceof ArrayBuffer ? new Uint8Array(input) : null;
  if (!bytes || bytes.byteLength < 22 || bytes.byteLength > limits.maxArchiveBytes) fail("archive size is outside supported bounds");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const min = Math.max(0, bytes.byteLength - 22 - 65535);
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= min; i--) {
    if (u32(view, i) === 0x06054b50 && i + 22 + u16(view, i + 20) === bytes.byteLength) {
      eocd = i; break;
    }
  }
  if (eocd < 0) fail("end-of-central-directory record is missing");
  const disk = u16(view, eocd + 4), centralDisk = u16(view, eocd + 6);
  const diskEntries = u16(view, eocd + 8), entryCount = u16(view, eocd + 10);
  const centralSize = u32(view, eocd + 12), centralOffset = u32(view, eocd + 16);
  if (disk || centralDisk || diskEntries !== entryCount || entryCount > limits.maxEntries ||
      entryCount === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff ||
      centralOffset + centralSize > eocd) fail("multi-disk, ZIP64 or invalid central directory is unsupported");
  const entries = new Map(), descriptors = new Map(), cache = new Map();
  const seenNames = new Set(), localRanges = [];
  let offset = centralOffset, declaredTotal = 0, eagerTotal = 0, extractedTotal = 0, fileCount = 0;
  for (let index = 0; index < entryCount; index++) {
    if (offset + 46 > centralOffset + centralSize || u32(view, offset) !== 0x02014b50) fail("invalid central directory entry");
    const flags = u16(view, offset + 8), method = u16(view, offset + 10);
    const expectedCrc = u32(view, offset + 16), compressedSize = u32(view, offset + 20);
    const uncompressedSize = u32(view, offset + 24), nameLength = u16(view, offset + 28);
    const extraLength = u16(view, offset + 30), commentLength = u16(view, offset + 32);
    const startDisk = u16(view, offset + 34), localOffset = u32(view, offset + 42);
    const end = offset + 46 + nameLength + extraLength + commentLength;
    if (end > centralOffset + centralSize || startDisk !== 0 ||
        compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) fail("ZIP64 or split entry is unsupported");
    if ((flags & 0x0001) || (flags & 0x0040) || (flags & ~0x080e) ||
        ![0, 8].includes(method)) fail("encrypted, flagged or unsupported compression entry");
    if (method === 0 && compressedSize !== uncompressedSize) fail("stored entry size mismatch");
    const declaredEntryLimit = lazy ? (limits.maxDeclaredEntryBytes ?? limits.maxEntryBytes) : limits.maxEntryBytes;
    if (uncompressedSize > declaredEntryLimit || compressedSize > limits.maxArchiveBytes ||
        (compressedSize === 0 && uncompressedSize > 0) ||
        (compressedSize > 0 && uncompressedSize / compressedSize > limits.maxCompressionRatio)) fail("entry expansion limit exceeded");
    let name;
    try { name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)); }
    catch { fail("entry name is not valid UTF-8"); }
    if (!(flags & 0x0800) && /[^\x20-\x7e]/.test(name)) fail("non-UTF-8 legacy entry names are unsupported");
    if (!safeName(name) || seenNames.has(name)) fail("unsafe or duplicate entry name");
    seenNames.add(name);
    const isDirectory = name.endsWith("/");
    const local = localOffset;
    if (local + 30 > centralOffset || u32(view, local) !== 0x04034b50) fail("local entry header is invalid");
    const localFlags = u16(view, local + 6), localMethod = u16(view, local + 8);
    const localCrc = u32(view, local + 14), localCompressedSize = u32(view, local + 18), localUncompressedSize = u32(view, local + 22);
    const localNameLength = u16(view, local + 26), localExtraLength = u16(view, local + 28);
    if (localFlags !== flags || localMethod !== method || localNameLength !== nameLength) fail("local and central entry headers disagree");
    if (!(flags & 0x0008) && (localCrc !== expectedCrc || localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize)) fail("local and central entry sizes disagree");
    const localNameStart = local + 30, dataStart = localNameStart + localNameLength + localExtraLength;
    if (dataStart + compressedSize > centralOffset) fail("entry data overlaps the central directory");
    localRanges.push([local, dataStart + compressedSize]);
    let localName;
    try { localName = decoder.decode(bytes.subarray(localNameStart, localNameStart + localNameLength)); }
    catch { fail("local entry name is invalid"); }
    if (localName !== name) fail("local and central entry names disagree");
    declaredTotal += uncompressedSize;
    if (lazy && declaredTotal > (limits.maxDeclaredTotalBytes ?? limits.maxTotalBytes)) fail("declared archive expansion limit exceeded");
    if (!isDirectory) {
      fileCount++;
      if (lazy) descriptors.set(name, { method, expectedCrc, compressedSize, uncompressedSize, dataStart });
      else {
        const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
        const content = method === 0 ? compressed.slice() : await inflateRaw(compressed, uncompressedSize);
        if (content.byteLength !== uncompressedSize || crc32(content) !== expectedCrc) fail("entry length or CRC check failed");
        eagerTotal += content.byteLength;
        if (eagerTotal > limits.maxTotalBytes) fail("total expanded size limit exceeded");
        entries.set(name, content);
      }
    }
    offset = end;
  }
  if (offset !== centralOffset + centralSize) fail("central directory size does not match entries");
  localRanges.sort((a,b)=>a[0]-b[0]);
  for (let i=1;i<localRanges.length;i++) if (localRanges[i][0] < localRanges[i-1][1]) fail("overlapping local entries");

  async function getLazy(name) {
    const descriptor = descriptors.get(name);
    if (!descriptor) return null;
    if (cache.has(name)) return cache.get(name).slice();
    if (descriptor.uncompressedSize > (limits.maxSelectedEntryBytes ?? limits.maxEntryBytes)) fail("selected entry exceeds extraction limit");
    if (extractedTotal + descriptor.uncompressedSize > (limits.maxSelectedTotalBytes ?? limits.maxTotalBytes)) fail("selected content exceeds extraction budget");
    const compressed = bytes.subarray(descriptor.dataStart, descriptor.dataStart + descriptor.compressedSize);
    const content = descriptor.method === 0 ? compressed.slice() : await inflateRaw(compressed, descriptor.uncompressedSize);
    if (content.byteLength !== descriptor.uncompressedSize || crc32(content) !== descriptor.expectedCrc) fail("selected entry length or CRC check failed");
    extractedTotal += content.byteLength;
    cache.set(name, content);
    return content.slice();
  }
  function get(name) {
    return lazy ? getLazy(name) : entries.get(name)?.slice() ?? null;
  }
  return Object.freeze({
    entryCount: fileCount,
    totalBytes: lazy ? declaredTotal : eagerTotal,
    declaredTotalBytes: declaredTotal,
    get extractedBytes() { return lazy ? extractedTotal : eagerTotal; },
    names: Object.freeze([...(lazy ? descriptors.keys() : entries.keys())]),
    has: name => lazy ? descriptors.has(name) : entries.has(name),
    get
  });
}
export { LIMITS as SafeZipLimits };
