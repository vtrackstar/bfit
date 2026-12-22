// Review-only interpreter for merged, horizontal, week-by-week athlete workbooks.
// It preserves per-set prescriptions and cell provenance; it never guesses missing load units.
const text = value => value == null ? "" : String(value).trim();
const numeric = value => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())) return Number(value.trim());
  return null;
};
const colNumber = letters => [...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
const colLetters = value => {
  let n=value,out="";
  while(n>0){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}
  return out;
};
const parseRange = value => {
  const match=/^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(value);
  if(!match)return null;
  return {c1:colNumber(match[1]),r1:Number(match[2]),c2:colNumber(match[3]),r2:Number(match[4])};
};
const cellKind = cell => cell?.formula != null ? "formula" : cell?.rawType==="e" ? "error" : "literal";
const parseReps = value => {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return { reps:value, each:false, raw:String(value) };
  const raw=text(value);
  const match=/^x\s*(\d+(?:\.\d+)?)(\s*(?:E|EA|EACH))?$/i.exec(raw);
  if(match)return {reps:Number(match[1]),each:!!match[2],raw};
  const n=numeric(raw);
  return n===null?null:{reps:n,each:false,raw};
};
const inferKind = name => {
  const value=name.toLowerCase();
  if(/med(?:icine)?\s*ball|\bthrow\b|shot put|put\b/.test(value))return "throw";
  if(/jump|plyo|bound|hop|pogo/.test(value))return "plyometric";
  if(/mobility|yogaplex|spiderman|t-spine|stretch|flexor/.test(value))return "mobility";
  if(/clean|snatch|squat|deadlift|\brdl\b|bench|press|row|lunge|pull|curl|swing|raise|step.?up/.test(value))return "strength";
  return "other";
};

export function interpretLegacyMergedTrainingGrid(sheet) {
  if(!sheet||sheet.hidden||!Array.isArray(sheet.rows)||!Array.isArray(sheet.mergedRanges)||sheet.mergedRanges.length<20)return null;
  if(sheet.rows.some(row=>row.hidden))return {disposition:"HOLD",reason:"hidden source rows require an explicit include or exclude decision",rows:[],authority:"none"};
  if((sheet.hiddenColumns??[]).length)return {disposition:"HOLD",reason:"hidden source columns require an explicit include or exclude decision",rows:[],authority:"none"};
  const cells=new Map();
  let lastRow=0;
  for(const row of sheet.rows){
    lastRow=Math.max(lastRow,row.row);
    for(const cell of row.cells??[])cells.set(row.row+":"+cell.column,cell);
  }
  const weekRows=[];
  for(const row of sheet.rows){
    const labels=(row.cells??[]).filter(cell=>/^week\s*\d+$/i.test(text(cell.value)));
    if(labels.length>=8)weekRows.push({row:row.row,labels});
  }
  if(weekRows.length<3)return null;
  const mergeByOrigin=new Map();
  for(const raw of sheet.mergedRanges){
    const range=parseRange(raw);
    if(range)mergeByOrigin.set(range.r1+":"+range.c1,range);
  }
  const rows=[],sourceNotes=[],used=new Set();
  let nextSourceRow=2;
  for(let blockIndex=0;blockIndex<weekRows.length;blockIndex++){
    const block=weekRows[blockIndex],weekRow=block.row;
    const exerciseRow=weekRow+2;
    const dataStart=weekRow+4;
    const dataEnd=Math.min(lastRow,(weekRows[blockIndex+1]?.row??lastRow+3)-3);
    const groups=block.labels.map(labelCell=>{
      const merge=mergeByOrigin.get(weekRow+":"+labelCell.column);
      if(!merge)return null;
      return {start:labelCell.column,end:merge.c2,week:text(labelCell.value)};
    }).filter(Boolean);
    if(groups.length<8)return null;
    const titleRow=sheet.rows.find(row=>row.row===weekRow-2);
    const sectionStarts=(titleRow?.cells??[]).filter(cell=>text(cell.value)!=="").map(cell=>cell.column).sort((a,b)=>a-b);
    const sessionRows=[];
    for(const group of groups){
      const slots=(sheet.rows.find(row=>row.row===exerciseRow)?.cells??[])
        .filter(cell=>cell.column>=group.start&&cell.column<=group.end&&text(cell.value)!=="")
        .sort((a,b)=>a.column-b.column);
      for(const slot of slots){
        const name=text(slot.value);
        if(!name||/^week\s*\d+$/i.test(name))continue;
        const sectionStart=sectionStarts.filter(start=>start<=group.start).sort((a,b)=>b-a)[0]??group.start;
        const titleCell=cells.get((weekRow-2)+":"+sectionStart);
        const sectionTitle=text(titleCell?.value)||null;
        const setDetails=[],summaryDetails=[],sourceCells=[];
        const addSource=(cell,field)=> {
          if(!cell)return;
          used.add(cell.address);
          sourceCells.push({
            address:cell.address,column:cell.column,header:field,field,
            raw:cell.value,kind:cellKind(cell),cellType:cell.rawType??null,formula:cell.formula??null
          });
        };
        addSource(cells.get(weekRow+":"+group.start),"week");
        addSource(titleCell,"sectionTitle");
        addSource(slot,"exercise");
        for(let dataRow=dataStart;dataRow<=dataEnd;dataRow++){
          const loadCell=cells.get(dataRow+":"+slot.column)??null;
          const repsCell=cells.get(dataRow+":"+(slot.column+1))??null;
          if(!loadCell&&!repsCell)continue;
          const rawLoad=loadCell?.value??null,rawReps=repsCell?.value??null;
          if(/^total$/i.test(text(rawLoad))||/^total$/i.test(text(rawReps))){
            summaryDetails.push({sourceWorksheetRow:dataRow,loadRaw:rawLoad,repsRaw:rawReps,sourceCells:[loadCell?.address??null,repsCell?.address??null].filter(Boolean)});
            addSource(loadCell,"summaryLoad");addSource(repsCell,"summaryReps");
            continue;
          }
          const formulaInSet=!!loadCell&&cellKind(loadCell)!=="literal" || !!repsCell&&cellKind(repsCell)!=="literal";
          const loadRaw=formulaInSet?null:(loadCell?.value??null);
          let repsRaw=formulaInSet?null:(repsCell?.value??null);
          let effectiveLoadRaw=loadRaw;
          if((repsRaw===null||text(repsRaw)==="")&&parseReps(loadRaw)){
            repsRaw=loadRaw;effectiveLoadRaw=null;
          }
          if((effectiveLoadRaw===null||text(effectiveLoadRaw)==="")&&(repsRaw===null||text(repsRaw)==="")&&!formulaInSet)continue;
          const parsedReps=parseReps(repsRaw);
          const loadValue=numeric(effectiveLoadRaw);
          const detail={
            setNumber:setDetails.length+1,
            loadRaw:effectiveLoadRaw,
            loadValue,
            loadUnit:null,
            reps:parsedReps?.reps??null,
            rawReps:repsRaw,
            each:parsedReps?.each??false,
            formulaInSet,
            formulas:[loadCell?.formula??null,repsCell?.formula??null],
            sourceWorksheetRow:dataRow,
            sourceCells:[loadCell?.address??null,repsCell?.address??null].filter(Boolean)
          };
          setDetails.push(detail);
          addSource(loadCell,"setLoad");
          addSource(repsCell,"setReps");
        }
        if(!setDetails.length)continue;
        const repsValues=setDetails.map(item=>item.reps).filter(Number.isFinite);
        const allRepsKnown=repsValues.length===setDetails.length;
        const sameReps=allRepsKnown&&repsValues.every(value=>value===repsValues[0]);
        const kind=inferKind(name);
        const issues=[];
        if(setDetails.some(item=>item.formulaInSet))issues.push({code:"FORMULA_PRESCRIPTION_REQUIRES_REVIEW",severity:"hold"});
        if(!allRepsKnown)issues.push({code:"PRESCRIPTION_VALUE_REQUIRES_REVIEW",severity:"hold"});
        const weekNumber=Number(/week\s*(\d+)/i.exec(group.week)?.[1]??0)||null;
        const sessionLabel=group.week+" / Workout "+(blockIndex+1);
        const sourceRow=nextSourceRow++;
        const noteParts=[];
        if(sectionTitle)noteParts.push("Section: "+sectionTitle);
        if(summaryDetails.length)noteParts.push("Source Total summary row retained separately; it is not counted as a set.");
        if(setDetails.some(item=>item.each))noteParts.push("Source uses E/each notation; confirm whether this means per side or another basis.");
        if(setDetails.some(item=>item.loadValue!==null))noteParts.push("Numeric load values are present, but the workbook does not state a load unit.");
        if(setDetails.some(item=>item.loadRaw!==null&&item.loadRaw!==""&&item.loadValue===null))noteParts.push("Text load notation is preserved as written and needs coach interpretation.");
        const fields={
          week:String(weekNumber??group.week),
          day:"Workout "+(blockIndex+1),
          session:sessionLabel,
          exercise:name,
          sets:String(setDetails.length),
          reps:sameReps?String(repsValues[0]):"",
          repsMin:allRepsKnown&&!sameReps?String(Math.min(...repsValues)):"",
          repsMax:allRepsKnown&&!sameReps?String(Math.max(...repsValues)):"",
          kind,
          purpose:sectionTitle??"",
          notes:noteParts.join(" | ")
        };
        const prescription={
          sets:setDetails.length,
          reps:sameReps?repsValues[0]:null,
          repsRange:allRepsKnown&&!sameReps?[Math.min(...repsValues),Math.max(...repsValues)]:null,
          kind,
          setDetails,summaryDetails,
          notes:noteParts.join(" | "),
          purpose:sectionTitle??null
        };
        sessionRows.push({
          sourceRow,disposition:"REVIEW_REQUIRED",fields,sourceCells,issues,
          setDetails,
          sourceDetails:{
            sourceKind:"xlsx-merged-athlete-grid",worksheet:sheet.name,
            week:group.week,weekNumber,workoutBlock:blockIndex+1,
            sectionTitle,sourceWorksheetRows:[...new Set(setDetails.map(item=>item.sourceWorksheetRow))],
            prescriptionFormat:"per-set load/repetition cells",
            kindInferred:kind!=="other",
            loadUnitRequired:setDetails.some(item=>item.loadValue!==null),
            eachNotationNeedsReview:setDetails.some(item=>item.each),
            setDetails,summaryDetails
          }
        });
      }
    }
    rows.push(...sessionRows);
  }
  if(rows.length<8)return null;
  for(const row of sheet.rows){
    const remaining=(row.cells??[]).filter(cell=>cell.value!==null&&cell.value!==""&&cell.value!==undefined&&!used.has(cell.address));
    if(!remaining.length)continue;
    sourceNotes.push({
      sourceRow:row.row,style:row.row<weekRows[0].row?"Athlete or worksheet metadata":"Other worksheet content",
      text:remaining.map(cell=>cell.address+": "+String(cell.value)).join(" | ").slice(0,4000)
    });
  }
  return {
    disposition:"REVIEW_REQUIRED",
    sheetName:sheet.name,
    headerRow:null,
    headerMap:[],
    rows,
    issues:[],
    sourceNotes,
    layout:"legacy-merged-athlete-grid",
    summary:{weekBlocks:weekRows.length,movementRows:rows.length,sourceNotes:sourceNotes.length},
    authority:"none"
  };
}
