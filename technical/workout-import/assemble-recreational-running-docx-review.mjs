// Recreational-running DOCX adapter. Source-preserving and review-only; never emits lifting prescriptions.
const hold = reason => ({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
const clean = value => String(value ?? "").trim();
const key = value => clean(value).toLowerCase().replace(/[_-]+/g," ").replace(/\s+/g," ");
const aliases = Object.freeze({
  day:"day", date:"date", week:"week", phase:"phase",
  activity:"activity", run:"activity", "run type":"runType", "session type":"runType", type:"runType",
  distance:"distance", "distance unit":"distanceUnit", duration:"duration", "duration unit":"durationUnit",
  pace:"pace", "pace unit":"paceUnit", effort:"effort", "effort cue":"effort", "effort unit":"effortUnit",
  intervals:"intervals", interval:"intervals", repetitions:"repetitions", reps:"repetitions",
  "work interval":"workInterval", "work unit":"workUnit", "recovery interval":"recoveryInterval",
  "recovery unit":"recoveryUnit", warmup:"warmup", "warm up":"warmup", "cool down":"cooldown",
  cooldown:"cooldown", "cross training":"crossTraining", mobility:"mobility", notes:"notes",
  rest:"rest", "rest day":"rest"
});
const safeText = value => typeof value === "string" && value.length <= 8192 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const number = value => /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) && Number.isFinite(Number(value)) ? Number(value) : null;

export function assembleRecreationalRunningDocxReview(document) {
  try {
    if (!document || document.sourceKind !== "docx" || document.status !== "REVIEW_REQUIRED" || !Array.isArray(document.blocks)) return hold("DOCX extraction is not cleared for review.");
    const events=[], sourceNotes=[], issues=[];
    for (const block of document.blocks) {
      if (block.kind === "paragraph") {
        const p=block.paragraph;
        if (p && typeof p.text === "string" && p.text.trim()) {
          if (!safeText(p.text)) return hold("A DOCX paragraph exceeds the safe source-text boundary.");
          sourceNotes.push({sourceBlock:block.order,paragraphIndex:p.index,text:p.text,style:p.style??null,numbering:p.numbering??null,breaks:p.breaks??[]});
        }
        continue;
      }
      if (block.kind !== "table") return hold("Unsupported DOCX content must be reviewed outside the running adapter.");
      const rows=block.table?.rows;
      if (!Array.isArray(rows) || rows.length < 2) return hold("A running table needs a recognizable header and at least one data row.");
      let headerIndex=-1, mapped=null;
      for (let ri=0;ri<Math.min(rows.length,25);ri++) {
        const candidate=new Map();
        for (const [ci,cell] of (rows[ri].cells??[]).entries()) {
          const field=aliases[key(cell.text)];
          if (field) {
            if ([...candidate.values()].includes(field)) { candidate.clear(); break; }
            candidate.set(ci,field);
          }
        }
        const fields=[...candidate.values()];
        if (fields.includes("activity") || fields.includes("runType") || fields.includes("distance") || fields.includes("duration") || fields.includes("pace")) {
          headerIndex=ri; mapped=candidate; break;
        }
      }
      if (headerIndex<0 || !mapped) return hold("No unambiguous running-specific table header was found; preserve the table for manual review.");
      for (let ri=headerIndex+1;ri<rows.length;ri++) {
        const row=rows[ri], cells=row.cells??[];
        if (!cells.some(cell=>clean(cell.text))) continue;
        const fields={}, source=[], rowIssues=[];
        for (const [ci,cell] of cells.entries()) {
          const raw=String(cell.text??"");
          const field=mapped.get(ci)??null;
          source.push({sourceBlock:block.order,sourceTableRow:ri,column:ci+1,header:field,raw,span:String(cell.gridSpan??1),verticalMerge:cell.verticalMerge??null,nestedTable:cell.hasNestedTable===true});
          if (field && raw.trim()) fields[field]=raw.trim();
          if (!field && raw.trim()) rowIssues.push("UNMAPPED_SOURCE_COLUMN_REQUIRES_REVIEW");
          if (cell.hasNestedTable || cell.verticalMerge || Number(cell.gridSpan??1)!==1) rowIssues.push("COMPLEX_CELL_REQUIRES_REVIEW");
        }
        const activity=fields.activity??fields.runType??null;
        const restFlag=String(fields.rest??"").trim().toLowerCase();
        const rest=/^rest(?:\s+day)?$/i.test(activity??"") || ["yes","true","1","x","rest","rest day"].includes(restFlag);
        const rawDistance=fields.distance??null, rawDuration=fields.duration??null, rawPace=fields.pace??null;
        const distance=rawDistance===null?null:number(rawDistance);
        const duration=rawDuration===null?null:number(rawDuration);
        const distanceUnit=fields.distanceUnit??null, durationUnit=fields.durationUnit??null;
        if (!activity && !rest) rowIssues.push("RUN_TYPE_OR_ACTIVITY_MISSING");
        if (rawDistance!==null && (distance===null || !distanceUnit)) rowIssues.push("DISTANCE_VALUE_OR_UNIT_UNRESOLVED");
        if (rawDuration!==null && (duration===null || !durationUnit)) rowIssues.push("DURATION_VALUE_OR_UNIT_UNRESOLVED");
        if (!rest && !rawDistance && !rawDuration && !rawPace && !fields.intervals && !fields.notes) rowIssues.push("RUN_PRESCRIPTION_INCOMPLETE");
        if (rowIssues.length) issues.push(...rowIssues.map(code=>({sourceBlock:block.order,sourceTableRow:ri,code})));
        events.push({
          sourceBlock:block.order,sourceTableRow:ri,source,day:fields.day??null,date:fields.date??null,
          week:fields.week??null,phase:fields.phase??null,dayType:rest?"rest":"run",
          runType:activity, distance:distance===null?null:{value:distance,unit:distanceUnit,raw:rawDistance},
          duration:duration===null?null:{value:duration,unit:durationUnit,raw:rawDuration},
          pace:rawPace===null?null:{raw:rawPace,unit:fields.paceUnit??null},
          effort:fields.effort??null,effortUnit:fields.effortUnit??null,intervals:fields.intervals??null,repetitions:fields.repetitions??null,
          workInterval:fields.workInterval??null,workUnit:fields.workUnit??null,
          recoveryInterval:fields.recoveryInterval??null,recoveryUnit:fields.recoveryUnit??null,
          warmup:fields.warmup??null,cooldown:fields.cooldown??null,crossTraining:fields.crossTraining??null,
          mobility:fields.mobility??null,notes:fields.notes??null,requiresReview:true,
          disposition:rowIssues.length?"HOLD":"REVIEW_REQUIRED",issues:rowIssues
        });
      }
    }
    if (!events.length) return hold("No running sessions were found in the DOCX tables.");
    return {status:"REVIEW_REQUIRED",draft:{version:"bfit-running-import-review-v1",sourceKind:"docx",sport:"recreational-running",events,sourceNotes,issues,requiresReview:true},authority:"none",saveAuthorized:false,executionAuthorized:false};
  } catch { return hold("Invalid recreational-running DOCX review input."); }
}

export function runRecreationalRunningDocxTests() {
  const cell=text=>({text,gridSpan:1,verticalMerge:null,hasNestedTable:false});
  const document={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[
    {order:0,kind:"paragraph",paragraph:{index:0,text:"Build gradually; keep easy days easy.",style:"Normal",numbering:null,breaks:[]}},
    {order:1,kind:"table",table:{rows:[
      {cells:["Week","Day","Run Type","Distance","Distance Unit","Pace","Effort","Notes","Intervals"].map(cell)},
      {cells:["1","Mon","Easy","4","mi","Conversational","Easy","Relaxed route",""].map(cell)},
      {cells:["1","Wed","Intervals","","","","Controlled","2 min recovery","5 x 3 min"].map(cell)},
      {cells:["1","Fri","Rest","","","","","","",""].map(cell)},
      {cells:["1","Sun","Long","7","km","","Comfortable","",""].map(cell)}
    ]}}
  ]};
  const result=assembleRecreationalRunningDocxReview(document);
  const checks=[
    ["builds a separate recreational-running draft",result.status==="REVIEW_REQUIRED"&&result.draft.sport==="recreational-running"],
    ["preserves easy and long run types and mixed distance units",result.draft?.events[0]?.runType==="Easy"&&result.draft?.events[3]?.distance?.unit==="km"&&result.draft?.events[0]?.distance?.unit==="mi"],
    ["keeps pace and effort as independent source fields",result.draft?.events[0]?.pace?.raw==="Conversational"&&result.draft?.events[0]?.effort==="Easy"],
    ["preserves interval and recovery wording without inventing a metric",result.draft?.events[1]?.intervals==="5 x 3 min"&&result.draft?.events[1]?.notes==="2 min recovery"&&result.draft?.events[1]?.duration===null],
    ["recognizes rest day without manufacturing a run",result.draft?.events[2]?.dayType==="rest"&&result.draft?.events[2]?.distance===null],
    ["preserves warm-up and coaching notes outside lifting fields",result.draft?.sourceNotes[0]?.text.includes("Build gradually")&&!Object.hasOwn(result.draft.events[0],"sets")&&!Object.hasOwn(result.draft.events[0],"reps")],
    ["remains review-only with no save or execution authority",result.authority==="none"&&result.saveAuthorized===false&&result.executionAuthorized===false]
  ];
  const incompleteDocument={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[{order:0,kind:"table",table:{rows:[{cells:["Week","Day","Run Type","Distance","Distance Unit"].map(cell)},{cells:["1","Tue","Recovery","",""].map(cell)}]}}]};
  const incomplete=assembleRecreationalRunningDocxReview(incompleteDocument);
  checks.push(["holds incomplete run prescription instead of guessing",incomplete.draft?.events[0]?.disposition==="HOLD"]);
  return checks.map(([name,pass])=>({name,pass}));
}
