import assert from "node:assert/strict";
import { validatePersonalProgramRecord } from "./personal-records.mjs";
import { validatePersonalProgramRecord as validateCandidate } from "./personal-records-candidate.mjs";

export function runTests() {
  const results = [];
  const test = (name, fn) => {
    try { fn(); results.push({ name, pass: true }); }
    catch (error) { results.push({ name, pass: false, error: String(error) }); }
  };
  const program = {
    schema: 1,
    id: "bfit-date-program-0001",
    name: "Dated imported workout",
    createdAt: "2026-12-20T12:00:00.000Z",
    updatedAt: "2026-12-20T12:00:00.000Z",
    source: {
      kind: "delimited-text",
      sourceRowCount: 1,
      enginePlan: {
        schema: "bfit-workout-engine-plan-v1",
        name: "Dated imported workout",
        source: { kind: "delimited-text" },
        authority: "review-only",
        persistenceAuthorized: false,
        executionAuthorized: false,
        sessions: [{
          id: null,
          label: "Monday AM",
          phase: null,
          week: "1",
          day: "Monday",
          date: "2027-01-04",
          sessionType: "strength",
          order: 0,
          movements: [{
            schema: "bfit-workout-movement-v1",
            id: null,
            order: 0,
            name: "Back squat",
            kind: "strength",
            role: null,
            group: null,
            prescription: { sets: 2, reps: 5 },
            prescriptionFields: ["sets", "reps"],
            cues: null,
            purpose: null,
            sourceDetails: null
          }]
        }]
      }
    },
    sessions: [{
      id: "bfit-date-session-0001",
      order: 0,
      sourceContext: { phase: null, week: "1", day: "Monday", date: "2027-01-04" },
      sourceSessionLabel: "Monday AM",
      dayType: "training",
      sourceRows: [{
        sourceRow: 2,
        sourceId: null,
        cells: [{ column: 1, header: "exercise", raw: "Back squat" }],
        dayType: "training"
      }],
      movements: [{
        id: "bfit-date-movement-0001",
        sourceRow: 2,
        order: 0,
        name: "Back squat",
        sourceMetric: null,
        executionMetric: "repetitions",
        target: {
          sets: { min: 2, max: 2 },
          reps: { min: 5, max: 5 },
          metric: "repetitions",
          rest: { value: 120, unit: "sec" },
          tempo: null,
          load: null,
          loadBasis: null,
          sideBasis: null
        }
      }]
    }]
  };

  // Protect accepted imported date representation alongside malformed-date rejection.
  test("production Personal validator accepts an ISO date in an imported engine-plan session", () => {
    assert.equal(validatePersonalProgramRecord(program), program);
  });

  test("production Personal validator still rejects malformed engine-plan dates", () => {
    const invalid = structuredClone(program);
    invalid.source.enginePlan.sessions[0].date = "2027/01/04";
    assert.throws(() => validatePersonalProgramRecord(invalid), /source metadata/i);
  });

  const paragraphCell={
    column:2,header:"Monday",raw:"AM: Squat 3x5\nPM: Easy run",sourceBlock:1,sourceTableRow:3,
    cellParagraphs:[{index:0,text:"AM: Squat 3x5",style:null,numbering:null,breaks:[]}],
    span:"1",verticalMerge:null,nestedTable:false,sourceParagraphIndex:0,sourceLineIndex:0,
    sourceSegmentIndex:0,paragraphText:"AM: Squat 3x5",paragraphLine:"AM: Squat 3x5"
  };
  // Source paragraph and segment provenance must survive without inventing a field mapping.
  test("production accepts bounded paragraph and segment provenance without a field mapping",()=>{
    const doc=structuredClone(program);doc.source.kind="docx";doc.sessions[0].sourceRows[0].cells=[paragraphCell];
    assert.equal(validatePersonalProgramRecord(doc),doc);
  });
  // Reject unrecognized provenance fields and invalid positional indices at the production boundary.
  test("production rejects unexpected DOCX provenance and invalid indices",()=>{
    for(const extra of [{unexpected:true},{sourceParagraphIndex:-1},{paragraphLine:"x".repeat(8193)}]){
      const doc=structuredClone(program);doc.source.kind="docx";
      doc.sessions[0].sourceRows[0].cells=[{...paragraphCell,...extra}];
      assert.throws(()=>validatePersonalProgramRecord(doc),/Invalid Personal program session/i);
    }
  });

  test("production accepts the normalized 120-character imported session type",()=>{
    const doc=structuredClone(program);doc.source.enginePlan.sessions[0].sessionType="x".repeat(120);
    assert.equal(validatePersonalProgramRecord(doc),doc);
    doc.source.enginePlan.sessions[0].sessionType+="x";
    assert.throws(()=>validatePersonalProgramRecord(doc),/source metadata/i);
  });
  // Preserve original multiline instructions and retained held rows without truncation.
  test("production validates multiline Training Plan schedule and held source rows without truncation",()=>{
    const doc=structuredClone(program);doc.source.kind="xlsx";
    const schedule=Array.from({length:56},(_,index)=>({
      sourceRow:index+10,date:new Date(Date.UTC(2027,0,4+index)).toISOString().slice(0,10),
      day:"Monday",trainingWeek:"1",phase:"Prep",plannedMainSession:index===0?"Warmup\n"+"x".repeat(8185):"Rest",
      plannedMobility:null,footballStudy:null,guardrail:null,source:[{column:1,address:"A"+(index+10),raw:"source",formula:null,kind:"literal"}]
    }));
    // The original detail row remains linked to the first scheduled day.
    doc.source.trainingPlan={schema:1,scheduleSemantics:"planned-prescription-only",schedule,nonExecutableRows:[{
      sourceRow:2,date:"2027-01-04",order:1,kind:"coaching-instruction",disposition:"preserved-coaching-source",
      section:"Main",label:"Coach note",prescriptionText:"Line 1\nLine 2",keyCue:null,purpose:null
    }]};
    assert.equal(validatePersonalProgramRecord(doc),doc);
    for(const invalid of ["x".repeat(8193),"unsafe\u0001source"]){
      const copy=structuredClone(doc);copy.source.trainingPlan.schedule[0].plannedMainSession=invalid;
      assert.throws(()=>validatePersonalProgramRecord(copy),/source metadata/i);
    }
  });
  // Both validation paths must accept supported merge provenance and worksheet notes while rejecting malformed variants.
  test("both Personal validators preserve weekly matrix merged-cell provenance and worksheet notes",()=>{
    const doc=structuredClone(program);doc.source.kind="xlsx";
    const original={column:3,header:"Tuesday",raw:"Training block",originalRaw:"Training block",
      segmentLabel:null,address:null,rawType:"s",sourceBlock:null,sourceTableRow:2,merged:true,mergedFrom:"B2"};
    doc.sessions[0].sourceRows[0].cells=[original];
    doc.source.notes=[{sourceRow:1,worksheet:"Schedule",address:"A1",style:"Schedule header context",text:"Warm up and cool down"}];
    for(const validate of [validateCandidate,validatePersonalProgramRecord]){
      assert.equal(validate(doc),doc);
      for(const extra of [{unexpected:true},{mergedFrom:null},{sourceTableRow:-1},{originalRaw:"x".repeat(8193)}]){
        const invalid=structuredClone(doc);invalid.sessions[0].sourceRows[0].cells=[{...original,...extra}];
        assert.throws(()=>validate(invalid),/Invalid Personal program session/i);
      }
      const missingLocation=structuredClone(doc);delete missingLocation.source.notes[0].sourceRow;
      assert.throws(()=>validate(missingLocation),/source metadata/i);
    }
  });
  return results;
}
