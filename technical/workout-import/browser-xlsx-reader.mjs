import { readSafeZip } from "./browser-zip-reader.mjs";

export const BrowserXlsxLimits = Object.freeze({
  maxFileBytes: 2_500_000,
  maxSheets: 50,
  maxRowsPerSheet: 5_000,
  maxColumnsPerSheet: 256,
  maxCellsPerWorkbook: 50_000,
  maxXmlBytes: 4_000_000,
  maxCellCharacters: 8_192
});
const fail = message => { throw new Error("Workbook held for review: " + message); };
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";

function elements(parent, localName, namespace = "*") {
  return [...parent.getElementsByTagNameNS(namespace, localName)];
}
function direct(parent, localName, namespace = MAIN_NS) {
  return [...parent.children].filter(node => node.localName === localName &&
    (namespace === "*" || node.namespaceURI === namespace));
}
function xmlDocument(bytes, label) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > BrowserXlsxLimits.maxXmlBytes) fail(label + " XML size limit exceeded");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(text)) fail(label + " XML declarations are not permitted");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (elements(doc, "parsererror").length || doc.documentElement?.localName === "parsererror") fail(label + " XML is malformed");
  return doc;
}
function attr(node, name, namespace = null) {
  return namespace ? node.getAttributeNS(namespace, name) ?? node.getAttribute("r:" + name) : node.getAttribute(name);
}
function partPath(target) {
  if (typeof target !== "string" || !target || target.length > 512 ||
      target.includes("\\") || target.includes(":") || target.includes("?") || target.includes("#")) fail("invalid worksheet relationship target");
  const absolute = target.startsWith("/");
  const clean = absolute ? target.slice(1) : target;
  const parts = clean.split("/");
  if (parts.some(p => !p || p === "." || p === "..")) fail("unsafe worksheet relationship path");
  const path = absolute || clean.startsWith("xl/") ? clean : "xl/" + clean;
  if (!path.startsWith("xl/worksheets/") || !path.endsWith(".xml")) fail("worksheet relationship points outside the worksheet folder");
  return path;
}
function columnNumber(reference) {
  const match = /^([A-Z]{1,3})([1-9]\d*)$/.exec(reference ?? "");
  if (!match) fail("cell coordinate is invalid");
  let value = 0;
  for (const ch of match[1]) value = value * 26 + ch.charCodeAt(0) - 64;
  const row = Number(match[2]);
  if (!Number.isSafeInteger(row) || value > BrowserXlsxLimits.maxColumnsPerSheet) fail("cell coordinate exceeds import limits");
  return { column: value, row };
}
function boolAttr(value) { return value === "1" || value === "true"; }

function readSharedStrings(zip) {
  const bytes = zip.get("xl/sharedStrings.xml");
  if (!bytes) return [];
  const doc = xmlDocument(bytes, "shared strings");
  return elements(doc, "si").map(si => {
    const value = si.textContent ?? "";
    if (value.length > BrowserXlsxLimits.maxCellCharacters) fail("shared string exceeds cell text limit");
    return value;
  });
}
function readRelationships(zip, relationshipPath="xl/_rels/workbook.xml.rels", options={}) {
  const bytes = zip.get(relationshipPath);
  if (!bytes) fail("relationships are missing: " + relationshipPath);
  const doc = xmlDocument(bytes, "relationships " + relationshipPath);
  const map = new Map();
  for (const rel of elements(doc, "Relationship", PKG_REL_NS)) {
    const id = attr(rel, "Id"), target = attr(rel, "Target"), type = attr(rel, "Type");
    const targetMode = attr(rel, "TargetMode") || null;
    if (!id || !target || !type || map.has(id) || (!options.allowExternal && targetMode === "External")) fail("invalid relationship entry");
    map.set(id, { target, type, targetMode });
  }
  return map;
}
function relationshipPartPath(partPath) {
  const slash=partPath.lastIndexOf("/");
  return partPath.slice(0,slash)+"/_rels/"+partPath.slice(slash+1)+".rels";
}
function safeHttpUrl(value) {
  try {
    const url=new URL(value);
    return url.protocol==="https:"||url.protocol==="http:" ? url.href : null;
  } catch { return null; }
}
function readSheet(zip, path, sharedStrings, name, state, globalCount) {
  const bytes = zip.get(path);
  if (!bytes) fail("worksheet part is missing: " + path);
  const doc = xmlDocument(bytes, "worksheet " + name);
  const sheetData = elements(doc, "sheetData")[0];
  if (!sheetData) fail("worksheet has no sheetData section");
  const rows = [];
  let cellCount = 0, lastRow = 0;
  for (const rowNode of direct(sheetData, "row")) {
    const rowNumber = Number(attr(rowNode, "r"));
    if (!Number.isSafeInteger(rowNumber) || rowNumber < 1 || rowNumber <= lastRow ||
        rowNumber > BrowserXlsxLimits.maxRowsPerSheet) fail("worksheet row order or row limit is invalid");
    lastRow = rowNumber;
    const cells = [];
    let lastColumn = 0;
    for (const cellNode of direct(rowNode, "c")) {
      const coordinate = columnNumber(attr(cellNode, "r"));
      if (coordinate.row !== rowNumber || coordinate.column <= lastColumn) fail("worksheet cell coordinates are inconsistent");
      lastColumn = coordinate.column;
      const type = attr(cellNode, "t") || "n";
      const valueNode = direct(cellNode, "v")[0] ?? null;
      const formulaNode = direct(cellNode, "f")[0] ?? null;
      const inlineNode = direct(cellNode, "is")[0] ?? null;
      const raw = valueNode?.textContent ?? null;
      const formula = formulaNode?.textContent ?? null;
      let value = raw;
      if (type === "s") {
        const index = Number(raw);
        if (!Number.isSafeInteger(index) || index < 0 || index >= sharedStrings.length) fail("shared string index is invalid");
        value = sharedStrings[index];
      } else if (type === "inlineStr") value = inlineNode?.textContent ?? "";
      else if (type === "b") {
        if (raw !== "0" && raw !== "1") fail("boolean cell value is invalid");
        value = raw === "1";
      } else if (type === "e") value = raw;
      else if (type === "n" && raw !== null && raw !== "" && !Number.isFinite(Number(raw))) fail("numeric cell value is invalid");
      if (typeof value === "string" && value.length > BrowserXlsxLimits.maxCellCharacters) fail("cell text limit exceeded");
      cells.push({
        address: attr(cellNode, "r"),
        row: rowNumber,
        column: coordinate.column,
        rawValue: raw,
        value,
        rawType: type,
        formula,
        formulaCachedValue: formula === null ? null : raw,
        formulaWithoutCachedValue: formula !== null && raw === null,
        styleIndex: attr(cellNode, "s") === null ? null : Number(attr(cellNode, "s"))
      });
      cellCount++;
      if (cellCount > BrowserXlsxLimits.maxCellsPerWorkbook ||
          globalCount + cellCount > BrowserXlsxLimits.maxCellsPerWorkbook) fail("workbook cell limit exceeded");
    }
    rows.push({ row: rowNumber, hidden: boolAttr(attr(rowNode, "hidden")), cells });
  }
  const hiddenColumns = [];
  for (const col of elements(doc, "col")) {
    if (boolAttr(attr(col, "hidden"))) {
      const min = Number(attr(col, "min")), max = Number(attr(col, "max"));
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 1 || max < min ||
          max > BrowserXlsxLimits.maxColumnsPerSheet) fail("hidden column range is invalid");
      hiddenColumns.push({ min, max });
    }
  }
  const mergedRanges = elements(doc, "mergeCell").map(node => {
    const ref = attr(node, "ref");
    if (typeof ref !== "string" || !/^[A-Z]{1,3}[1-9]\d*(?::[A-Z]{1,3}[1-9]\d*)?$/.test(ref)) fail("merged cell range is invalid");
    return ref;
  });
  const relPath=relationshipPartPath(path);
  const sheetRelationships=zip.has(relPath)?readRelationships(zip,relPath,{allowExternal:true}):new Map();
  const linksByAddress=new Map();
  let hyperlinkCount=0,unsafeHyperlinkCount=0;
  for(const node of elements(doc,"hyperlink")){
    const ref=attr(node,"ref");
    if(typeof ref!=="string"||!ref)continue;
    const address=ref.split(":")[0].toUpperCase();
    const id=attr(node,"id",REL_NS);
    const relationship=id?sheetRelationships.get(id):null;
    const validRelationship=relationship?.type.endsWith("/hyperlink")?relationship:null;
    const target=validRelationship?.target??null;
    const targetMode=validRelationship?.targetMode??null;
    const location=attr(node,"location")??null;
    const safeUrl=targetMode==="External"?safeHttpUrl(target):null;
    const hyperlink={target,targetMode,safeUrl,display:attr(node,"display")??null,location};
    linksByAddress.set(address,hyperlink);
    hyperlinkCount++;
    if((id&&!validRelationship)||(target&&!safeUrl))unsafeHyperlinkCount++;
  }
  for(const row of rows)for(const cell of row.cells)if(linksByAddress.has(cell.address))cell.hyperlink=linksByAddress.get(cell.address);
  return {
    name, state: state === "hidden" || state === "veryHidden" ? state : "visible",
    hidden: state === "hidden" || state === "veryHidden",
    path, rows, hiddenColumns, mergedRanges, cellCount, hyperlinkCount, unsafeHyperlinkCount
  };
}

export async function readBrowserXlsxFile(file, options = {}) {
  try {
    if (!file || typeof file.name !== "string" || !/\.xlsx$/i.test(file.name) ||
        typeof file.size !== "number" || typeof file.arrayBuffer !== "function") fail("a local .xlsx file is required");
    if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > BrowserXlsxLimits.maxFileBytes) fail("file size is outside the 2.5 MB limit");
    const metadataOnly = options.metadataOnly === true;
    const selectedName = typeof options.sheetName === "string" && options.sheetName.length ? options.sheetName : null;
    const raw = await file.arrayBuffer();
    if (!(raw instanceof ArrayBuffer) || raw.byteLength !== file.size || raw.byteLength > BrowserXlsxLimits.maxFileBytes) fail("file changed while being read");
    const zip = await readSafeZip(new Uint8Array(raw));
    if (!zip.has("xl/workbook.xml")) fail("workbook.xml is missing");
    const workbook = xmlDocument(zip.get("xl/workbook.xml"), "workbook");
    const relationships = readRelationships(zip,"xl/_rels/workbook.xml.rels");
    const sharedStrings = metadataOnly ? [] : readSharedStrings(zip);
    const sheetsNode = elements(workbook, "sheets")[0];
    if (!sheetsNode) fail("workbook has no sheets");
    const sheetNodes = direct(sheetsNode, "sheet");
    if (!sheetNodes.length || sheetNodes.length > BrowserXlsxLimits.maxSheets) fail("sheet count is outside supported bounds");
    const sheets = [], seenIds = new Set();
    let totalCells = 0, foundSelected = false;
    for (const sheetNode of sheetNodes) {
      const name = attr(sheetNode, "name"), id = attr(sheetNode, "id", REL_NS);
      if (!name || name.length > 128 || !id || seenIds.has(id)) fail("invalid or duplicate worksheet identity");
      seenIds.add(id);
      const rel = relationships.get(id);
      if (!rel || !rel.type.endsWith("/worksheet")) fail("worksheet relationship is missing or invalid");
      const path = partPath(rel.target);
      const state = attr(sheetNode, "state") || "visible";
      const shouldLoad = !metadataOnly && (!selectedName || name === selectedName);
      if (!shouldLoad) {
        sheets.push({
          order:sheets.length,name,state:state==="hidden"||state==="veryHidden"?state:"visible",
          hidden:state==="hidden"||state==="veryHidden",path,rows:[],hiddenColumns:[],
          mergedRanges:[],cellCount:0,loaded:false
        });
        continue;
      }
      if (name === selectedName) foundSelected = true;
      const parsed = readSheet(zip, path, sharedStrings, name, state, totalCells);
      totalCells += parsed.cellCount;
      sheets.push({ order:sheets.length, ...parsed, loaded:true });
    }
    if (selectedName && !foundSelected) fail("selected worksheet does not exist");
    return {
      status: "REVIEW_REQUIRED",
      sourceKind: "xlsx",
      file: { name: file.name, bytes: raw.byteLength },
      sheets,
      metadataOnly,
      selectedSheetName:selectedName,
      warnings: [
        ...(sheets.some(s => s.hidden) ? ["Workbook contains hidden or very-hidden sheets; review them before choosing import content."] : []),
        ...(sheets.some(s => s.loaded && s.hiddenColumns.length) ? ["Selected worksheet contains hidden columns; their contents are preserved in the source inventory."] : []),
        ...(sheets.some(s => s.loaded && s.rows.some(r => r.hidden)) ? ["Selected worksheet contains hidden rows; their contents are preserved in the source inventory."] : []),
        ...(sheets.some(s => s.loaded && s.rows.some(r => r.cells.some(c => c.formula !== null))) ? ["Formula text and cached results are retained; formulas are never executed."] : []),
        ...(sheets.some(s => s.loaded && s.hyperlinkCount>0) ? ["Selected worksheet hyperlinks are preserved for review; external links are never opened automatically."] : []),
        ...(sheets.some(s => s.loaded && s.unsafeHyperlinkCount>0) ? ["Non-HTTP or invalid hyperlink targets are preserved as text but are not made clickable."] : [])
      ],
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
  } catch (error) {
    return {
      status: "HOLD",
      reason: String(error?.message ?? error).slice(0, 240),
      sheets: [],
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
  }
}
