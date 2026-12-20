import { readSafeZip } from "./browser-zip-reader.mjs";

export const BrowserDocxLimits = Object.freeze({
  maxFileBytes: 2_000_000,
  maxXmlBytes: 4_000_000,
  maxParagraphs: 10_000,
  maxTables: 500,
  maxRowsPerTable: 5_000,
  maxCells: 25_000,
  maxCellCharacters: 8_192,
  maxNestedTableDepth: 4
});
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const fail = message => { throw new Error("Document held for review: " + message); };
function descendants(node, name) { return [...node.getElementsByTagNameNS(W_NS, name)]; }
function direct(node, name) { return [...node.children].filter(child => child.localName === name && child.namespaceURI === W_NS); }
const WRAPPER_NODES = new Set(["sdt", "sdtContent", "customXml", "ins", "del", "smartTag", "moveTo", "moveFrom"]);
function wrappedChildren(node, name) {
  const found = [];
  const visit = parent => {
    for (const child of [...parent.children]) {
      if (child.namespaceURI !== W_NS) continue;
      if (child.localName === name) found.push(child);
      else if (WRAPPER_NODES.has(child.localName)) visit(child);
    }
  };
  visit(node);
  return found;
}
function val(node, name) { return node?.getAttributeNS(W_NS, name) ?? null; }
function parseXml(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > BrowserDocxLimits.maxXmlBytes) fail("document XML size limit exceeded");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(text)) fail("XML declarations are not permitted");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (descendants(doc, "parsererror").length || doc.documentElement?.localName === "parsererror") fail("document XML is malformed");
  return doc;
}
function paragraph(node, index) {
  const breaks = [], pieces = [];
  for (const child of descendants(node, "*")) {
    if (child.localName === "t") pieces.push(child.textContent ?? "");
    else if (child.localName === "tab") pieces.push("\t");
    else if (child.localName === "cr") { pieces.push("\n"); breaks.push({ type: "line" }); }
    else if (child.localName === "br") {
      const type = val(child, "type") || "line";
      pieces.push("\n"); breaks.push({ type: ["page", "column"].includes(type) ? type : "line" });
    }
  }
  const text = pieces.join("");
  if (text.length > BrowserDocxLimits.maxCellCharacters) fail("paragraph text limit exceeded");
  const pPr = direct(node, "pPr")[0] ?? null;
  const pStyle = pPr ? direct(pPr, "pStyle")[0] : null;
  const numPr = pPr ? direct(pPr, "numPr")[0] : null;
  const ilvl = numPr ? direct(numPr, "ilvl")[0] : null;
  const numId = numPr ? direct(numPr, "numId")[0] : null;
  return {
    index, text, style: pStyle ? val(pStyle, "val") : null,
    numbering: numPr ? { id: numId ? val(numId, "val") : null, level: ilvl ? val(ilvl, "val") : null } : null,
    breaks
  };
}
function parseTable(node, state, depth = 0) {
  if (depth > BrowserDocxLimits.maxNestedTableDepth) fail("nested table depth limit exceeded");
  state.tables++;
  if (state.tables > BrowserDocxLimits.maxTables) fail("table count limit exceeded");
  const rows = [];
  const rowNodes = wrappedChildren(node, "tr");
  if (rowNodes.length > BrowserDocxLimits.maxRowsPerTable) fail("table row limit exceeded");
  for (let rowIndex = 0; rowIndex < rowNodes.length; rowIndex++) {
    const rowNode = rowNodes[rowIndex], cells = [];
    for (const [cellIndex, cellNode] of wrappedChildren(rowNode, "tc").entries()) {
      state.cells++;
      if (state.cells > BrowserDocxLimits.maxCells) fail("table cell limit exceeded");
      const tcPr = direct(cellNode, "tcPr")[0] ?? null;
      const gridSpan = tcPr ? direct(tcPr, "gridSpan")[0] : null;
      const vMerge = tcPr ? direct(tcPr, "vMerge")[0] : null;
      const paragraphs = wrappedChildren(cellNode, "p").map((p, i) => {
        state.paragraphs++;
        if (state.paragraphs > BrowserDocxLimits.maxParagraphs) fail("paragraph count limit exceeded");
        return paragraph(p, i);
      });
      const span = gridSpan ? Number(val(gridSpan, "val") || "1") : 1;
      if (!Number.isSafeInteger(span) || span < 1 || span > 256) fail("table grid span is invalid");
      const nestedNodes = wrappedChildren(cellNode, "tbl");
      const nestedTables = nestedNodes.map(tbl => parseTable(tbl, state, depth + 1));
      const text = paragraphs.map(p => p.text).concat(nestedTables.map(t => t.text)).filter(Boolean).join("\n");
      if (text.length > BrowserDocxLimits.maxCellCharacters) fail("table cell text limit exceeded");
      cells.push({
        row: rowIndex + 1, column: cellIndex + 1,
        gridSpan: span,
        verticalMerge: vMerge ? (val(vMerge, "val") || "continue") : null,
        text, paragraphs, nestedTables,
        hasNestedTable: nestedTables.length > 0
      });
    }
    rows.push({ row: rowIndex + 1, cells });
  }
  const text = rows.map(row => row.cells.map(cell => cell.text).join("\t")).join("\n");
  return { rows, text, rowCount: rows.length, cellCount: rows.reduce((n, row) => n + row.cells.length, 0) };
}

export async function readBrowserDocxFile(file) {
  try {
    if (!file || typeof file.name !== "string" || !/\.docx$/i.test(file.name) ||
        typeof file.size !== "number" || typeof file.arrayBuffer !== "function") fail("a local .docx file is required");
    if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > BrowserDocxLimits.maxFileBytes) fail("file size is outside the 2 MB limit");
    const raw = await file.arrayBuffer();
    if (!(raw instanceof ArrayBuffer) || raw.byteLength !== file.size || raw.byteLength > BrowserDocxLimits.maxFileBytes) fail("file changed while being read");
    const zip = await readSafeZip(new Uint8Array(raw));
    const documentBytes = zip.get("word/document.xml");
    if (!documentBytes) fail("word/document.xml is missing");
    const doc = parseXml(documentBytes);
    const body = descendants(doc, "body")[0];
    if (!body) fail("document body is missing");
    const state = { tables: 0, cells: 0, paragraphs: 0 };
    const blocks = [];
    const bodyNodes = [];
    const collectBody = parent => {
      for (const node of [...parent.children]) {
        if (node.namespaceURI !== W_NS || node.localName === "sectPr") continue;
        if (WRAPPER_NODES.has(node.localName)) collectBody(node);
        else bodyNodes.push(node);
      }
    };
    collectBody(body);
    for (const node of bodyNodes) {
      if (node.localName === "p") {
        state.paragraphs++;
        if (state.paragraphs > BrowserDocxLimits.maxParagraphs) fail("paragraph count limit exceeded");
        blocks.push({ order: blocks.length, kind: "paragraph", paragraph: paragraph(node, state.paragraphs - 1) });
      } else if (node.localName === "tbl") {
        const table = parseTable(node, state);
        blocks.push({ order: blocks.length, kind: "table", table });
      } else {
        const text = descendants(node, "t").map(t => t.textContent ?? "").join("");
        blocks.push({ order: blocks.length, kind: "unclassified", localName: node.localName, text });
      }
    }
    const paragraphs = blocks.filter(b => b.kind === "paragraph").map(b => b.paragraph);
    const warnings = [];
    if (paragraphs.some(p => p.numbering)) warnings.push("Numbered or bulleted paragraphs are present; numbering metadata is preserved for review.");
    if (paragraphs.some(p => p.breaks.some(b => b.type === "page" || b.type === "column"))) warnings.push("Page or column breaks are present and preserved in paragraph metadata.");
    if (state.tables > 0) warnings.push("Tables are extracted with row, cell, span and merge coordinates.");
    if (state.cells && blocks.some(b => b.kind === "table" && b.table.rows.some(r => r.cells.some(c => c.hasNestedTable)))) warnings.push("Nested tables are present and retained as nested source blocks.");
    return {
      status: "REVIEW_REQUIRED",
      sourceKind: "docx",
      file: { name: file.name, bytes: raw.byteLength },
      blocks, paragraphCount: state.paragraphs, topLevelParagraphCount: paragraphs.length, tableCount: state.tables, cellCount: state.cells,
      warnings,
      authority: "none", saveAuthorized: false, executionAuthorized: false
    };
  } catch (error) {
    return {
      status: "HOLD", reason: String(error?.message ?? error).slice(0, 240),
      blocks: [], authority: "none", saveAuthorized: false, executionAuthorized: false
    };
  }
}
