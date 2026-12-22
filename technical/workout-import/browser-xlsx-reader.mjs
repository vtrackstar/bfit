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
function readDateSystem(workbook) {
  const properties = elements(workbook, "workbookPr")[0] ?? null;
  return boolAttr(attr(properties ?? { getAttribute: () => null }, "date1904")) ? "1904" : "1900";
}
function readDateStyleIndexes(zip) {
  const bytes = zip.get("xl/styles.xml");
  if (!bytes) return new Set();
  const doc = xmlDocument(bytes, "styles");
  const customFormats = new Map(elements(doc, "numFmt").map(node => [Number(attr(node, "numFmtId")), attr(node, "formatCode") ?? ""]));
  const builtInDateFormats = new Set([14,15,16,17,18,19,20,21,22,27,28,29,30,31,32,33,34,35,36,45,46,47,50,51,52,53,54,55,56,57,58]);
  const xfs = elements(doc, "cellXfs")[0];
  if (!xfs) return new Set();
  const indexes = new Set();
  for (const [index, xf] of direct(xfs, "xf").entries()) {
    const id = Number(attr(xf, "numFmtId") ?? 0);
    const format = customFormats.get(id) ?? "";
    const cleaned = format.replace(/"[^"]*"|\\.|_.|\*./g, "").toLowerCase();
    if (builtInDateFormats.has(id) || /(^|[^a-z])[ymdhis]+([^a-z]|$)/.test(cleaned)) indexes.add(index);
  }
  return indexes;
}
function excelSerialDate(raw, dateSystem) {
  const serial = Number(raw);
  if (!Number.isFinite(serial) || !Number.isInteger(serial) || serial < 0 || serial > 2958465 || (dateSystem === "1900" && serial === 60)) return null;
  const base = dateSystem === "1904" ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, serial < 60 ? 31 : 30);
  const offset = dateSystem === "1904" || serial < 60 ? serial : serial;
  const date = new Date(base + offset * 86400000);
  return Number.isFinite(date.valueOf()) ? date.toISOString().slice(0, 10) : null;
}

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
  const map = new Map();
  for (const rel of elements(doc, "Relationship", PKG_REL_NS)) {
    const id = attr(rel, "Id"), target = attr(rel, "Target"), type = attr(rel, "Type");
    if (!id || !target || !type || map.has(id) || attr(rel, "TargetMode") === "External") fail("invalid or external workbook relationship");
    map.set(id, { target, type });
  }
  return map;
}
function readSheet(zip, path, sharedStrings, name, state, globalCount, dateSystem, dateStyleIndexes) {
  const bytes = zip.get(path);
  if (!bytes) fail("worksheet part is missing: " + path);
  const doc = xmlDocument(bytes, "worksheet " + name);
  const sheetData = elements(doc, "sheetData")[0];
  if (!sheetData) fail("worksheet has no sheetData section");
  const rows = [];
  const sharedSequentialFormulas = new Map();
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
      let formula = formulaNode?.textContent ?? null;
      // Reconstruct only a shared vertical previous-row-plus-constant expression.
      // This is source normalization, not formula evaluation. Other shared
      // expressions remain held by the review adapters.
      if (formulaNode && attr(formulaNode, "t") === "shared") {
        const si=attr(formulaNode,"si"),address=attr(cellNode,"r"),range=attr(formulaNode,"ref");
        const match=/^([A-Z]{1,3})([1-9]\d*)\+([17])$/.exec(formula??"");
        const vertical=/^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(range??"");
        if(formula && si!==null && match && vertical && vertical[1]===vertical[3] && match[1]===vertical[1] &&
           address===vertical[1]+vertical[2] && Number(match[2])===rowNumber-1 && Number(vertical[4])>=rowNumber && Number(vertical[4])<=BrowserXlsxLimits.maxRowsPerSheet && !sharedSequentialFormulas.has(si)){
          sharedSequentialFormulas.set(si,{column:coordinate.column,letters:vertical[1],first:rowNumber,last:Number(vertical[4]),increment:match[3]});
        }else if(formula){sharedSequentialFormulas.delete(si);}
        else if(formula==="" && range===null && si!==null){
          const base=sharedSequentialFormulas.get(si);
          if(base&&coordinate.column===base.column&&rowNumber>base.first&&rowNumber<=base.last){formula=base.letters+(rowNumber-1)+"+"+base.increment;}
        }
      }
      const rawText = valueNode?.textContent ?? null;
      const raw = formula !== null && rawText === "" ? null : rawText;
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
      const styleIndex = attr(cellNode, "s") === null ? null : Number(attr(cellNode, "s"));
      const dateFormatted = type === "n" && raw !== null && dateStyleIndexes.has(styleIndex);
      if (dateFormatted) {
        const converted = excelSerialDate(raw, dateSystem);
        if (!converted) fail("date-formatted cell " + attr(cellNode, "r") + " cannot be safely converted; review the source date or time format");
        value = converted;
      }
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
        styleIndex,
        valueKind: dateFormatted ? "date" : "literal"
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

export async function readBrowserXlsxFile(file, options = {}) {
  try {
    if (!file || typeof file.name !== "string" || !/\.(xlsx|xlsm)$/i.test(file.name) ||
        typeof file.size !== "number" || typeof file.arrayBuffer !== "function") fail("a local .xlsx or .xlsm file is required");
    if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > BrowserXlsxLimits.maxFileBytes) fail("file size is outside the 2 MB limit");
    const raw = await file.arrayBuffer();
    if (!(raw instanceof ArrayBuffer) || raw.byteLength !== file.size || raw.byteLength > BrowserXlsxLimits.maxFileBytes) fail("file changed while being read");
    const zip = await readSafeZip(new Uint8Array(raw));
    if (!zip.has("xl/workbook.xml")) fail("workbook.xml is missing");
    const workbook = xmlDocument(zip.get("xl/workbook.xml"), "workbook");
    const relationships = readRelationships(zip);
    const dateSystem = readDateSystem(workbook);
    const sheetsNode = elements(workbook, "sheets")[0];
    if (!sheetsNode) fail("workbook has no sheets");
    const sheetNodes = direct(sheetsNode, "sheet");
    if (!sheetNodes.length || sheetNodes.length > BrowserXlsxLimits.maxSheets) fail("sheet count is outside supported bounds");
    const sheets = [], seenIds = new Set(), seenNames = new Set();
    for (const [order, sheetNode] of sheetNodes.entries()) {
      const name = attr(sheetNode, "name"), id = attr(sheetNode, "id", REL_NS);
      if (!name || name.length > 128 || seenNames.has(name) || !id || seenIds.has(id)) fail("invalid or duplicate worksheet identity");
      seenIds.add(id);seenNames.add(name);
      const rel = relationships.get(id);
      if (!rel || !rel.type.endsWith("/worksheet")) fail("worksheet relationship is missing or invalid");
      const state = attr(sheetNode, "state") || "visible";
      sheets.push({order,name,state,hidden:state==="hidden"||state==="veryHidden",path:partPath(rel.target),
        rows:[],hiddenColumns:[],mergedRanges:[],cellCount:0,unparsed:true});
    }
    const requested = typeof options.sheetName === "string" && options.sheetName.trim() ? options.sheetName.trim() : null;
    const metadataOnly = options.metadataOnly === true || (!requested && sheets.length > 1);
    if (metadataOnly) {
      return {
        status:"REVIEW_REQUIRED",sourceKind:/\.xlsm$/i.test(file.name)?"xlsm":"xlsx",file:{name:file.name,bytes:raw.byteLength},sheets,dateSystem,
        warnings:[
          ...(sheets.some(sheet=>sheet.hidden)?["Workbook contains hidden or very-hidden sheets; review them before choosing import content."]:[]),
          "Worksheet contents are parsed only after a worksheet is selected; other worksheets remain unread."
        ],
        authority:"none",saveAuthorized:false,executionAuthorized:false
      };
    }
    const selected = requested ? sheets.find(sheet=>sheet.name===requested) : sheets[0];
    if (!selected) fail("selected worksheet was not found in the workbook");
    const sharedStrings = readSharedStrings(zip);
    const dateStyleIndexes = readDateStyleIndexes(zip);
    const companionNames=Array.isArray(options.companionSheetNames)?options.companionSheetNames.filter(name=>typeof name==="string"&&name.trim()).map(name=>name.trim()):[];
    if(companionNames.length>10)fail("too many companion worksheets requested");
    const parseNames=new Set([selected.name,...companionNames]);
    const parsedByName=new Map();
    let parsedCellCount=0;
    for(const meta of sheets){
      if(!parseNames.has(meta.name))continue;
      const parsed=readSheet(zip,meta.path,sharedStrings,meta.name,meta.state,parsedCellCount,dateSystem,dateStyleIndexes);
      parsedCellCount+=parsed.cellCount;
      parsedByName.set(meta.name,{...meta,...parsed,unparsed:false});
    }
    const selectedSheet=parsedByName.get(selected.name);
    const parsedSheets=sheets.map(sheet=>parsedByName.get(sheet.name)??sheet);
    return {
      status:"REVIEW_REQUIRED",sourceKind:/\.xlsm$/i.test(file.name)?"xlsm":"xlsx",file:{name:file.name,bytes:raw.byteLength},sheets:parsedSheets,dateSystem,
      warnings:[
        ...(parsedSheets.some(sheet=>sheet.hidden)?["Workbook contains hidden or very-hidden sheets; review them before choosing import content."]:[]),
        ...(parsedSheets.some(sheet=>!sheet.unparsed&&sheet.hiddenColumns.length)?["A parsed worksheet contains hidden columns; their contents are preserved in the source inventory."]:[]),
        ...(parsedSheets.some(sheet=>!sheet.unparsed&&sheet.rows.some(row=>row.hidden))?["A parsed worksheet contains hidden rows; their contents are preserved in the source inventory."]:[]),
        ...(parsedSheets.some(sheet=>!sheet.unparsed&&sheet.rows.some(row=>row.cells.some(cell=>cell.formula!==null)))?["Formula text and cached results are retained; formulas are never executed."]:[]),
        ...(parsedSheets.length>1?["Only the selected worksheet and explicitly required companion worksheets were parsed; other worksheet contents were not read."]:[])
      ],
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  } catch (error) {
    return {
      status:"HOLD",reason:String(error?.message??error).slice(0,240),sheets:[],
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  }
}