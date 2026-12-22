import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

function zipStored(files) {
  const crc32 = bytes => {
    let crc=0xffffffff;
    for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^(0xedb88320&-(crc&1));}
    return (crc^0xffffffff)>>>0;
  };
  const local=[],central=[];let offset=0;
  for(const [name,value] of Object.entries(files)){
    const n=Buffer.from(name,"utf8"),data=Buffer.from(value,"utf8"),crc=crc32(data);
    const l=Buffer.alloc(30+n.length+data.length);
    l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(0x0800,6);
    l.writeUInt16LE(0,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);
    l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);n.copy(l,30);data.copy(l,30+n.length);
    local.push(l);
    const d=Buffer.alloc(46+n.length);
    d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);
    d.writeUInt16LE(0x0800,8);d.writeUInt16LE(0,10);d.writeUInt32LE(crc,16);
    d.writeUInt32LE(data.length,20);d.writeUInt32LE(data.length,24);d.writeUInt16LE(n.length,28);
    d.writeUInt32LE(offset,42);n.copy(d,46);central.push(d);offset+=l.length;
  }
  const cd=Buffer.concat(central),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(central.length,8);
  end.writeUInt16LE(central.length,10);end.writeUInt32LE(cd.length,12);
  end.writeUInt32LE(offset,16);return Buffer.concat([...local,cd,end]);
}
const root = process.cwd();
const files = new Map([
  ["/technical/workout-import/browser-docx-reader.mjs", "technical/workout-import/browser-docx-reader.mjs"],
  ["/technical/workout-import/browser-docx-review-bridge.mjs", "technical/workout-import/browser-docx-review-bridge.mjs"],
  ["/technical/workout-import/interpret-paragraph-workout-docx.mjs", "technical/workout-import/interpret-paragraph-workout-docx.mjs"],
  ["/technical/workout-import/workout-engine-contract.mjs", "technical/workout-import/workout-engine-contract.mjs"],
  ["/technical/workout-import/workout-engine-execution-candidate.mjs", "technical/workout-import/workout-engine-execution-candidate.mjs"],
  ["/technical/workout-import/assemble-docx-review-draft.mjs", "technical/workout-import/assemble-docx-review-draft.mjs"],
  ["/technical/workout-import/preview-delimited.mjs", "technical/workout-import/preview-delimited.mjs"],
  ["/technical/workout-import/assemble-review-draft.mjs", "technical/workout-import/assemble-review-draft.mjs"],
  ["/technical/workout-import/browser-personal-import.mjs", "technical/workout-import/browser-personal-import.mjs"],
  ["/technical/workout-import/browser-file-intake.mjs", "technical/workout-import/browser-file-intake.mjs"],
  ["/technical/workout-import/browser-xlsx-review-bridge.mjs", "technical/workout-import/browser-xlsx-review-bridge.mjs"],
  ["/technical/workout-import/training-plan-program-candidate.mjs", "technical/workout-import/training-plan-program-candidate.mjs"],
  ["/technical/workout-import/training-plan-prescription-review.mjs", "technical/workout-import/training-plan-prescription-review.mjs"],
  ["/technical/workout-import/interpret-training-plan-xlsx.mjs", "technical/workout-import/interpret-training-plan-xlsx.mjs"],
  ["/technical/workout-import/interpret-ampm-workout-plan-xlsx.mjs", "technical/workout-import/interpret-ampm-workout-plan-xlsx.mjs"],
  ["/technical/workout-import/interpret-weekly-matrix-xlsx.mjs", "technical/workout-import/interpret-weekly-matrix-xlsx.mjs"],
  ["/technical/workout-import/interpret-athlete-horizontal-xlsx.mjs", "technical/workout-import/interpret-athlete-horizontal-xlsx.mjs"],
  ["/technical/workout-import/interpret-daily-plan-xlsx.mjs", "technical/workout-import/interpret-daily-plan-xlsx.mjs"],
  ["/technical/workout-import/interpret-daily-column-training-plan-xlsx.mjs", "technical/workout-import/interpret-daily-column-training-plan-xlsx.mjs"],
  ["/technical/workout-import/interpret-ethan-calendar-xlsx.mjs", "technical/workout-import/interpret-ethan-calendar-xlsx.mjs"],
  ["/technical/workout-import/interpret-legacy-merged-training-grid.mjs", "technical/workout-import/interpret-legacy-merged-training-grid.mjs"],
  ["/technical/workout-import/browser-xlsx-reader.mjs", "technical/workout-import/browser-xlsx-reader.mjs"],
  ["/technical/workout-import/assemble-xlsx-review-draft.mjs", "technical/workout-import/assemble-xlsx-review-draft.mjs"],
  ["/technical/workout-import/personal-store-adapter-candidate.mjs", "technical/workout-import/personal-store-adapter-candidate.mjs"],
  ["/technical/workout-import/program-contract-candidate.mjs", "technical/workout-import/program-contract-candidate.mjs"],
  ["/technical/workout-import/personal-records-candidate.mjs", "technical/workout-import/personal-records-candidate.mjs"],
  ["/technical/workout-import/native-session-runner-candidate.mjs", "technical/workout-import/native-session-runner-candidate.mjs"],
  ["/technical/workout-import/program-contract-candidate.mjs", "technical/workout-import/program-contract-candidate.mjs"],
  ["/technical/workout-import/personal-records-candidate.mjs", "technical/workout-import/personal-records-candidate.mjs"],
  ["/technical/workout-import/native-session-runner-candidate.mjs", "technical/workout-import/native-session-runner-candidate.mjs"],
  ["/technical/workout-import/browser-personal-import.mjs", "technical/workout-import/browser-personal-import.mjs"],
  ["/technical/workout-import/browser-zip-reader.mjs", "technical/workout-import/browser-zip-reader.mjs"]
]);
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  const file = files.get(path);
  if (!file && path === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end("<!doctype html><html><head><meta charset=\"utf-8\"></head><body></body></html>"); return; }
  if (!file) { console.error("DOCX browser test server missing module:", path); res.writeHead(404, { "Content-Type": "text/plain" }); res.end("Missing test module: " + path); return; }
  res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
  res.end(readFileSync(resolve(root, file)));
});
await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on("console", message => { if (message.type() === "error") console.error("DOCX browser console:", message.text()); });
  page.on("requestfailed", request => console.error("DOCX browser request failed:", request.url(), request.failure()?.errorText));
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

  const simpleZip = zipStored({
    "word/document.xml": '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="4"/></w:numPr></w:pPr><w:r><w:t>Program notes</w:t></w:r><w:r><w:br w:type="page"/></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Day</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Exercise</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Sets</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Reps</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Monday</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Squat</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>3</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>5</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Monday</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Push-up</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>8</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p/></w:tc><w:tc><w:p/></w:tc><w:tc><w:p/></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl><w:sectPr/></w:body></w:document>'
  });
  const simpleBase64 = simpleZip.toString("base64");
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
  const sourceNote = programResult.source.notes.find(note => note.text.trim() === "Program notes");
  assert.ok(sourceNote);
  assert.equal(sourceNote.paragraphIndex, 0);
  assert.deepEqual(sourceNote.numbering, { id: "4", level: "0" });
  assert.deepEqual(sourceNote.breaks, [{ type: "page" }]);
  console.log("PASS browser DOCX review bridge: explicit session mapping, paragraph provenance, Personal record validation and shared session assembly");
  const personalResult = await page.evaluate(async base64 => {
    let personalImportModule;
    try { personalImportModule = await import("/technical/workout-import/browser-personal-import.mjs"); }
    catch (error) { return { status:"MODULE_IMPORT_FAILED", moduleImportError:String(error), moduleImportStack:error?.stack ?? null }; }
    const { prepareBrowserPersonalImport } = personalImportModule;
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], "personal-plan.docx");
    let id=0;
    return await prepareBrowserPersonalImport(file, {
      name:"Imported DOCX Program", sessionLabelByBlock:{"1":"Monday AM"},
      executionMetricBySourceRow:{"2":"repetitions","3":"repetitions"},
      approvedSourceRows:[2,3],
      now:"2026-12-15T18:00:00.000Z",
      idFactory:()=> "bfitdocx" + String(++id).padStart(8,"0")
    });
  }, simpleBase64);
  assert.equal(personalResult.status, "READY_FOR_EXPLICIT_SAVE", JSON.stringify(personalResult));
  assert.equal(personalResult.program.source.kind, "docx");
  assert.equal(personalResult.program.sessions.length, 1);
  assert.equal(personalResult.program.sessions[0].movements.length, 2);
  const preservedNote = personalResult.program.source.notes.find(note => note.text.trim() === "Program notes");
  assert.equal(preservedNote.paragraphIndex, 0);
  assert.deepEqual(preservedNote.numbering, { id: "4", level: "0" });
  assert.deepEqual(preservedNote.breaks, [{ type: "page" }]);
  assert.equal(personalResult.saveAuthorized, false);
  assert.equal(personalResult.executionAuthorized, false);
  const xmlEscape=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const wideCell=value=>{const paragraphs=Array.isArray(value)?value:[value];return '<w:tc>'+paragraphs.map(paragraph=>{const lines=Array.isArray(paragraph)?paragraph:[paragraph];return '<w:p>'+lines.map((text,index)=>'<w:r><w:t xml:space="preserve">'+xmlEscape(text)+'</w:t></w:r>'+(index<lines.length-1?'<w:r><w:br/></w:r>':'')).join("")+'</w:p>';}).join("")+'</w:tc>';};
  const wideRow=cells=>'<w:tr>'+cells.map(wideCell).join("")+'</w:tr>';
  const wideTable=[
    wideRow(["D","Monday","Tuesday","Thursday","Friday","Wednesday/Saturday"]),
    wideRow(["W",["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Explosive)"],["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Strength"],["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Reactive)"],["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Strength"],["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Hip Mobility"]]),
    wideRow(["",["Explosive Plyo Circuit -","Squat 3x5","RDL 3x8"],["Weight Room Circuit - 3 rounds of every station","Deadlift 3x6","Split Squat 3x6",["Assisted Pistol Squat x8 per leg","Dumbbell Pushup+Row x8 per arm"],"Nordic Curls x6 / Pullups x6"],["Pogos 3x10","Jump Rope - 3x1 minute freestyle"],["Power Snatch 6x2 @ 60lb","Jump Rope - 5 minute freestyle"],["Hip Mobility -","Lateral Lunge 3x10 per leg"]])
  ].map(row=>Array.isArray(row)?row:row).join("");
  const wideZip=zipStored({
    "word/document.xml":'<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>GPP - Phase I</w:t></w:r></w:p><w:p><w:r><w:t>WARMUP</w:t></w:r></w:p><w:tbl>'+wideTable+'</w:tbl><w:sectPr/></w:body></w:document>'
  });
  const wideResult=await page.evaluate(async base64=>{
    const {assembleBrowserDocxReviewDraft}=await import("/technical/workout-import/browser-docx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserDocxReviewDraft(new File([bytes],"mc-wide-multiparagraph.docx"));
  },wideZip.toString("base64"));
  assert.equal(wideResult.status,"REVIEW_REQUIRED",JSON.stringify(wideResult).slice(0,2500));
  const wideMovements=wideResult.draft.sessions.flatMap(session=>session.movements);
  const mondaySquat=wideMovements.find(movement=>movement.exercise==="Squat 3x5");
  const mondayRdl=wideMovements.find(movement=>movement.exercise==="RDL 3x8");
  assert.ok(mondaySquat&&mondayRdl,"distinct paragraphs in the same workout cell must become separate review movements");
  assert.equal(mondaySquat.sourceDetails.additionalFields.paragraphIndex,1);
  assert.equal(mondayRdl.sourceDetails.additionalFields.paragraphIndex,2);
  assert.equal(mondaySquat.sourceDetails.additionalFields.sourceTableRow,3);
  assert.equal(mondaySquat.sourceDetails.additionalFields.sourceColumn,2);
  assert.equal(mondaySquat.source[0].cellParagraphs.length,3);
  assert.ok(wideResult.draft.sourceNotes.some(note=>note.text==="Isometrics"&&note.paragraphIndex===2&&note.column===2));
  for(const label of ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Explosive)","Strength","Jumps (Reactive)","Hip Mobility"]){
    assert.ok(wideResult.draft.sourceNotes.some(note=>note.text===label), "M.C. warm-up/section label retained: "+label);
  }
  const leakedWarmupLabels=wideMovements.filter(movement=>movement.role==="warmup"&&["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Explosive)","Jumps (Reactive)","Hip Mobility"].includes(movement.exercise));
  assert.equal(leakedWarmupLabels.length,0,JSON.stringify(leakedWarmupLabels.map(movement=>({exercise:movement.exercise,role:movement.role,sourceDetails:movement.sourceDetails}))));
  const assisted=wideMovements.find(movement=>movement.exercise==="Assisted Pistol Squat x8 per leg");
  const pushupRow=wideMovements.find(movement=>movement.exercise==="Dumbbell Pushup+Row x8 per arm");
  assert.ok(assisted&&pushupRow);
  assert.equal(assisted.group,"Weight Room Circuit");
  assert.ok(wideResult.draft.sourceNotes.some(note=>note.style==="Circuit prescription"&&note.text==="3 rounds of every station"));
  assert.equal(pushupRow.group,assisted.group);
  assert.equal(assisted.sourceDetails.additionalFields.paragraphIndex,3);
  assert.equal(assisted.sourceDetails.additionalFields.sourceLineIndex,0);
  assert.equal(pushupRow.sourceDetails.additionalFields.paragraphIndex,3);
  assert.equal(pushupRow.sourceDetails.additionalFields.sourceLineIndex,1);
  assert.ok(assisted.source[0].cellParagraphs[3].breaks.some(item=>item.type==="line"));
  assert.equal(assisted.sourceDetails.additionalFields.sourceSegmentIndex,0);
  assert.equal(pushupRow.sourceDetails.additionalFields.sourceSegmentIndex,0); // segment index is scoped to sourceLineIndex=1
  assert.equal(assisted.prescription.reps,8);
  assert.equal(assisted.prescription.sideBasis,"per-leg");
  assert.equal(pushupRow.prescription.reps,8);
  assert.equal(pushupRow.prescription.sideBasis,"per-arm");
  const nordic=wideMovements.find(movement=>movement.exercise==="Nordic Curls x6");
  const pullups=wideMovements.find(movement=>movement.exercise==="Pullups x6");
  assert.equal(nordic?.prescription.reps,6);
  assert.equal(pullups?.prescription.reps,6);
  const jumpRope=wideMovements.find(movement=>movement.exercise==="Jump Rope");
  assert.ok(jumpRope);
  assert.ok(wideMovements.filter(movement=>movement.exercise==="Jump Rope").some(movement=>movement.prescription.time?.value===1&&movement.prescription.time?.unit==="min"));
  assert.ok(wideMovements.filter(movement=>movement.exercise==="Jump Rope").some(movement=>movement.prescription.time?.value===5&&movement.prescription.time?.unit==="min"));
  assert.ok(wideMovements.filter(movement=>movement.exercise==="Jump Rope").every(movement=>movement.prescription.reps===undefined));
  assert.equal(wideResult.saveAuthorized,false);
  assert.equal(wideResult.executionAuthorized,false);
  console.log("PASS browser DOCX wide weekday table: multiple paragraphs split into separate movements with cell/paragraph provenance and section headings retained");

  console.log("PASS browser DOCX-to-Personal pipeline: session mapping, source note provenance and validated record preparation");

  // Real-program wide-table fixtures transcribed from the user's M.C. and L.P. Word programs.
  const xmlCell=value=>{const paragraphs=Array.isArray(value)?value:[value];return "<w:tc>"+paragraphs.map(text=>"<w:p><w:r><w:t>"+xmlEscape(text)+"</w:t></w:r></w:p>").join("")+"</w:tc>";};
  const xmlRow=values=>"<w:tr>"+values.map(xmlCell).join("")+"</w:tr>";
  const xmlParagraph=text=>text?"<w:p><w:r><w:t>"+xmlEscape(text)+"</w:t></w:r></w:p>":"<w:p/>";
  const makeWideDocx=(heading,rows,paragraphs=[])=>zipStored({
    "word/document.xml":'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>'+xmlEscape(heading)+'</w:t></w:r></w:p>'+paragraphs.map(xmlParagraph).join("")+'<w:tbl>'+rows.map(xmlRow).join("")+'</w:tbl><w:sectPr/></w:body></w:document>'
  });
  const mcWide=makeWideDocx("GPP - Phase I",[
    ["D","Monday","Tuesday","Thursday","Friday","Wednesday/Saturday"],
    ["W",
      ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Explosive)"],
      ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Strength"],
      ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Reactive)"],
      ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Strength"],
      ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Hip Mobility"]],
    ["",
      ["Explosive Plyo Circuit -","2x Ascending Plyo Ladder"],
      ["Barbell Deadlift from Elevated Platform 3x6 @ 80%","Barbell Split Squat 3x6 per leg"],
      ["Multi-directional Single Leg Pogos 10 meters"],
      ["Single arm Dumbbell power snatch 6x2 per arm @ 60lb"],
      ["Hip Mobility -","Fire Hydrant Lifts 3x10 per leg"]]
  ],[
    "WARMUP",
    "Static Mobility- big yes, big no, neck rotations, chest pumps,wrist circles, torso rotations, hip rotations, ankle rotations",
    "Dynamic Mobility- walking RDLs, knee pulls, quad pulls, glute pulls, walking lunge w/ twist, monkey lunges, grass picks w/ skip, toe swings",
    "Isometrics- 5 sets of 45 second holds @ 70% intensity (single leg wall sits, achilles single leg wall press)",
    "Core- 3 sets of (45 second prone plank, 30 second per side side plank)",
    "Jump Rope- 100 double foot contacts, 50 per leg single leg contacts",
    "Jump Drills (20 meters one direction): double arm skips, double arm skips for height, gallops (LR then RL), Skips for distance, jogging TJ takeoff entry, Hopping (L then R), alternating bounding, continuous TJ"
  ]);
  const mcWideResult=await page.evaluate(async base64=>{
    const {assembleBrowserDocxReviewDraft}=await import("/technical/workout-import/browser-docx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserDocxReviewDraft(new File([bytes],"mc-wide-program.docx"));
  },mcWide.toString("base64"));
  assert.equal(mcWideResult.status,"REVIEW_REQUIRED",JSON.stringify(mcWideResult));
  assert.equal(mcWideResult.draft.unassignedRows.length,0);
  assert.equal(mcWideResult.draft.sessions.length,6);
  console.log("MC_WIDE_SESSION_CONTEXT "+JSON.stringify(mcWideResult.draft.sessions.map(session=>({label:session.sourceSessionLabel,context:session.sourceContext,movements:session.movements.map(movement=>movement.exercise)}))));
  assert.equal(mcWideResult.draft.sessions.reduce((n,session)=>n+session.movements.length,0),33,JSON.stringify(mcWideResult.draft.sessions.map(session=>({day:session.sourceContext.day,movements:session.movements.map(movement=>({exercise:movement.exercise,role:movement.role,section:movement.prescription?.section,protocol:movement.prescription?.protocol}))}))));
  const mcWarmup=mcWideResult.draft.sessions.find(session=>session.sourceContext.day==="General warm-up");
  assert.equal(mcWarmup?.movements.filter(movement=>movement.group==="Static Mobility").length,8);
  assert.equal(mcWarmup?.movements.filter(movement=>movement.group==="Dynamic Mobility").length,8);
  assert.equal(mcWarmup?.movements.filter(movement=>movement.group==="Jump Drills").length,8);
  const mcJumpDrill=mcWarmup?.movements.find(movement=>movement.exercise==="double arm skips");
  assert.equal(mcJumpDrill?.prescription.categoryCue,"20 meters one direction");
  assert.equal(mcJumpDrill?.sourceDetails.additionalFields.sourceListIndex,0);
  assert.ok(mcJumpDrill?.source[0].raw.includes("continuous TJ"));
  const mcAscending=mcWideResult.draft.sessions.flatMap(session=>session.movements).find(movement=>movement.exercise==="Ascending Plyo Ladder");
  assert.equal(mcAscending?.prescription.sets,2);
  assert.equal(mcAscending?.prescription.reps,undefined);
  assert.ok(mcWideResult.draft.sessions.every(session=>session.sourceContext.phase==="GPP - Phase I"&&session.sourceContext.date===null));
  assert.ok(mcWideResult.draft.sessions.some(session=>session.sourceContext.day==="Wednesday/Saturday"));
  assert.ok(mcWideResult.draft.sessions.some(session=>session.movements.some(movement=>movement.prescription.protocol.includes("3x6 @ 80%"))));

  const lpWide=makeWideDocx("Sample workout for college freshman female former athlete",[
    ["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
    ["",["AM: Full Body","PM: Running"],["AM: Running","PM: Upper Body"],["AM: Running","PM: Active Recovery"],["AM: Cardio","PM: Active Recovery"],["AM: Legs","PM: Active Recovery"],["AM: Full Body","PM: Running"],["AM: Long Run","PM: Active Recovery"]],
    ["Week 1",
      ["AM: Landmine Squat to Press (4x8)","Dumbbell Bent Over Row (3x8 per arm)","Dumbbell Reverse Lunges (3x5 per leg)","Eccentric Only Pull-ups (3x 5 down part only)","Dumbbell Lateral Lunges (3x6 per leg)","-","PM: Easy Run"],
      ["AM(1): Fartlek intervals","-","AM(2): Tempo Run","-","PM: Dumbbell Chest Press (6x4)","Dumbbell Curl to Shoulder Press (3x8)","Barbell Underhanded Bent over Row (3x12)","Cable Tricep Pulldowns (3x12)"],
      ["AM: Easy Run","-","PM: Yoga, Pilates, Swimming, etc"],
      ["35 seconds of work per set","15 seconds of rest","3 sets of work per station","2 laps around room","45 second rest between laps","1.10x high knees to 10x mountain climbers","2. Alternating single leg glute bridges","3.5x jacknives to 10x bicycles","4. burpees","5. Alternating reverse lunges","6. 5x frog squats to 5x pulse squats","7. 2x Knee tuck to 6x ice skaters","8.push-ups","9.plank","-","PM: Yoga, Pilates, Swimming, etc"],
      ["AM: Heavy Sumo Squats (5x5)","Single Leg RDL (3x8 per leg)","Dumbbell Heels Elevated Tempo Squats -5sec down/1sec up (3x4)","Dumbbell Curtsey Lunges (2x10 per leg)","Smith Machine Calf Raises (or dumbbell) (3x10)","-","PM: Yoga, Pilates, Swimming, etc"],
      ["AM: Dumbbell Clean (6x3 per arm)","Dumbbell Upright Row (3x10)","Dumbbell Split Squat (3x5 per leg)","Eccentric Only Chin-ups (3x 5 down part only)","Dumbbell Step-Ups (3x6 per leg)","-","PM: Easy Run"],
      ["AM: Long Run","-","PM: Yoga, Pilates, Swimming, etc"]
    ]
  ]);
  const lpWideResult=await page.evaluate(async base64=>{
    const {assembleBrowserDocxReviewDraft}=await import("/technical/workout-import/browser-docx-review-bridge.mjs");
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return await assembleBrowserDocxReviewDraft(new File([bytes],"lp-weekly-grid.docx"));
  },lpWide.toString("base64"));
  assert.equal(lpWideResult.status,"REVIEW_REQUIRED",JSON.stringify(lpWideResult));
  assert.equal(lpWideResult.draft.unassignedRows.length,0);
  assert.equal(lpWideResult.draft.sessions.length,15,JSON.stringify({sessions:lpWideResult.draft.sessions.map(session=>session.sourceSessionLabel),overview:lpWideResult.draft.sourceNotes.filter(note=>note.style==="Daily schedule overview")}));
  assert.ok(lpWideResult.draft.sessions.reduce((n,session)=>n+session.movements.length,0)>=30);
  assert.ok(lpWideResult.draft.sourceNotes.some(note=>note.text.includes("college freshman")));
  assert.ok(lpWideResult.draft.sourceNotes.some(note=>note.style==="Daily schedule overview"&&note.day==="Thursday"&&note.text.includes("AM: Cardio")), "L.P. day-type overview remains source context");
  assert.ok(lpWideResult.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Tuesday AM 1"));
  assert.ok(lpWideResult.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Tuesday AM 2"));
  assert.ok(lpWideResult.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Monday PM"));
  assert.ok(lpWideResult.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Thursday AM"), JSON.stringify({sessions:lpWideResult.draft.sessions.map(session=>session.sourceSessionLabel),overview:lpWideResult.draft.sourceNotes.filter(note=>note.style==="Daily schedule overview")}));
  const thursdayAm=lpWideResult.draft.sessions.find(session=>session.sourceSessionLabel==="Week 1 / Thursday AM");
  assert.ok(thursdayAm?.movements.some(movement=>movement.exercise.toLowerCase().includes("plank")), "individual L.P. circuit exercises remain separate movements in the inferred AM review block");
  assert.ok(lpWideResult.draft.sourceNotes.some(note=>note.style==="Circuit prescription"&&note.text.includes("35 seconds of work per set")), "work/rest instruction remains a source-level circuit prescription");
  assert.ok(lpWideResult.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Tuesday PM"));
  assert.ok(lpWideResult.draft.sourceNotes.some(note=>note.text.includes("35 seconds of work per set")));
  assert.ok(lpWideResult.draft.sourceNotes.some(note=>note.text.includes("45 second rest between laps")));
  assert.ok(lpWideResult.draft.sessions.some(session=>session.movements.some(movement=>movement.prescription.protocol.includes("Fartlek"))));
  assert.ok(lpWideResult.draft.sessions.some(session=>session.movements.some(movement=>movement.prescription.protocol.includes("5x5"))));
  assert.ok(lpWideResult.draft.sessions.every(session=>session.sourceContext.date===null));
  console.log("PASS real M.C. and L.P. wide DOCX layouts: GPP table and AM/PM sessions are reviewable with original source text retained");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
