import { readSafeZip } from "./browser-zip-reader.mjs";

export const BrowserXlsxLimits = Object.freeze({
  maxFileBytes: 2_000_000,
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
function readRelationships(zip) {
  const bytes = zip.get("xl/_rels/workbook.xml.rels");
  if (!bytes) fail("workbook relationships are missing");
  const doc = xmlDocument(bytes, "workbook relationships");
  const map = new Map(), seenIds = new Set();
  let externalCount = 0;
  for (const rel of elements(doc, "Relationship", PKG_REL_NS)) {
    const id = attr(rel, "Id"), target = attr(rel, "Target"), type = attr(rel, "Type");
    if (!id || !target || !type || seenIds.has(id)) fail("invalid or duplicate workbook relationship");
    seenIds.add(id);
    if (attr(rel, "TargetMode") === "External") { externalCount++; continue; }
    map.set(id, { target, type });
  }
  return { map, externalCount };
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
  return {
    name, state: state === "hidden" || state === "veryHidden" ? state : "visible",
    hidden: state === "hidden" || state === "veryHidden",
    path, rows, hiddenColumns, mergedRanges, cellCount
  };
}

function readWorkbookMetadata(zip) {
  if (!zip.has("xl/workbook.xml")) fail("workbook.xml is missing");
  const workbook = xmlDocument(zip.get("xl/workbook.xml"), "workbook");
  const workbookPr = elements(workbook, "workbookPr")[0];
  const date1904Value = workbookPr ? attr(workbookPr, "date1904") : null;
  const dateSystem = date1904Value === "1" || date1904Value === "true" ? "1904" : "1900";
  const relationshipInfo = readRelationships(zip);
  const sheetsNode = elements(workbook, "sheets")[0];
  if (!sheetsNode) fail("workbook has no sheets");
  const sheetNodes = direct(sheetsNode, "sheet");
  if (!sheetNodes.length || sheetNodes.length > BrowserXlsxLimits.maxSheets) fail("sheet count is outside supported bounds");
  const sheets = [], seenIds = new Set(), seenNames = new Set();
  for (const sheetNode of sheetNodes) {
    const name = attr(sheetNode, "name"), id = attr(sheetNode, "id", REL_NS);
    if (!name || name.length > 128 || !id || seenIds.has(id) || seenNames.has(name)) fail("invalid or duplicate worksheet identity");
    seenIds.add(id);seenNames.add(name);
    const rel = relationshipInfo.map.get(id);
    if (!rel || !rel.type.endsWith("/worksheet")) fail("worksheet relationship is missing or invalid");
    const state = attr(sheetNode, "state") || "visible";
    sheets.push({ order:sheets.length,name,state,hidden:state==="hidden"||state==="veryHidden",path:partPath(rel.target),dateSystem });
  }
  return { sheets, externalRelationshipCount:relationshipInfo.externalCount, dateSystem };
}
function workbookArchiveFlags(archiveNames, externalRelationshipCount) {
  const names = archiveNames ?? [];
  return {
    hasVbaProject:names.some(name=>/^xl\/vbaProject\.bin$/i.test(name)),
    hasExternalLinks:externalRelationshipCount>0||names.some(name=>name.startsWith("xl/externalLinks/")),
    hasDrawings:names.some(name=>name.startsWith("xl/drawings/")),
    hasMedia:names.some(name=>name.startsWith("xl/media/"))
  };
}
function workbookWarnings(sheets, flags, includeSheetDetails = true, dateSystem = "1900") {
  return [
    ...(sheets.some(sheet=>sheet.hidden)?["Workbook contains hidden or very-hidden worksheets; choose only the source sheet you intend to review."]:[]),
    ...(includeSheetDetails&&sheets.some(sheet=>sheet.hiddenColumns?.length)?["Selected worksheet contains hidden columns; their contents remain in the source inventory."]:[]),
    ...(includeSheetDetails&&sheets.some(sheet=>sheet.rows?.some(row=>row.hidden))?["Selected worksheet contains hidden rows; their contents remain in the source inventory."]:[]),
    ...(includeSheetDetails&&sheets.some(sheet=>sheet.rows?.some(row=>row.cells.some(cell=>cell.formula!==null)))?["Formula text and cached results are retained; formulas are never executed."]:[]),
    ...(dateSystem==="1904"?["Workbook uses the 1904 date system; automatic Excel-serial date interpretation is held for review."]:[]),
    ...(flags.hasVbaProject?["VBA project detected; macros are never executed or imported."]:[]),
    ...(flags.hasExternalLinks?["External workbook links detected; targets are never followed."]:[]),
    ...(flags.hasDrawings||flags.hasMedia?["Drawings and media are skipped; only selected worksheet cell data is read."]:[])
  ];
}

export async function readBrowserXlsxFile(file, options = {}) {
  try {
    const inventoryOnly = options.inventoryOnly === true;
    const requestedSheet = typeof options.sheetName === "string" ? options.sheetName : null;
    if (!file || typeof file.name !== "string" || !/\.(xlsx|xlsm)$/i.test(file.name) ||
        typeof file.size !== "number" || typeof file.arrayBuffer !== "function") fail("a local .xlsx or .xlsm file is required");
    if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > BrowserXlsxLimits.maxFileBytes) fail("file size is outside the 2 MB compressed archive limit");
    const raw = await file.arrayBuffer();
    if (!(raw instanceof ArrayBuffer) || raw.byteLength !== file.size || raw.byteLength > BrowserXlsxLimits.maxFileBytes) fail("file changed while being read");
    const bytes = new Uint8Array(raw);
    const metadataNames = ["xl/workbook.xml","xl/_rels/workbook.xml.rels"];
    const metadataZip = await readSafeZip(bytes, undefined, { includeNames:metadataNames });
    const metadata = readWorkbookMetadata(metadataZip);
    const archiveNames = metadataZip.archiveNames;
    const flags = workbookArchiveFlags(archiveNames, metadata.externalRelationshipCount);
    const sourceKind = /\.xlsm$/i.test(file.name) ? "xlsm" : "xlsx";
    const baseWarnings = workbookWarnings(metadata.sheets, flags, false, metadata.dateSystem);

    if (inventoryOnly) {
      return {
        status:"REVIEW_REQUIRED",sourceKind,
        file:{name:file.name,bytes:raw.byteLength},
        sheets:metadata.sheets,
        dateSystem:metadata.dateSystem,
        warnings:baseWarnings,
        workbookFlags:flags,
        inventoryOnly:true,
        authority:"none",saveAuthorized:false,executionAuthorized:false
      };
    }

    if (requestedSheet === null) {
      const fullNames=[...metadataNames,"xl/sharedStrings.xml",...metadata.sheets.map(sheet=>sheet.path)];
      const fullZip=await readSafeZip(bytes, undefined, { includeNames:fullNames });
      const sharedStrings=readSharedStrings(fullZip);
      let totalCells=0;
      const sheets=metadata.sheets.map(descriptor=>{
        const parsed=readSheet(fullZip,descriptor.path,sharedStrings,descriptor.name,descriptor.state,totalCells);
        totalCells+=parsed.cellCount;
        return {...descriptor,...parsed,dateSystem:metadata.dateSystem};
      });
      return {
        status:"REVIEW_REQUIRED",sourceKind,
        file:{name:file.name,bytes:raw.byteLength},
        sheets,dateSystem:metadata.dateSystem,warnings:workbookWarnings(sheets,flags,true,metadata.dateSystem),workbookFlags:flags,
        inventoryOnly:false,authority:"none",saveAuthorized:false,executionAuthorized:false
      };
    }
    const selected = metadata.sheets.find(sheet=>sheet.name===requestedSheet);
    if (!selected) fail("selected worksheet does not exist");
    if (selected.hidden) fail("selected worksheet is hidden or very hidden; hidden worksheets require an explicit visibility decision");

    const selectedNames = [...metadataNames,"xl/sharedStrings.xml",selected.path];
    const selectedZip = await readSafeZip(bytes, undefined, { includeNames:selectedNames });
    const sharedStrings = readSharedStrings(selectedZip);
    const parsed = readSheet(selectedZip, selected.path, sharedStrings, selected.name, selected.state, 0);
    const sheets = metadata.sheets.map(sheet=>sheet.name===selected.name?{...sheet,...parsed,dateSystem:metadata.dateSystem}:sheet);
    return {
      status:"REVIEW_REQUIRED",sourceKind,
      file:{name:file.name,bytes:raw.byteLength},
      sheets,
      selectedSheetName:selected.name,dateSystem:metadata.dateSystem,
      warnings:workbookWarnings(sheets,flags,true,metadata.dateSystem),
      workbookFlags:flags,
      inventoryOnly:false,
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  } catch (error) {
    return {
      status:"HOLD",
      reason:String(error?.message??error).slice(0,240),
      sheets:[],
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  }
}
