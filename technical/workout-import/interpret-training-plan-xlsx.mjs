// Review-only interpreter for the two-table "Training Plan" workbook layout.
// It reads literal cell values and resolves only the exact, bounded date formula grammar below.
// It never evaluates spreadsheet formulas and grants no save or execution authority.

const hold = reason => ({ status: "HOLD", reason, authority: "none", saveAuthorized: false, executionAuthorized: false });
const cellAt = (sheet, row, column, rowIndex = null) => {
  const sourceRow = rowIndex?.get(row) ?? sheet.rows.find(item => item.row === row);
  return sourceRow?.cells.find(cell => cell.column === column) ?? null;
};
const text = value => typeof value === "string" ? value.trim() : value == null ? "" : String(value);
const dateOnly = (value, rawType = null) => {
  if (value instanceof Date && Number.isFinite(value.valueOf())) return value.toISOString().slice(0, 10);
  const serial = typeof value === "number" ? value : rawType === "n" && typeof value === "string" && /^\d{1,6}(?:\.0+)?$/.test(value) ? Number(value) : null;
  if (Number.isSafeInteger(serial) && serial >= 1 && serial <= 2958465) return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(value + "T00:00:00.000Z");
    if (Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value) return value;
  }
  return null;
};
const addDays = (iso, offset) => {
  const time = Date.parse(iso + "T00:00:00.000Z") + offset * 86400000;
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
};

// Deliberately narrow: ='Training Plan'!$S$2+<integer>. No general formula parsing.
function resolvePlanDate(formula, anchorDate, sheetName) {
  if (typeof formula !== "string" || typeof sheetName !== "string") return null;
  const escaped = sheetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const normalizedFormula = formula.startsWith("=") ? formula.slice(1) : formula;
  const match = new RegExp("^'" + escaped + "'!\\$S\\$2\\+(0|[1-9]\\d{0,2})$").exec(normalizedFormula);
  if (!match) return null;
  const offset = Number(match[1]);
  if (!Number.isSafeInteger(offset) || offset > 365) return null;
  return addDays(anchorDate, offset);
}

function rowCells(sheet, rowNumber, start, end, rowIndex = null) {
  return Array.from({ length: end - start + 1 }, (_, index) => {
    const column = start + index, cell = cellAt(sheet, rowNumber, column, rowIndex);
    return { column, address: cell?.address ?? null, value: cell?.value ?? null, rawType: cell?.rawType ?? null, formula: cell?.formula ?? null, kind: cell?.formula != null ? "formula" : cell?.rawType === "e" ? "error" : "literal" };
  });
}
export function isTwoTableTrainingPlanSheet(sheet) {
  if (!sheet || !Array.isArray(sheet.rows)) return false;
  const rowIndex = new Map(sheet.rows.map(row => [row.row, row]));
  const headers = rowCells(sheet, 4, 1, 8, rowIndex).map(cell => text(cell.value));
  const detailHeaders = rowCells(sheet, 4, 10, 17, rowIndex).map(cell => text(cell.value));
  const expectedMaster = ["Date", "Day", "Training Week", "Phase", "Main Session", "Hip / PM", "Madden / Football IQ", "Guardrail"];
  const expectedDetail = ["Date", "Order", "Section", "Exercise / Drill", "Prescription", "Key cue", "Purpose", "Lookup key"];
  return JSON.stringify(headers) === JSON.stringify(expectedMaster) &&
    JSON.stringify(detailHeaders) === JSON.stringify(expectedDetail);
}

export function interpretTrainingPlanWorkbookSheet(sheet) {
  if (!sheet || sheet.hidden || !Array.isArray(sheet.rows)) return hold("visible Training Plan worksheet required");
  if (sheet.rows.some(row => row.hidden)) return hold("hidden source rows require an explicit include or exclude decision");
  const rowIndex = new Map(sheet.rows.map(row => [row.row, row]));
  const headers = rowCells(sheet, 4, 1, 8, rowIndex).map(cell => text(cell.value));
  const detailHeaders = rowCells(sheet, 4, 10, 17, rowIndex).map(cell => text(cell.value));
  const expectedMaster = ["Date", "Day", "Training Week", "Phase", "Main Session", "Hip / PM", "Madden / Football IQ", "Guardrail"];
  const expectedDetail = ["Date", "Order", "Section", "Exercise / Drill", "Prescription", "Key cue", "Purpose", "Lookup key"];
  const expectedExtended = ["Plyometric Prescription", "Primer / Low Contacts", "Development Contacts", "Bilateral Contacts", "Unilateral Contacts", "Moderate+ Contacts", "Total Contacts"];
  if (JSON.stringify(headers) !== JSON.stringify(expectedMaster) || JSON.stringify(detailHeaders) !== JSON.stringify(expectedDetail)) {
    return hold("workbook does not match the recognized two-table Training Plan layout");
  }
  const extendedHeaderCells = rowCells(sheet, 4, 18, 24, rowIndex);
  const extendedHeaderValues = extendedHeaderCells.map(cell => text(cell.value));
  const hasExtendedColumns = JSON.stringify(extendedHeaderValues) === JSON.stringify(expectedExtended);
  const hasAnyExtendedHeader = extendedHeaderCells.some(cell => cell.value != null || cell.formula != null);
  const hasExtendedData = sheet.rows.some(row => row.row >= 5 && row.cells.some(cell => cell.column >= 18 && cell.column <= 24 && (cell.value != null || cell.formula != null)));
  if (hasAnyExtendedHeader && !hasExtendedColumns) return hold("extended Training Plan columns do not match the recognized plyometric/contact schema");
  if (hasExtendedData && !hasExtendedColumns) return hold("extended Training Plan data has no recognized column headers");
  const detailEndColumn = hasExtendedColumns ? 24 : 17;

  const firstMasterDateCell = cellAt(sheet, 5, 1, rowIndex);
  const dateMode = firstMasterDateCell?.formula != null ? "formula" : "literal";
  const anchorCell = cellAt(sheet, 2, 19, rowIndex);
  const anchorDate = dateMode === "formula" ? dateOnly(anchorCell?.value, anchorCell?.rawType) : dateOnly(firstMasterDateCell?.value, firstMasterDateCell?.rawType);
  if (!anchorDate) return hold(dateMode === "formula" ? "literal start date is missing or invalid at S2" : "literal first master schedule date is missing or invalid at A5");

  const resolveCellDate = cell => {
    if (!cell || cell.kind === "error") return null;
    if (dateMode === "formula") return resolvePlanDate(cell.formula, anchorDate, sheet.name);
    if (cell.formula != null) return null;
    return dateOnly(cell.value, cell.rawType);
  };

  const master = [];
  for (let row = 5; row <= 60; row++) {
    const values = rowCells(sheet, row, 1, 8, rowIndex);
    const resolvedDate = resolveCellDate(values[0]);
    if (!resolvedDate) return hold("master schedule date is invalid or outside the supported safe date grammar at row " + row);
    if (values.slice(1).some(cell => cell.kind !== "literal")) return hold("master schedule contains formula/error content requiring review at row " + row);
    master.push({
      sourceRow: row, date: resolvedDate, day: text(values[1].value), trainingWeek: values[2].value,
      phase: text(values[3].value), mainSession: text(values[4].value), hipPm: text(values[5].value),
      footballIq: text(values[6].value), guardrail: text(values[7].value),
      source: values.map(cell => ({ address: cell.address, column: cell.column, raw: cell.value, formula: cell.formula, kind: cell.kind }))
    });
  }
  if (master.length !== 56 || new Set(master.map(day => day.date)).size !== 56) return hold("master schedule must contain 56 unique consecutive dates");
  for (let i = 1; i < master.length; i++) if (master[i].date !== addDays(master[i - 1].date, 1)) return hold("master schedule dates are not consecutive");
  const masterByDate = new Map(master.map(day => [day.date, day]));

  const detailSourceRows = sheet.rows
    .filter(row => row.row >= 5 && row.cells.some(cell => cell.column >= 10 && cell.column <= detailEndColumn && (cell.value != null || cell.formula != null)))
    .map(row => row.row).sort((a, b) => a - b);
  if (!detailSourceRows.length || detailSourceRows[0] !== 5) return hold("daily-detail table must begin at row 5");
  if (detailSourceRows.length > 1500) return hold("daily-detail table exceeds the bounded 1,500-row review limit");
  const lastDetailRow = detailSourceRows[detailSourceRows.length - 1];
  if (detailSourceRows.length !== lastDetailRow - 4) return hold("blank or missing source rows inside the daily-detail table require review");

  const details = [];
  const lastOrderByDate = new Map();
  for (let row = 5; row <= lastDetailRow; row++) {
    const values = rowCells(sheet, row, 10, detailEndColumn, rowIndex);
    if (values.every(cell => cell.value == null && cell.formula == null)) return hold("blank daily-detail source row requires review at row " + row);
    const date = resolveCellDate(values[0]);
    if (!date) return hold("daily-detail date is invalid or outside the supported safe date grammar at row " + row);
    const order = Number(values[1].value);
    if (!Number.isSafeInteger(order) || order < 1) return hold("daily-detail order is invalid at row " + row);
    const section = text(values[2].value);
    if (!["Focus", "Main", "Hip / PM", "Guardrail"].includes(section)) return hold("unrecognized daily-detail section at row " + row);
    const previousOrder = lastOrderByDate.get(date) ?? 0;
    if (order <= previousOrder) return hold("daily-detail order is not strictly increasing within date at row " + row);
    lastOrderByDate.set(date, order);
    const masterDay = masterByDate.get(date);
    if (!masterDay) return hold("daily-detail row has no matching master schedule date at row " + row);
    const lookupCell = values[7];
    const lookupFormula = text(lookupCell.formula).replace(/^=/, "");
    const lookupFormulaIsSupported = lookupCell.kind !== "formula" || lookupFormula === "J" + row + "*100+K" + row;
    if (values.slice(1, 7).some(cell => cell.kind !== "literal") ||
        lookupCell.kind === "error" || !lookupFormulaIsSupported ||
        values.slice(8).some(cell => cell.kind !== "literal")) {
      return hold("formula/error in daily-detail content requires review at row " + row);
    }
    const movement = text(values[3].value), prescription = text(values[4].value);
    const cue = text(values[5].value), purpose = text(values[6].value);
    const isExplicitCoachingInstruction =
      (section === "Main" && purpose === "Session instruction / progression detail") ||
      (section === "Hip / PM" && purpose === "Hip / PM instruction");
    const rowKind = section === "Focus" ? "session-focus"
      : section === "Guardrail" ? "session-guardrail"
      : isExplicitCoachingInstruction ? "coaching-instruction"
      : section === "Hip / PM" && movement && (prescription || cue) ? "mobility-candidate"
      : section === "Main" && movement && (prescription || cue) ? "exercise-candidate"
      : "unclassified-session-content";
    const additionalFields = {};
    if (hasExtendedColumns) {
      for (let index = 8; index < values.length; index++) {
        if (values[index].value != null) additionalFields[extendedHeaderValues[index - 8]] = values[index].value;
      }
    }
    const contactCounts = hasExtendedColumns ? {
      primerLow: values[9].value ?? null, development: values[10].value ?? null,
      bilateral: values[11].value ?? null, unilateral: values[12].value ?? null,
      moderatePlus: values[13].value ?? null, total: values[14].value ?? null
    } : null;
    details.push({
      sourceRow: row, date, day: masterDay.day, trainingWeek: masterDay.trainingWeek, phase: masterDay.phase,
      order, section, rowKind, exerciseOrDrill: movement || null,
      prescriptionText: prescription || null, keyCue: cue || null, purpose: purpose || null,
      lookupKey: lookupCell.kind === "literal" ? text(lookupCell.value) || null : null,
      lookupKeyFormula: lookupCell.kind === "formula" ? lookupCell.formula : null,
      plyometricPrescription: hasExtendedColumns ? text(values[8].value) || null : null,
      contactCounts,
      additionalFields,
      requiresHumanClassification: rowKind === "unclassified-session-content",
      source: values.map(cell => ({ address: cell.address, column: cell.column, raw: cell.value, formula: cell.formula, kind: cell.kind }))
    });
  }
  const dates = new Set(details.map(item => item.date));
  if (dates.size !== 56 || master.some(day => !dates.has(day.date))) return hold("daily-detail coverage does not match all 56 master schedule dates");
  return {
    status: "REVIEW_REQUIRED", profile: hasExtendedColumns ? "training-plan-two-table-v2-extended" : dateMode === "formula" ? "training-plan-two-table-v1" : "training-plan-two-table-v2",
    sheetName: sheet.name, anchorDate, masterSchedule: master, dailyDetails: details,
    summary: {
      masterDays: master.length, detailRows: details.length,
      sections: details.reduce((counts, item) => ({ ...counts, [item.section]: (counts[item.section] ?? 0) + 1 }), {}),
      exerciseCandidates: details.filter(item => item.rowKind === "exercise-candidate").length,
      mobilityCandidates: details.filter(item => item.rowKind === "mobility-candidate").length,
      sessionFocusRows: details.filter(item => item.rowKind === "session-focus").length,
      guardrailRows: details.filter(item => item.rowKind === "session-guardrail").length,
      coachingInstructionRows: details.filter(item => item.rowKind === "coaching-instruction").length,
      unclassifiedRows: details.filter(item => item.requiresHumanClassification).length,
      contactSummaryRows: details.filter(item => item.contactCounts && Object.values(item.contactCounts).some(value => value != null)).length
    },
    authority: "none", saveAuthorized: false, executionAuthorized: false
  };
}

export function trainingPlanInterpreterTests() {
  const makeSheet = () => {
    const rows = [];
    const put = (row, column, value, formula = null, rawType = typeof value === "number" ? "n" : "inlineStr") => {
      let target = rows.find(item => item.row === row);
      if (!target) rows.push(target = { row, hidden: false, cells: [] });
      target.cells.push({ address: String.fromCharCode(64 + column) + row, row, column, value, formula, rawType: "inlineStr" });
    };
    ["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"].forEach((v,i)=>put(4,i+1,v));
    ["Date","Order","Section","Exercise / Drill","Prescription","Key cue","Purpose","Lookup key"].forEach((v,i)=>put(4,i+10,v));
    put(2,19,"2026-11-23");
    let detailRow=5;
    for(let i=0;i<56;i++){
      const r=5+i, f="='Training Plan'!$S$2+"+i;
      put(r,1,null,f); ["Monday","Week 1","Phase","Main","Hip","Study","Guardrail"].forEach((v,j)=>put(r,j+2,v));
      const count=i<32?11:10;
      for(let order=1;order<=count;order++,detailRow++){
        put(detailRow,10,null,f);put(detailRow,11,order);
        put(detailRow,17,null,"J"+detailRow+"*100+K"+detailRow);
        if(order===1){put(detailRow,12,"Focus");put(detailRow,13,"Session focus");}
        else {put(detailRow,12,"Main");put(detailRow,13,"Squat");put(detailRow,14,"3×5");put(detailRow,15,"Brace");put(detailRow,16,"Strength");}
      }
    }
    return { name:"Training Plan", hidden:false, rows };
  };
  const makeExtendedSheet = () => {
    const rows = [];
    const put = (row, column, value, formula = null, rawType = typeof value === "number" ? "n" : "inlineStr") => {
      let target = rows.find(item => item.row === row);
      if (!target) rows.push(target = { row, hidden: false, cells: [] });
      let letters = "", n = column;
      while (n > 0) { const rem = (n - 1) % 26; letters = String.fromCharCode(65 + rem) + letters; n = Math.floor((n - 1) / 26); }
      target.cells.push({ address: letters + row, row, column, value, formula, rawType });
    };
    const serial = iso => Math.round(Date.parse(iso + "T00:00:00.000Z") / 86400000 + 25569);
    ["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"].forEach((v,i)=>put(4,i+1,v));
    ["Date","Order","Section","Exercise / Drill","Prescription","Key cue","Purpose","Lookup key","Plyometric Prescription","Primer / Low Contacts","Development Contacts","Bilateral Contacts","Unilateral Contacts","Moderate+ Contacts","Total Contacts"].forEach((v,i)=>put(4,i+10,v));
    let detailRow = 5;
    for (let day = 0; day < 56; day++) {
      const date = serial("2026-10-26") + day, masterRow = 5 + day;
      put(masterRow,1,String(date),null,"n");put(masterRow,2,"Day "+(day+1));put(masterRow,3,Math.floor(day/7)+1);
      put(masterRow,4,"Phase "+(Math.floor(day/14)+1));put(masterRow,5,"Strength");put(masterRow,6,"Mobility");
      put(masterRow,7,"Study");put(masterRow,8,"Guardrail");
      let order = 1;
      put(detailRow,10,String(date),null,"n");put(detailRow,11,order++);put(detailRow,12,"Focus");put(detailRow,13,"Session focus");
      put(detailRow,16,"Main session focus");put(detailRow,17,Number(String(date)+"01"));
      put(detailRow,18,"Weekday elastic microdose");put(detailRow,19,32);put(detailRow,20,0);
      put(detailRow,21,20);put(detailRow,22,12);put(detailRow,23,0);put(detailRow,24,32);detailRow++;
      const mainCount = day < 28 ? 11 : 10;
      for (let i = 0; i < mainCount; i++) {
        put(detailRow,10,String(date),null,"n");put(detailRow,11,order++);put(detailRow,12,"Main");
        put(detailRow,13,"Composite training instruction "+day+"-"+i);
        put(detailRow,16,"Session prescription");put(detailRow,17,Number(String(date)+String(order).padStart(2,"0")));detailRow++;
      }
      if (day < 51) {
        put(detailRow,10,String(date),null,"n");put(detailRow,11,order++);put(detailRow,12,"Hip / PM");
        put(detailRow,13,"Hip / PM instruction");put(detailRow,16,"Mobility / tissue-control prescription");
        put(detailRow,17,Number(String(date)+String(order).padStart(2,"0")));detailRow++;
      }
      put(detailRow,10,String(date),null,"n");put(detailRow,11,order++);put(detailRow,12,"Guardrail");
      put(detailRow,13,"Recovery / session guardrail");put(detailRow,16,"Session guardrail");
      put(detailRow,17,Number(String(date)+String(order).padStart(2,"0")));detailRow++;
    }
    return { name:"Training Plan", hidden:false, rows };
  };
  const tests = [];
  const check = (name, fn) => { try { tests.push({ name, pass: !!fn() }); } catch (error) { tests.push({ name, pass:false, error:String(error) }); } };
  check("detects the exact two-table Training Plan layout for browser routing", () => isTwoTableTrainingPlanSheet(makeSheet()));
  check("does not confuse an unrelated sheet with the two-table profile", () => !isTwoTableTrainingPlanSheet({name:"Jumpers",rows:[]}));
  check("recognizes two-table layout and resolves only safe date formulas", () => {
    const result=interpretTrainingPlanWorkbookSheet(makeSheet());
    return result.status==="REVIEW_REQUIRED"&&result.masterSchedule.length===56&&result.dailyDetails.length===592&&result.dailyDetails[1].date==="2026-11-23"&&result.dailyDetails[1].rowKind==="exercise-candidate";
  });
  check("retains lookup-key formulas as inert provenance without evaluating them", () => {
    const result = interpretTrainingPlanWorkbookSheet(makeSheet());
    const row = result.dailyDetails[1];
    const cell = row.source.find(item => item.column === 17);
    return result.status === "REVIEW_REQUIRED" && row.lookupKey === null &&
      row.lookupKeyFormula === "J6*100+K6" && cell.formula === "J6*100+K6" && cell.kind === "formula";
  });
  check("rejects lookup-key formulas outside the exact inert source pattern", () => {
    const sheet = makeSheet();
    sheet.rows.find(row => row.row === 6).cells.find(cell => cell.column === 17).formula = "TODAY()";
    return interpretTrainingPlanWorkbookSheet(sheet).status === "HOLD";
  });
  check("preserves composite prescription without inventing sets or reps", () => {
    const result=interpretTrainingPlanWorkbookSheet(makeSheet());
    return result.dailyDetails[1].prescriptionText==="3×5"&&!Object.hasOwn(result.dailyDetails[1],"sets");
  });
  check("rejects impossible ISO calendar dates instead of normalizing them", () => {
    const sheet=makeSheet();
    sheet.rows.find(row=>row.row===2).cells.find(cell=>cell.column===19).value="2026-02-31";
    return interpretTrainingPlanWorkbookSheet(sheet).status==="HOLD";
  });
  check("accepts browser-reader formula text without a leading equals sign", () => {
    const sheet=makeSheet();
    for(const row of sheet.rows) for(const cell of row.cells) if(typeof cell.formula==="string") cell.formula=cell.formula.replace(/^=/,"");
    return interpretTrainingPlanWorkbookSheet(sheet).status==="REVIEW_REQUIRED";
  });
  check("hidden source rows require explicit review", () => {
    const sheet=makeSheet();sheet.rows.find(row=>row.row===6).hidden=true;
    return interpretTrainingPlanWorkbookSheet(sheet).status==="HOLD";
  });
  check("formula outside exact grammar is held", () => {
    const sheet=makeSheet();sheet.rows.find(r=>r.row===5).cells.find(c=>c.column===1).formula="=TODAY()";
    return interpretTrainingPlanWorkbookSheet(sheet).status==="HOLD";
  });
  check("classifies exact source-defined instruction purposes as coaching metadata", () => {
    const sheet = makeSheet();
    const row = sheet.rows.find(item => item.row === 6);
    row.cells.find(cell => cell.column === 13).value = "RPE instruction";
    row.cells.find(cell => cell.column === 14).value = null;
    row.cells.find(cell => cell.column === 15).value = null;
    row.cells.find(cell => cell.column === 16).value = "Session instruction / progression detail";
    const result = interpretTrainingPlanWorkbookSheet(sheet);
    return result.status === "REVIEW_REQUIRED" && result.dailyDetails[1].rowKind === "coaching-instruction" &&
      result.summary.coachingInstructionRows === 1 && !result.dailyDetails[1].requiresHumanClassification;
  });
  check("ambiguous Main content remains unclassified", () => {
    const sheet=makeSheet();const row=sheet.rows.find(r=>r.row===6);row.cells.find(c=>c.column===14).value=null;row.cells.find(c=>c.column===15).value=null;row.cells.find(c=>c.column===16).value=null;
    return interpretTrainingPlanWorkbookSheet(sheet).dailyDetails[1].requiresHumanClassification;
  });
  check("recognizes literal-date extended Training Plan and preserves plyometric contact fields", () => {
    const result=interpretTrainingPlanWorkbookSheet(makeExtendedSheet());
    const focus=result.dailyDetails.find(item=>item.rowKind==="session-focus");
    const guardrail=result.dailyDetails.find(item=>item.rowKind==="session-guardrail");
    const main=result.dailyDetails.find(item=>item.section==="Main");
    return result.status==="REVIEW_REQUIRED"&&result.profile==="training-plan-two-table-v2-extended"&&
      result.masterSchedule.length===56&&result.dailyDetails.length===751&&
      result.summary.guardrailRows===56&&result.summary.contactSummaryRows===56&&
      focus.plyometricPrescription==="Weekday elastic microdose"&&focus.contactCounts.total===32&&
      guardrail.rowKind==="session-guardrail"&&main.requiresHumanClassification&&
      main.prescriptionText===null&&main.source.length===15;
  });
  check("blank rows inside extended detail table are held rather than silently skipped", () => {
    const sheet=makeExtendedSheet();sheet.rows=sheet.rows.filter(row=>row.row!==6);
    return interpretTrainingPlanWorkbookSheet(sheet).status==="HOLD";
  });
  check("no persistence or execution authority", () => {
    const result=interpretTrainingPlanWorkbookSheet(makeSheet());
    return result.authority==="none"&&!result.saveAuthorized&&!result.executionAuthorized;
  });
  return tests;
}

if (typeof process !== "undefined" && process.argv[1] && new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) { const results = trainingPlanInterpreterTests(); console.log(JSON.stringify(results, null, 2)); if (results.some(result => !result.pass)) process.exitCode = 1; }
