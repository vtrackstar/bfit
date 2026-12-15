import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const files = new Map([
  ["/technical/workout-import/browser-xlsx-reader.mjs", "technical/workout-import/browser-xlsx-reader.mjs"],
  ["/technical/workout-import/browser-xlsx-review-bridge.mjs", "technical/workout-import/browser-xlsx-review-bridge.mjs"],
  ["/technical/workout-import/assemble-xlsx-review-draft.mjs", "technical/workout-import/assemble-xlsx-review-draft.mjs"],
  ["/technical/workout-import/preview-delimited.mjs", "technical/workout-import/preview-delimited.mjs"],
  ["/technical/workout-import/assemble-review-draft.mjs", "technical/workout-import/assemble-review-draft.mjs"],
  ["/technical/workout-import/browser-personal-import.mjs", "technical/workout-import/browser-personal-import.mjs"],
  ["/technical/workout-import/browser-file-intake.mjs", "technical/workout-import/browser-file-intake.mjs"],
  ["/technical/workout-import/browser-docx-review-bridge.mjs", "technical/workout-import/browser-docx-review-bridge.mjs"],
  ["/technical/workout-import/browser-docx-reader.mjs", "technical/workout-import/browser-docx-reader.mjs"],
  ["/technical/workout-import/assemble-docx-review-draft.mjs", "technical/workout-import/assemble-docx-review-draft.mjs"],
  ["/technical/workout-import/personal-store-adapter-candidate.mjs", "technical/workout-import/personal-store-adapter-candidate.mjs"],
  ["/technical/workout-import/program-contract-candidate.mjs", "technical/workout-import/program-contract-candidate.mjs"],
  ["/technical/workout-import/personal-records-candidate.mjs", "technical/workout-import/personal-records-candidate.mjs"],
  ["/technical/workout-import/native-session-runner-candidate.mjs", "technical/workout-import/native-session-runner-candidate.mjs"],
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

  const simpleBase64 = "UEsDBBQAAAAIAMONj12aI1FXoQAAAPsAAAAPAAAAeGwvd29ya2Jvb2sueG1sjY87EoMwDESv4tEBMKRIwRho0qTLFRwQwYNteSTnc/x4IPSp9NnR064ZPsGrF7I4ih00VQ1Db97E651oVUWM0sGSc2q1lnHBYKWihLEoM3GwuYz80JIY7SQLYg5en+r6rIN1EXZCy/8waJ7diBcanwFj3iGM3uZiTRaXBHqzfZBfVdEG7OBW3FO0HtS2vU4lByhuXWn4OjWge6OPQ31k679QSwMEFAAAAAgAw42PXW026XSaAAAABgEAABoAAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc43POw7CMAwG4KtEPkDdMjCgpl1YWBEXiFK3qdo8FJvX7YkYEJUYmCz/tj7Lbf/wq7pR5jkGDU1VQ9+1Z1qNlIDdnFiVjcAanEg6ILJ15A1XMVEokzFmb6S0ecJk7GImwl1d7zF/G7A11WnQkE9DA+ryTPSPHcdxtnSM9uopyI8TeI95YUckBTV5ItHwiRjfpamKCti1uPmwewFQSwMEFAAAAAgAw42PXaMYCb+iAAAAVAEAABQAAAB4bC9zaGFyZWRTdHJpbmdzLnhtbGXQzQrCMAwH8FcZvbtODx6k6xDmwcNA9AnqFu1g/bDJZL69HR6E9vj/JSQholnMVLwh4OhszbZlxRopEKmIbrFmmsgfOMdeg1FYOg82Vh4uGEUxhidHH0ANqAHITHxXVXtu1GhZHDNKQfLcCk5S8DX9pFWflG6A6wUpnxYI/YiQtxOmdgWfmUqhc3bItx+7bMFrVpTiPYXLjHoz+z/z+Dn5BVBLAwQUAAAACADDjY9dUtI/O98AAACmAgAAGAAAAHhsL3dvcmtzaGVldHMvc2hlZXQxLnhtbH2Sa47CIBCAr9JwAKcFH+uGYnz1HqSL20YpDZDq8UVjyEBM/zHz8fiYGb576FsxKet6M9SkWpRkJ/jd2KvrlPJFoIOrSef9+Avg2k5p6RZmVEMgF2O19CG0/+BGq+Tf+5C+AS3LNWjZD0Twd+4kvRTcmnthwysh274W+4oUviYuxJMoOUyCQ/thB8yqlB0xoyk7YcZSdsZsmbIGs1VkEJyjOI3iFG1eZ+KYbTJxzH4yccy2mTj99p2GzsmyKMtwJfMysxlbNmObXJr158y+daZh2UWJ7pJAyKBhgTiF4glQSwECFAMUAAAACADDjY9dmiNRV6EAAAD7AAAADwAAAAAAAAAAAAAAgAEAAAAAeGwvd29ya2Jvb2sueG1sUEsBAhQDFAAAAAgAw42PXW026XSaAAAABgEAABoAAAAAAAAAAAAAAIABzgAAAHhsL19yZWxzL3dvcmtib29rLnhtbC5yZWxzUEsBAhQDFAAAAAgAw42PXaMYCb+iAAAAVAEAABQAAAAAAAAAAAAAAIABoAEAAHhsL3NoYXJlZFN0cmluZ3MueG1sUEsBAhQDFAAAAAgAw42PXVLSPzvfAAAApgIAABgAAAAAAAAAAAAAAIABdAIAAHhsL3dvcmtzaGVldHMvc2hlZXQxLnhtbFBLBQYAAAAABAAEAA0BAACJAwAAAAA=";
  const reviewResult = await page.evaluate(async base64 => {
    const { assembleBrowserXlsxReviewDraft } = await import("/technical/workout-import/browser-xlsx-review-bridge.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal.xlsx");
    return await assembleBrowserXlsxReviewDraft(file, { sheetName: "Personal" });
  }, simpleBase64);
  assert.equal(reviewResult.status, "REVIEW_REQUIRED", JSON.stringify(reviewResult));
  assert.equal(reviewResult.draft.sourceKind, "xlsx");
  assert.equal(reviewResult.draft.sourceSheet, "Personal");
  assert.equal(reviewResult.draft.sessions.length, 1);
  assert.equal(reviewResult.draft.sessions[0].movements.length, 2);
  assert.equal(reviewResult.draft.sourceRowCount, 3);
  assert.equal(reviewResult.saveAuthorized, false);
  assert.equal(reviewResult.executionAuthorized, false);
  console.log("PASS browser XLSX review bridge: explicit sheet selection, shared session assembly and source-row retention");
  const personalResult = await page.evaluate(async base64 => {
    const { prepareBrowserPersonalImport } = await import("/technical/workout-import/browser-personal-import.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal.xlsx");
    let id=0;
    return await prepareBrowserPersonalImport(file, {
      name:"Imported XLSX Program", sheetName:"Personal",
      executionMetricBySourceRow:{"2":"repetitions","3":"repetitions"},
      now:"2026-12-15T18:00:00.000Z",
      idFactory:()=> "bfitxlsx" + String(++id).padStart(8,"0")
    });
  }, simpleBase64);
  assert.equal(personalResult.status, "READY_FOR_EXPLICIT_SAVE", JSON.stringify(personalResult));
  assert.equal(personalResult.program.source.kind, "xlsx");
  assert.equal(personalResult.program.sessions.length, 1);
  assert.equal(personalResult.program.sessions[0].movements.length, 2);
  assert.equal(personalResult.saveAuthorized, false);
  assert.equal(personalResult.executionAuthorized, false);
  console.log("PASS browser XLSX-to-Personal pipeline: review assembly, metric mapping and validated record preparation");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
