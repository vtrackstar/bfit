const LIMITS = Object.freeze({
  maxArchiveBytes: 5_000_000,
  maxEntries: 512,
  maxEntryBytes: 2_000_000,
  maxTotalBytes: 8_000_000,
  maxCompressionRatio: 100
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
  return parts.every(part => part !== ".." && part !== ".");
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== "function") fail("deflate-raw decompression is unavailable in this browser");
  let stream;
  try {
    stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    fail("deflate-raw entry could not be decompressed");
  }
}

export async function readSafeZip(input, limits = LIMITS, options = {}) {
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
  const entries = new Map(), seenNames = new Set(), localRanges = [], archiveNames = [];
  if (options.includeNames != null && (!Array.isArray(options.includeNames) || options.includeNames.some(name => typeof name !== "string"))) fail("invalid ZIP include list");
  const includeNames = options.includeNames == null ? null : new Set(options.includeNames);
  let offset = centralOffset, total = 0;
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
    if (compressedSize > limits.maxArchiveBytes) fail("compressed entry size exceeds archive limit");
    let name;
    try { name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)); }
    catch { fail("entry name is not valid UTF-8"); }
    if (!(flags & 0x0800) && /[^\x20-\x7e]/.test(name)) fail("non-UTF-8 legacy entry names are unsupported");
    if (!safeName(name) || seenNames.has(name)) fail("unsafe or duplicate entry name");
    seenNames.add(name);
    archiveNames.push(name);
    const isDirectory = name.endsWith("/");
    const include = includeNames === null || includeNames.has(name);
    const local = localOffset;
    if (local + 30 > centralOffset || u32(view, local) !== 0x04034b50) fail("local entry header is invalid");
    const localFlags = u16(view, local + 6), localMethod = u16(view, local + 8);
    const localCrc = u32(view, local + 14), localCompressedSize = u32(view, local + 18), localUncompressedSize = u32(view, local + 22);
    const localNameLength = u16(view, local + 26), localExtraLength = u16(view, local + 28);
    if (localFlags !== flags || localMethod !== method || localNameLength !== nameLength) fail("local and central entry headers disagree");
    const hasDataDescriptor = Boolean(flags & 0x0008);
    if (hasDataDescriptor) {
      if (![0,expectedCrc].includes(localCrc) || ![0,compressedSize].includes(localCompressedSize) ||
          ![0,uncompressedSize].includes(localUncompressedSize)) fail("local data-descriptor placeholders disagree");
    } else if (localCrc !== expectedCrc || localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize) {
      fail("local and central entry sizes disagree");
    }
    const localNameStart = local + 30, dataStart = localNameStart + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralOffset) fail("entry data overlaps the central directory");
    let localEnd = dataEnd;
    if (hasDataDescriptor) {
      const descriptorMatches = start => start + 12 <= centralOffset &&
        u32(view,start) === expectedCrc && u32(view,start+4) === compressedSize && u32(view,start+8) === uncompressedSize;
      let descriptorStart = dataEnd;
      if (dataEnd + 4 <= centralOffset && u32(view,dataEnd) === 0x08074b50 && descriptorMatches(dataEnd+4)) {
        descriptorStart = dataEnd + 4;
      } else if (!descriptorMatches(dataEnd)) {
        fail("data descriptor is missing or inconsistent");
      }
      localEnd = descriptorStart + 12;
    }
    localRanges.push([local, localEnd]);
    let localName;
    try { localName = decoder.decode(bytes.subarray(localNameStart, localNameStart + localNameLength)); }
    catch { fail("local entry name is invalid"); }
    if (localName !== name) fail("local and central entry names disagree");
    offset = end;
    if (!include || isDirectory) continue;
    if (uncompressedSize > limits.maxEntryBytes ||
        (compressedSize === 0 && uncompressedSize > 0) ||
        (compressedSize > 0 && uncompressedSize / compressedSize > limits.maxCompressionRatio)) fail("entry expansion limit exceeded");
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
    let content = method === 0 ? compressed.slice() : await inflateRaw(compressed);
    if (content.byteLength !== uncompressedSize || crc32(content) !== expectedCrc) fail("entry length or CRC check failed");
    total += content.byteLength;
    if (total > limits.maxTotalBytes) fail("total expanded size limit exceeded");
    entries.set(name, content);
  }
  if (offset !== centralOffset + centralSize) fail("central directory size does not match entries");
  localRanges.sort((a,b)=>a[0]-b[0]);
  for (let i=1;i<localRanges.length;i++) if (localRanges[i][0] < localRanges[i-1][1]) fail("overlapping local entries");
  return Object.freeze({
    entryCount: entries.size,
    archiveEntryCount: entryCount,
    totalBytes: total,
    names: Object.freeze([...entries.keys()]),
    archiveNames: Object.freeze(archiveNames),
    has: name => entries.has(name),
    get: name => entries.get(name)?.slice() ?? null
  });
}
export { LIMITS as SafeZipLimits };
