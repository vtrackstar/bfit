import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const files = new Map([
  ["/technical/workout-import/browser-docx-reader.mjs", "technical/workout-import/browser-docx-reader.mjs"],
  ["/technical/workout-import/browser-docx-review-bridge.mjs", "technical/workout-import/browser-docx-review-bridge.mjs"],
  ["/technical/workout-import/assemble-docx-review-draft.mjs", "technical/workout-import/assemble-docx-review-draft.mjs"],
  ["/technical/workout-import/preview-delimited.mjs", "technical/workout-import/preview-delimited.mjs"],
  ["/technical/workout-import/assemble-review-draft.mjs", "technical/workout-import/assemble-review-draft.mjs"],
  ["/technical/workout-import/browser-zip-reader.mjs", "technical/workout-import/browser-zip-reader.mjs"]
]);
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  const file = files.get(path);
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
  res.end(readFileSync(resolve(root, file)));
});
await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const base64 = "UEsDBBQAAAAIACyNj10zqokpVAEAAEADAAARAAAAd29yZC9kb2N1bWVudC54bWyNU8tOwzAQvPcrrHxAnVaIQ9QEgYQEh0KlHDi7zpJGjR+st0n79zhOUpU+gIu99u7M7GzixcNe1awBdJXRaTSbxtFDtmiTwsidAk3Mp7VL2jTaENmEcyc3oISbGgva5z4NKkH+iCVvDRYWjQTnKl2qms/j+J4rUemoo1yb4pBNfGC7k11h2HI61MDapBF1Gr2AKDx0FvFswY81YaFshaZEodi777apoO0qKNRhX31BrneqD6q6qUeNuCMPuddivLsbBAfAhfQHwJbNfggOyxo9Bx0spJEVJQw8p9jHJcu7iRh9vWFa16GwL5fZ6GGAP+8BZeXgEhxu5HVUDuRuI3iQm5ypkuw9l1gVuRV6HM68H1izBCyPXwrBkUAa/I7Q0xaehNwy97UTdKWRP22/eX4omDb0i/PeR9g6tn+5622ctc1vUbaJA0kr5J6PD79wF4zPI/sGUEsBAhQDFAAAAAgALI2PXTOqiSlUAQAAQAMAABEAAAAAAAAAAAAAAIABAAAAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAABAAEAPwAAAIMBAAAAAA==";
  const result = await page.evaluate(async base64 => {
    const { readBrowserDocxFile } = await import("/technical/workout-import/browser-docx-reader.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "strength-plan.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    return await readBrowserDocxFile(file);
  }, base64);
  assert.equal(result.status, "REVIEW_REQUIRED", JSON.stringify(result));
  assert.equal(result.blocks.length, 3);
  assert.equal(result.blocks[0].paragraph.style, "Heading1");
  assert.equal(result.blocks[0].paragraph.text, "Program Overview");
  assert.deepEqual(result.blocks[1].paragraph.numbering, { id: "4", level: "0" });
  assert.deepEqual(result.blocks[1].paragraph.breaks, [{ type: "page" }]);
  const table = result.blocks[2].table;
  assert.equal(table.rowCount, 3);
  assert.equal(table.rows[1].cells[0].text, "Back squat\nNested note");
  assert.equal(table.rows[1].cells[0].gridSpan, 2);
  assert.equal(table.rows[1].cells[0].verticalMerge, "restart");
  assert.equal(table.rows[1].cells[0].nestedTables[0].rows[0].cells[0].text, "Nested note");
  assert.equal(table.rows[2].cells[0].verticalMerge, "continue");
  assert.equal(result.tableCount, 2);
  assert.equal(result.cellCount, 5);
  assert.equal(result.paragraphCount, 7);
  assert.equal(result.saveAuthorized, false);
  assert.equal(result.executionAuthorized, false);

  const simpleBase64 = "UEsDBBQAAAAIAPCNj12aMv6cCQEAANcDAAARAAAAd29yZC9kb2N1bWVudC54bWy9k81uhCAUhfd9CsO+gzNNm8Yos5km3TQx9QkYvFUT+Slcx/Hti1i7mYkJm26Ayz3fgZNAfrzKPrmAdZ1WBdnvUnJk+ZjVWgwSFCa+rVw2FqRFNBmlTrQgudtpA8r3vrSVHH1pGzpqWxurBTjXqUb29JCmL1TyTpHZ8qzriT34hZkrU9owVTj1kIzZhfcFeQdee3RPKMvpnyYMyEqrG8tlojSCm9sYRHaRBmc898u8IIKtp/1anPh0C4YdcR94u4IVnYM4qgK8c8Et4hPMBkFDoq1gH1rVsdmq74FjHPIUJ3/+70jl4NrHwcRBhzj5a3QoeusXu7U60+WN+6YDgaVdFOFnzYv117IfUEsBAhQDFAAAAAgA8I2PXZoy/pwJAQAA1wMAABEAAAAAAAAAAAAAAIABAAAAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAABAAEAPwAAADgBAAAAAA==";
  const reviewResult = await page.evaluate(async base64 => {
    const { assembleBrowserDocxReviewDraft } = await import("/technical/workout-import/browser-docx-review-bridge.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal-plan.docx");
    return await assembleBrowserDocxReviewDraft(file, { sessionLabelByBlock: { "1": "Monday AM" } });
  }, simpleBase64);
  assert.equal(reviewResult.status, "REVIEW_REQUIRED", JSON.stringify(reviewResult));
  assert.equal(reviewResult.draft.sourceKind, "docx");
  assert.equal(reviewResult.draft.sessions.length, 1);
  assert.equal(reviewResult.draft.sessions[0].sourceSessionLabel, "Monday AM");
  assert.equal(reviewResult.draft.sessions[0].movements.length, 2);
  assert.equal(reviewResult.draft.sourceRowCount, 3);
  assert.ok(reviewResult.draft.sourceNotes.some(note => note.text.includes("Program notes")));
  assert.ok(reviewResult.draft.sourceNotes.some(note => note.text.includes("User-selected session label")));
  assert.equal(reviewResult.saveAuthorized, false);
  assert.equal(reviewResult.executionAuthorized, false);
  console.log("PASS browser DOCX review bridge: explicit session mapping, paragraph provenance and shared session assembly");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
