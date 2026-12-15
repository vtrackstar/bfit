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
  ["/technical/workout-import/browser-personal-import.mjs", "technical/workout-import/browser-personal-import.mjs"],
  ["/technical/workout-import/browser-file-intake.mjs", "technical/workout-import/browser-file-intake.mjs"],
  ["/technical/workout-import/browser-xlsx-review-bridge.mjs", "technical/workout-import/browser-xlsx-review-bridge.mjs"],
  ["/technical/workout-import/browser-xlsx-reader.mjs", "technical/workout-import/browser-xlsx-reader.mjs"],
  ["/technical/workout-import/assemble-xlsx-review-draft.mjs", "technical/workout-import/assemble-xlsx-review-draft.mjs"],
  ["/technical/workout-import/personal-store-adapter-candidate.mjs", "technical/workout-import/personal-store-adapter-candidate.mjs"],
  ["/technical/workout-import/program-contract-candidate.mjs", "technical/workout-import/program-contract-candidate.mjs"],
  ["/technical/workout-import/personal-records-candidate.mjs", "technical/workout-import/personal-records-candidate.mjs"],
  ["/technical/workout-import/native-session-runner-candidate.mjs", "technical/workout-import/native-session-runner-candidate.mjs"],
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

  const simpleBase64 = "UEsDBBQAAAAIAByOj13HGhakKwEAADEEAAARAAAAd29yZC9kb2N1bWVudC54bWy9lMtugzAURPf9CuR9Y5I+VKFANq3ULiqh8gWOuSVIftW+QPj7GhNSVa0ieZMNtu/MGRgJ2O6OUiQ9WNdqlZP1KiW7YjtkteadBIWJl5XLhpwcEE1GqeMHkMyttAHltU9tJUN/tA0dtK2N1Ryca1UjBd2k6SOVrFVkitzreixu/MZMJ1PasFQ4CkiGrGciJ6/Aao+uCZ001cnZ1IpeLJb0rL3Vy+x+mtEzQM/p4YJFaXVjmUyURnCTjMH0Y9lbH4WjgZwY1sAp7hQVnhn3Yl7nSF4sPU63eGbjr+AAhgn/H3g5guWtgziqAnRxxAeYCwQNjS4Ve9eqju1WfXUM45C7OPvDtSuVnTvcdiYO2sTZn6JL0b95saMlmc7vuBcdcCzt7Ajf7LRZ/gfFN1BLAQIUAxQAAAAIAByOj13HGhakKwEAADEEAAARAAAAAAAAAAAAAACAAQAAAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAQABAD8AAABaAQAAAAA==";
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
  const programResult = await page.evaluate(async reviewResult => {
    const { createProgramContractCandidate } = await import("/technical/workout-import/program-contract-candidate.mjs");
    const { createPersonalProgramRecord, validatePersonalProgramRecord } = await import("/technical/workout-import/personal-records-candidate.mjs");
    const candidate = createProgramContractCandidate(reviewResult.draft, { name: "Imported DOCX Program" });
    let id = 0;
    const program = createPersonalProgramRecord(candidate, {
      name: "Imported DOCX Program",
      createdAt: "2026-12-15T18:00:00.000Z",
      idFactory: () => "bfitdocx" + String(++id).padStart(8, "0"),
      executionMetricBySourceRow: { "2": "repetitions", "3": "repetitions" }
    });
    validatePersonalProgramRecord(program);
    return program;
  }, reviewResult);
  assert.equal(programResult.source.kind, "docx");
  assert.equal(programResult.sessions.length, 1);
  assert.equal(programResult.sessions[0].movements.length, 2);
  const sourceNote = programResult.source.notes.find(note => note.text === "Program notes");
  assert.ok(sourceNote);
  assert.equal(sourceNote.paragraphIndex, 0);
  assert.deepEqual(sourceNote.numbering, { id: "4", level: "0" });
  assert.deepEqual(sourceNote.breaks, [{ type: "page" }]);
  console.log("PASS browser DOCX review bridge: explicit session mapping, paragraph provenance, Personal record validation and shared session assembly");
  const personalResult = await page.evaluate(async base64 => {
    const { prepareBrowserPersonalImport } = await import("/technical/workout-import/browser-personal-import.mjs");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal-plan.docx");
    let id=0;
    return await prepareBrowserPersonalImport(file, {
      name:"Imported DOCX Program", sessionLabelByBlock:{"1":"Monday AM"},
      executionMetricBySourceRow:{"2":"repetitions","3":"repetitions"},
      now:"2026-12-15T18:00:00.000Z",
      idFactory:()=> "bfitdocx" + String(++id).padStart(8,"0")
    });
  }, simpleBase64);
  assert.equal(personalResult.status, "READY_FOR_EXPLICIT_SAVE", JSON.stringify(personalResult));
  assert.equal(personalResult.program.source.kind, "docx");
  assert.equal(personalResult.program.sessions.length, 1);
  assert.equal(personalResult.program.sessions[0].movements.length, 2);
  const preservedNote = personalResult.program.source.notes.find(note => note.text === "Program notes");
  assert.equal(preservedNote.paragraphIndex, 0);
  assert.deepEqual(preservedNote.numbering, { id: "4", level: "0" });
  assert.deepEqual(preservedNote.breaks, [{ type: "page" }]);
  assert.equal(personalResult.saveAuthorized, false);
  assert.equal(personalResult.executionAuthorized, false);
  console.log("PASS browser DOCX-to-Personal pipeline: session mapping, source note provenance and validated record preparation");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
