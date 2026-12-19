import { createProgramContractCandidate } from "./program-contract-candidate.mjs";

// Explicit, review-only bridge. Session boundaries and row classifications are user decisions.
const object = v => !!v && typeof v === "object" && !Array.isArray(v);
const integerRange = v => Array.isArray(v) && v.length===2 && Number.isSafeInteger(v[0]) && Number.isSafeInteger(v[1]) && v[0]>=1 && v[1]>=v[0];
const clone = v => JSON.parse(JSON.stringify(v));
const label = (v,max=120) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
const validDate = v => v === null || typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const hold = (reason, details=[]) => ({status:"HOLD",reason,details,candidate:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
const sourceKinds = {csv:"delimited-text",tsv:"delimited-text",xlsx:"xlsx",xlsm:"xlsm",docx:"docx",pdf:"pdf",manual:"manual"};

function cellsFor(row) {
  return row.cells.map(cell => ({
    id:cell.id, locator:clone(cell.locator), header:cell.header, raw:cell.raw,
    rawType:cell.rawType, disposition:cell.disposition, reason:cell.reason??null,
    ...(cell.formula===undefined?{}:{formula:cell.formula}),
    ...(cell.formulaCachedValue===undefined?{}:{formulaCachedValue:cell.formulaCachedValue}),
    field:cell.field??null, value:cell.disposition==="mapped"?clone(cell.value):null
  }));
}
function contextFor(decision) {
  const c=decision.context??{};
  if(!object(c)||Object.keys(c).some(k=>!["phase","week","day","date"].includes(k))) throw Error("session context must use explicit phase/week/day/date fields");
  const result={phase:c.phase??null,week:c.week??null,day:c.day??null,date:c.date??null};
  for(const v of [result.phase,result.week,result.day]) if(v!==null&&!label(String(v))) throw Error("invalid session context label");
  if(!validDate(result.date)) throw Error("invalid session date");
  return result;
}

export function projectWorkoutReviewIntoProgramCandidate(projection, options={}) {
  try {
    if(!object(projection)||projection.schema!=="bfit-workout-review-projection-v1"||
      projection.authority!=="none"||projection.saveAuthorized!==false||projection.executionAuthorized!==false||
      projection.activationBlocked!==true||!object(projection.source)||!Array.isArray(projection.rows)||
      !object(options)||!object(options.rowDecisions)||!label(options.name)||options.name.length>100)
      return hold("valid review projection, program name and explicit row decisions are required");
    if(projection.rows.length<1||projection.rows.length>5000||projection.reviewRequired!==false||
      !label(projection.source.fileName,240)||
      typeof projection.source.sha256!=="string"||! /^[a-f0-9]{64}$/i.test(projection.source.sha256)||
      typeof projection.source.importedAt!=="string"||!Number.isFinite(Date.parse(projection.source.importedAt))||
      !label(projection.source.extractor)||projection.source.extractor.length>120||
      !Number.isSafeInteger(projection.source.sizeBytes)||projection.source.sizeBytes<0||projection.source.sizeBytes>50000000||
      !object(projection.accounting)||projection.accounting.sourceRows!==projection.rows.length||
      !Number.isSafeInteger(projection.accounting.sourceCells)||projection.accounting.sourceCells<0)
      return hold("source package metadata, accounting or unresolved review state is invalid");
    if(projection.rows.some(r=>r?.disposition==="held"||r?.cells?.some(c=>c.disposition==="held")))
      return hold("held source content must be resolved before program mapping");
    const kind=sourceKinds[projection.source.kind];
    if(!kind) return hold("source format is not supported by the existing program contract");

    const groups=new Map(), ids=new Set(), cellIds=new Set(), blankRows=[];
    const projectedIds=new Set(projection.rows.map(row=>row?.id).filter(id=>typeof id==="string"));
    const decisionIds=Object.keys(options.rowDecisions);
    if(decisionIds.length!==projectedIds.size||decisionIds.some(id=>!projectedIds.has(id)))
      return hold("row decisions must match the complete source inventory exactly");
    const cellTotals={mapped:0,note:0,held:0,ignored:0};
    const actualCellCount=projection.rows.reduce((sum,row)=>sum+(Array.isArray(row?.cells)?row.cells.length:0),0);
    if(actualCellCount!==projection.accounting.sourceCells) return hold("source-cell accounting does not reconcile");
    for(const row of projection.rows) for(const cell of row?.cells??[]) {
      if(cell&&Object.hasOwn(cellTotals,cell.disposition)) cellTotals[cell.disposition]++;
    }
    if(projection.accounting.mappedCells!==cellTotals.mapped||
      projection.accounting.noteCells!==cellTotals.note||
      projection.accounting.heldCells!==cellTotals.held||
      projection.accounting.ignoredCells!==cellTotals.ignored||
      cellTotals.held!==0) return hold("source-cell disposition accounting does not reconcile");
    for(const [index,row] of projection.rows.entries()) {
      if(!object(row)||!label(row.id,180)||ids.has(row.id)||!Array.isArray(row.cells)||!object(row.fields))
        return hold("invalid or duplicate projected source row",[{index}]);
      ids.add(row.id);
      if(!object(row.locator)||Object.keys(row.locator).length===0||
        !["row","cell","paragraph","table","sheet","page","block"].includes(row.kind)||
        !["mapped","note","ignored"].includes(row.disposition)||
        !(row.reason===undefined||row.reason===null||typeof row.reason==="string"&&row.reason.length<=240)||
        !Array.isArray(row.notes)||row.notes.length>64||
        row.notes.some(note=>typeof note!=="string"||note.length>8192)||
        row.cells.length>64)
        return hold("projected row metadata or disposition is invalid",[{rowId:row.id}]);
      for(const cell of row.cells) {
        if(!object(cell)||!label(cell.id,220)||cellIds.has(cell.id)||
          !object(cell.locator)||Object.keys(cell.locator).length===0||
          !(cell.header===undefined||cell.header===null||typeof cell.header==="string"&&cell.header.length<=240)||
          typeof cell.raw!=="string"||cell.raw.length>8192||
          !["string","number","boolean","date","formula","error","blank","unknown"].includes(cell.rawType)||
          !["mapped","note","ignored"].includes(cell.disposition)||
          !(cell.reason===undefined||cell.reason===null||typeof cell.reason==="string"&&cell.reason.length<=240)||
          !(cell.field===undefined||cell.field===null||typeof cell.field==="string"&&cell.field.length<=120))
          return hold("projected source cell is invalid or duplicated",[{rowId:row.id}]);
        if(cell.disposition==="mapped"&&(!label(cell.field,120)||
          !(cell.value===null||typeof cell.value==="string"||typeof cell.value==="number"||
            typeof cell.value==="boolean"||object(cell.value)||integerRange(cell.value))))
          return hold("mapped source cell lacks a valid field or typed value",[{rowId:row.id,cellId:cell.id}]);
        if(cell.disposition!=="mapped"&&(cell.field!==undefined&&cell.field!==null||Object.hasOwn(cell,"value")&&cell.value!==null))
          return hold("unmapped source cell cannot carry a target mapping",[{rowId:row.id,cellId:cell.id}]);
        cellIds.add(cell.id);
      }
      const decision=options.rowDecisions[row.id];
      if(!object(decision)||!["movement","rest","incomplete","blank","ignore"].includes(decision.type))
        return hold("every source row needs an explicit movement/rest/incomplete/blank/ignore classification",[{rowId:row.id}]);
      // The ordinal satisfies the legacy candidate's numeric provenance field. Original native
      // row/cell coordinates and stable IDs remain attached to every source cell and row.
      const sourceRow=index+2;
      const rowCells=cellsFor(row);
      if(decision.type==="ignore") {
        if(row.disposition!=="ignored"||row.cells.some(cell=>cell.disposition!=="ignored")||
          rowCells.some(cell=>cell.disposition!=="ignored"||cell.field!==null&&cell.field!==undefined))
          return hold("an ignored source row must have every cell explicitly marked ignored",[{rowId:row.id}]);
        // Keep the original row in provenance without turning it into a program session.
        blankRows.push({sourceRow,sourceId:row.id,source:rowCells,locator:clone(row.locator),disposition:"ignored"});
        continue;
      }
      if(decision.type==="blank") {
        if(rowCells.some(cell=>cell.raw!==""&&cell.raw!==null&&cell.raw!==undefined)||
          row.cells.some(cell=>cell.disposition==="mapped")||Object.keys(row.fields).length>0)
          return hold("a source row containing content or mapped fields cannot be classified as blank",[{rowId:row.id}]);
        blankRows.push({sourceRow,sourceId:row.id,source:rowCells,locator:clone(row.locator)});
        continue;
      }
      if(!label(decision.sessionLabel))
        return hold("every nonblank source row needs an explicit session label",[{rowId:row.id}]);
      const context=contextFor(decision);
      const key=JSON.stringify([context.phase,context.week,context.day,context.date,decision.sessionLabel.trim()]);
      const dayType=decision.type==="movement"?"training":decision.type;
      const source={sourceRow,sourceId:row.id,source:rowCells,dayType};
      let movement=null;
      if(decision.type==="movement") {
        const name=row.fields?.movement?.name, prescription=row.fields?.prescription??{};
        if(!label(name)||name.length>120||!object(prescription))
          return hold("movement rows need explicitly mapped movement.name and prescription fields",[{rowId:row.id}]);
        movement={sourceRow,exercise:name.trim(),metric:row.fields?.movement?.metric??null,
          role:row.fields?.movement?.role??prescription.role??null,
          kind:row.fields?.movement?.kind??prescription.kind??null,
          group:row.fields?.movement?.group??prescription.group??null,prescription:clone(prescription)};
      } else if(decision.type==="rest" && row.fields?.movement?.name!==undefined) {
        return hold("a row mapped as rest cannot also contain a movement",[{rowId:row.id}]);
      }
      if(!groups.has(key)) groups.set(key,{sourceContext:context,sourceSessionLabel:decision.sessionLabel.trim(),
        dayType,sourceRows:[],movements:[]});
      const group=groups.get(key);
      if(group.dayType!==dayType) return hold("a session cannot mix training, rest and incomplete rows",[{rowId:row.id}]);
      group.sourceRows.push(source);
      if(movement) group.movements.push(movement);
    }
    const draft={version:"bfit-import-draft-v1",sourceKind:kind,requiresReview:true,
      requiresSessionBoundaryReview:false,unassignedRows:[],blankRows,sourceNotes:[],sessions:[...groups.values()]};
    const result=createProgramContractCandidate(draft,{name:options.name});
    if(result.status!=="REVIEW_REQUIRED") return hold("existing program contract rejected the mapped review",[{reason:result.reason,details:result.details}]);
    const s=result.candidate.source;
    s.provenance="source-ir-row-and-cell"; s.sourceIrSchema="bfit-workout-source-ir-v1";
    s.sourceHash=projection.source.sha256; s.sourceFileName=projection.source.fileName;
    s.importedAt=projection.source.importedAt; s.extractor=projection.source.extractor;
    s.sizeBytes=projection.source.sizeBytes; s.sourceCellAccounting=clone(projection.accounting);
    s.reviewProjectionSchema=projection.schema;
    s.originalRows=projection.rows.map(row=>({id:row.id,kind:row.kind,locator:clone(row.locator),
      disposition:row.disposition,reason:row.reason??null,notes:clone(row.notes??[]),cells:cellsFor(row)}));
    return result;
  } catch(error) {
    return hold("invalid source-to-program review mapping",[{message:String(error?.message??error)}]);
  }
}

function runTests() {
  const results=[],test=(name,fn)=>{try{if(!fn())throw Error("assertion failed");results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e)});}};
  const projection={
    schema:"bfit-workout-review-projection-v1",reviewRequired:false,authority:"none",saveAuthorized:false,executionAuthorized:false,activationBlocked:true,
    source:{kind:"xlsx",fileName:"coach.xlsx",sha256:"a".repeat(64),importedAt:"2026-12-16T12:00:00.000Z",extractor:"xlsx-native-v1",sizeBytes:1200},
    accounting:{sourceRows:2,sourceCells:5,mappedCells:4,noteCells:1,heldCells:0,ignoredCells:0},
    rows:[
      {id:"Week 1:r2",kind:"row",locator:{sheet:"Week 1",row:2},disposition:"mapped",fields:{movement:{name:"Back squat",role:"main",kind:"strength"},prescription:{sets:3,reps:5,load:{value:100,unit:"lb"},loadBasis:"combined"}},notes:[],cells:[
        {id:"c1",locator:{sheet:"Week 1",row:2,column:1,address:"A2"},header:"Exercise",raw:"Back squat",rawType:"string",disposition:"mapped",field:"movement.name",value:"Back squat"},
        {id:"c2",locator:{sheet:"Week 1",row:2,column:2,address:"B2"},header:"Sets",raw:"3",rawType:"number",disposition:"mapped",field:"prescription.sets",value:3},
        {id:"c3",locator:{sheet:"Week 1",row:2,column:3,address:"C2"},header:"Reps",raw:"5",rawType:"number",disposition:"mapped",field:"prescription.reps",value:5},
        {id:"c4",locator:{sheet:"Week 1",row:2,column:4,address:"D2"},header:"Coach note",raw:"Use full range",rawType:"string",disposition:"note",reason:null}]},
      {id:"Week 1:r3",kind:"row",locator:{sheet:"Week 1",row:3},disposition:"mapped",fields:{movement:{name:"DB row",role:"supplemental",kind:"strength"},prescription:{sets:3,reps:8}},notes:[],cells:[
        {id:"c5",locator:{sheet:"Week 1",row:3,column:1,address:"A3"},header:"Exercise",raw:"DB row",rawType:"string",disposition:"mapped",field:"movement.name",value:"DB row"}]}
    ]};
  const options={name:"Imported coach plan",rowDecisions:{
    "Week 1:r2":{type:"movement",sessionLabel:"AM",context:{phase:"Prep",week:"1",day:"Monday",date:"2027-01-04"}},
    "Week 1:r3":{type:"movement",sessionLabel:"PM",context:{phase:"Prep",week:"1",day:"Monday",date:"2027-01-04"}}}};
  test("retains explicitly ignored nonblank source rows without creating a program session",()=>{const p=clone(projection);p.rows.push({id:"Week 1:r1",kind:"row",locator:{sheet:"Week 1",row:1},disposition:"ignored",reason:null,fields:{},notes:[],cells:[{id:"c6",locator:{sheet:"Week 1",row:1,column:1,address:"A1"},header:"Heading",raw:"Exercise",rawType:"string",disposition:"ignored",reason:"Header row"}]});p.accounting.sourceRows=3;p.accounting.sourceCells=6;p.accounting.ignoredCells=1;const o=clone(options);o.rowDecisions["Week 1:r1"]={type:"ignore"};const r=projectWorkoutReviewIntoProgramCandidate(p,o);return r.status==="REVIEW_REQUIRED"&&r.candidate.sessions.length===2&&r.candidate.blankRows.some(row=>row.sourceId==="Week 1:r1"&&row.disposition==="ignored")&&r.candidate.source.originalRows.find(row=>row.id==="Week 1:r1").disposition==="ignored";});
  test("requires explicit decision for every source row",()=>projectWorkoutReviewIntoProgramCandidate(projection,{name:options.name,rowDecisions:{}}).status==="HOLD");
  test("rejects stale or extra row decisions instead of silently ignoring them",()=>{const o=clone(options);o.rowDecisions["not-in-source"]={type:"rest",sessionLabel:"AM"};return projectWorkoutReviewIntoProgramCandidate(projection,o).status==="HOLD";});
  test("maps explicit fields and keeps AM/PM sessions separate",()=>{const r=projectWorkoutReviewIntoProgramCandidate(projection,options);return r.status==="REVIEW_REQUIRED"&&r.candidate.sessions.length===2&&r.candidate.sessions[0].sourceSessionLabel==="AM"&&r.candidate.sessions[1].sourceSessionLabel==="PM"&&r.candidate.sessions[0].movements[0].prescription.load.unit==="lb";});
  test("retains stable row IDs, original locators, raw values and dispositions",()=>{const r=projectWorkoutReviewIntoProgramCandidate(projection,options),row=r.candidate.source.originalRows[0];return row.id==="Week 1:r2"&&row.locator.row===2&&row.cells[0].raw==="Back squat"&&row.cells[3].disposition==="note"&&r.candidate.sessions[0].sourceRows[0].sourceId==="Week 1:r2";});
  test("preserves source identifiers at the full IR length limits",()=>{const p=clone(projection),o=clone(options),rowId="r".repeat(150),cellId="c".repeat(200);p.rows[0].id=rowId;p.rows[0].cells[0].id=cellId;o.rowDecisions[rowId]=o.rowDecisions["Week 1:r2"];delete o.rowDecisions["Week 1:r2"];const r=projectWorkoutReviewIntoProgramCandidate(p,o);return r.status==="REVIEW_REQUIRED"&&r.candidate.source.originalRows[0].id===rowId&&r.candidate.sessions[0].sourceRows[0].sourceId===rowId&&r.candidate.source.originalRows[0].cells[0].id===cellId;});
  test("holds unresolved source cells",()=>{const p=clone(projection);p.rows[0].cells[0].disposition="held";return projectWorkoutReviewIntoProgramCandidate(p,options).status==="HOLD";});
  test("holds rest rows that also contain a movement mapping",()=>{const o=clone(options);o.rowDecisions["Week 1:r2"].type="rest";return projectWorkoutReviewIntoProgramCandidate(projection,o).status==="HOLD";});
  test("preserves explicitly classified incomplete note rows without making them executable",()=>{const p=clone(projection);p.rows[0].fields={};const o=clone(options);o.rowDecisions["Week 1:r2"]={type:"incomplete",sessionLabel:"Coach notes",context:{phase:"Prep",week:"1",day:"Monday"}};const r=projectWorkoutReviewIntoProgramCandidate(p,o);return r.status==="REVIEW_REQUIRED"&&r.candidate.sessions[0].dayType==="incomplete"&&r.candidate.sessions[0].movements.length===0&&r.candidate.sessions[0].sourceRows[0].cells[3].raw==="Use full range";});
  test("holds blank classification when mapped fields remain",()=>{const p=clone(projection);p.rows[0].cells.forEach(cell=>{cell.raw="";cell.rawType="blank";});const o=clone(options);o.rowDecisions["Week 1:r2"]={type:"blank"};return projectWorkoutReviewIntoProgramCandidate(p,o).status==="HOLD";});
  test("preserves explicitly classified blank rows separately",()=>{const p=clone(projection);p.rows[0].disposition="ignored";p.rows[0].fields={};p.rows[0].cells.forEach(cell=>{cell.raw="";cell.rawType="blank";cell.disposition="ignored";delete cell.field;delete cell.value;delete cell.reason;});p.accounting.mappedCells=1;p.accounting.noteCells=0;p.accounting.ignoredCells=4;const o=clone(options);o.rowDecisions["Week 1:r2"]={type:"blank"};const r=projectWorkoutReviewIntoProgramCandidate(p,o);if(r.status!=="REVIEW_REQUIRED")throw Error(JSON.stringify(r));return r.candidate.blankRows.length===1&&r.candidate.blankRows[0].sourceId==="Week 1:r2";});
  test("preserves sprint modality, distance, units, surface and equipment",()=>{const p=clone(projection);p.rows[0].fields={movement:{name:"Flying sprint",kind:"sprint"},prescription:{distance:{value:30,unit:"m"},surface:"grass",equipment:"sled",protocol:"fly 10"}};const r=projectWorkoutReviewIntoProgramCandidate(p,options);return r.status==="REVIEW_REQUIRED"&&r.candidate.sessions[0].movements[0].prescription.distance.unit==="m"&&r.candidate.sessions[0].movements[0].prescription.equipment==="sled";});
  test("does not infer session boundaries from source row order",()=>{const p=clone(projection);p.rows.reverse();const r=projectWorkoutReviewIntoProgramCandidate(p,options);return r.status==="REVIEW_REQUIRED"&&r.candidate.sessions.find(s=>s.sourceSessionLabel==="AM").movements[0].name==="Back squat";});
  test("holds invalid dates",()=>{const o=clone(options);o.rowDecisions["Week 1:r2"].context.date="2027-02-30";return projectWorkoutReviewIntoProgramCandidate(projection,o).status==="HOLD";});
  test("holds duplicated source cell identities",()=>{const p=clone(projection);p.rows[1].cells[0].id="c1";return projectWorkoutReviewIntoProgramCandidate(p,options).status==="HOLD";});
  test("holds source-cell accounting mismatches",()=>{const p=clone(projection);p.accounting.sourceCells++;return projectWorkoutReviewIntoProgramCandidate(p,options).status==="HOLD";});
  test("holds source-cell disposition accounting mismatches",()=>{const p=clone(projection);p.accounting.ignoredCells++;return projectWorkoutReviewIntoProgramCandidate(p,options).status==="HOLD";});
  test("does not grant save, execution, IDs or assignment authority",()=>{const r=projectWorkoutReviewIntoProgramCandidate(projection,options);return r.status==="REVIEW_REQUIRED"&&r.authority==="none"&&!r.saveAuthorized&&!r.executionAuthorized&&!r.candidate.nativeIdsAllocated&&r.candidate.assignment===null&&r.candidate.execution===null;});
  return results;
}
export {runTests};
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const r=runTests();console.log(JSON.stringify(r,null,2));if(r.some(x=>!x.pass))process.exitCode=1;}
