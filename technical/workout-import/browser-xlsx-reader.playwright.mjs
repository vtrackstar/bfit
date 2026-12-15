import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const files = new Map([
  ["/technical/workout-import/browser-xlsx-reader.mjs", "technical/workout-import/browser-xlsx-reader.mjs"],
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
  const base64 = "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";
  const result = await page.evaluate(async base64 => {
    const { readBrowserXlsxFile } = await import("/technical/workout-import/browser-xlsx-reader.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "strength-plan.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    return await readBrowserXlsxFile(file);
  }, base64);
  assert.equal(result.status, "REVIEW_REQUIRED", JSON.stringify(result));
  assert.equal(result.sheets.length, 2);
  const strength = result.sheets[0];
  assert.equal(strength.name, "Strength");
  assert.equal(strength.order, 0);
  assert.equal(strength.hidden, false);
  assert.equal(strength.rows[1].cells[1].value, "Back squat");
  assert.equal(strength.rows[1].cells[1].address, "B2");
  assert.equal(strength.rows[1].cells[3].formula, "5+0");
  assert.equal(strength.rows[1].cells[3].formulaCachedValue, "5");
  assert.equal(strength.rows[1].cells[3].formulaWithoutCachedValue, false);
  assert.equal(strength.rows.find(row => row.row === 4).hidden, true);
  assert.deepEqual(strength.hiddenColumns, [{ min: 4, max: 4 }]);
  assert.deepEqual(strength.mergedRanges, ["A1:B1"]);
  assert.equal(result.sheets[1].hidden, true);
  assert.equal(result.saveAuthorized, false);
  assert.equal(result.executionAuthorized, false);
  console.log("PASS browser XLSX parser: multi-sheet order, shared/rich strings, cell provenance, formula cache, hidden rows/columns/sheets and merged cells");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
