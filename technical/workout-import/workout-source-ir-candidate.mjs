// Loss-aware, row-identity-preserving workout source intermediate representation.
// This contract is review-only: it allocates no BFit IDs and grants no save/run authority.
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value, max=8192) => typeof value === "string" && value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const label = (value, max=160) => text(value,max) && value.trim().length > 0;
const integer = (value,min=0,max=1000000) => Number.isSafeInteger(value) && value >= min && value <= max;
const integerRange = value => Array.isArray(value) && value.length===2 && integer(value[0],1) && integer(value[1],1) && value[0]<=value[1];
const typedValue = value => value===null || typeof value==="string" || typeof value==="number" || typeof value==="boolean" || object(value) || integerRange(value);
const clone = value => JSON.parse(JSON.stringify(value));
const kinds = ["csv","tsv","xlsx","xlsm","docx","pdf","manual"];
const elementKinds = ["row","cell","paragraph","table","sheet","page","block"];
const dispositions = ["mapped","note","held","ignored"];
const locatorKeys = ["sheet","row","column","address","sourceBlock","tableRow","paragraph","page","line","block"];
const hold = (reason, details=[]) => ({
  status:"HOLD", reason, details, ir:null, authority:"none",
  saveAuthorized:false, executionAuthorized:false
});

function validLocator(locator) {
  if (!object(locator) || Object.keys(locator).some(key=>!locatorKeys.includes(key))) return false;
  if (Object.keys(locator).length===0) return false;
  for (const [key,value] of Object.entries(locator)) {
    if (key==="sheet" || key==="address") { if (!label(value,160)) return false; }
    else if (!integer(value,key==="row"||key==="column"||key==="tableRow"||key==="page"||key==="line"?1:0)) return false;
  }
  return true;
}

export function createWorkoutSourceIR({source, rows}={}) {
  try {
    if (!object(source) || !kinds.includes(source.kind) ||
        !label(source.fileName,240) ||
        typeof source.sha256!=="string" || !/^[a-f0-9]{64}$/i.test(source.sha256) ||
        !text(source.importedAt,40) || !Number.isFinite(Date.parse(source.importedAt)) ||
        !label(source.extractor,120) ||
        !integer(source.sizeBytes,0,50_000_000) ||
        !Array.isArray(rows) || rows.length<1 || rows.length>5000) {
      return hold("source package metadata or row inventory is invalid");
    }
    const seenRows=new Set(), seenCells=new Set(), normalizedRows=[];
    let cellCount=0, heldCount=0, ignoredCount=0, noteCount=0, mappedCount=0;
    for (const [rowIndex,row] of rows.entries()) {
      if (!object(row) || !label(row.id,180) || seenRows.has(row.id) ||
          !elementKinds.includes(row.kind) || !validLocator(row.locator) ||
          !Array.isArray(row.cells) || row.cells.length>64 ||
          !dispositions.includes(row.disposition)) {
        return hold("source row identity, locator, or disposition is invalid",[{rowIndex}]);
      }
      seenRows.add(row.id);
      if (row.reason !== undefined && row.reason !== null && !text(row.reason,240)) {
        return hold("source row review reason is invalid",[{rowIndex}]);
      }
      if (row.disposition==="held" && !label(row.reason,240)) {
        return hold("held source row needs a review reason",[{rowIndex}]);
      }
      if (row.notes !== undefined && (!Array.isArray(row.notes) || row.notes.length>64 ||
          row.notes.some(note=>!text(note,8192)))) {
        return hold("source row notes must be a bounded list of plain text",[{rowIndex}]);
      }
      const cells=[];
      for (const [cellIndex,cell] of row.cells.entries()) {
        if (!object(cell) || !label(cell.id,220) || seenCells.has(cell.id) ||
            !validLocator(cell.locator) || !text(cell.header??"",240) ||
            !text(cell.raw??"",8192) ||
            !["string","number","boolean","date","formula","error","blank","unknown"].includes(cell.rawType) ||
            !dispositions.includes(cell.disposition)) {
          return hold("source cell identity, raw value, type, or disposition is invalid",[{rowIndex,cellIndex}]);
        }
        if (cell.formula !== undefined && (cell.rawType!=="formula" || !text(cell.formula,8192)) ||
            cell.formulaCachedValue !== undefined && (cell.rawType!=="formula" || !text(cell.formulaCachedValue,8192)) ||
            cell.rawType==="formula" && typeof cell.formula!=="string") {
          return hold("formula text or cached value provenance is invalid",[{rowIndex,cellIndex}]);
        }
        seenCells.add(cell.id); cellCount++;
        if (cell.disposition==="mapped") {
          if (!label(cell.field,120) || !Object.hasOwn(cell,"value") ||
              !typedValue(cell.value)) {
            return hold("mapped source cell needs a typed target field and value",[{rowIndex,cellIndex}]);
          }
          mappedCount++;
        } else {
          if (cell.field!==undefined || cell.value!==undefined) {
            return hold("unmapped source cell cannot carry a target field or value",[{rowIndex,cellIndex}]);
          }
          if (cell.disposition==="held" && !label(cell.reason,240)) return hold("held source cell needs a review reason",[{rowIndex,cellIndex}]);
          if (cell.disposition==="ignored" && !label(cell.reason,240)) return hold("ignored source cell needs an explicit reason",[{rowIndex,cellIndex}]);
          if (cell.disposition==="note") noteCount++;
          if (cell.disposition==="held") heldCount++;
          if (cell.disposition==="ignored") ignoredCount++;
        }
        cells.push(clone(cell));
      }
      if (row.disposition==="mapped" && !cells.some(cell=>cell.disposition==="mapped")) {
        return hold("mapped source row has no mapped cells",[{rowIndex}]);
      }
      if (row.disposition==="held" && !label(row.reason,240)) return hold("held source row needs a review reason",[{rowIndex}]);
      normalizedRows.push({
        id:row.id,kind:row.kind,locator:clone(row.locator),
        disposition:row.disposition,reason:row.reason??null,
        cells,notes:row.notes===undefined?[]:clone(row.notes)
      });
    }
    const ir={
      schema:"bfit-workout-source-ir-v1",
      source:{
        kind:source.kind,fileName:source.fileName,sha256:source.sha256.toLowerCase(),
        importedAt:source.importedAt,extractor:source.extractor,sizeBytes:source.sizeBytes
      },
      rows:normalizedRows,
      accounting:{rows:normalizedRows.length,cells:cellCount,mapped:mappedCount,notes:noteCount,held:heldCount,ignored:ignoredCount},
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
    return {status:heldCount||normalizedRows.some(row=>row.disposition==="held")?"REVIEW_REQUIRED":"READY_FOR_REVIEW",
      ir,authority:"none",saveAuthorized:false,executionAuthorized:false};
  } catch (error) {
    return hold("invalid workout source IR",[{message:String(error?.message??error)}]);
  }
}


const rawString = value => value===null || value===undefined ? "" :
  typeof value==="string" ? value : typeof value==="number" || typeof value==="boolean" ? String(value) : "";
// Converts the browser XLSX reader's native worksheet object directly to source IR rows.
// No CSV serialization, positional record matching, or inferred field mappings.
export function xlsxWorksheetToSourceRows(sheet, {fieldByHeader={},headerRow:requestedHeaderRow}={}) {
  if (!object(sheet) || typeof sheet.name!=="string" || !Array.isArray(sheet.rows) || sheet.hidden ||
      !object(fieldByHeader) || Array.isArray(fieldByHeader)) {
    return hold("XLSX worksheet is missing, hidden, or invalid");
  }
  // Horizontal merged data cells intentionally share one value across every covered
  // column (for example, a prescription merged across Monday/Wednesday/Friday).
  // Vertical merges remain held because their row/session meaning is ambiguous.
  const mergedRanges=sheet.mergedRanges??[];
  if(!Array.isArray(mergedRanges)||mergedRanges.length>5000)
    return hold("XLSX merged-range inventory is invalid");
  const parseAddress=address=>{
    const match=/^([A-Z]{1,3})([1-9]\d*)$/.exec(address??"");
    if(!match)return null;
    let column=0;
    for(const ch of match[1])column=column*26+ch.charCodeAt(0)-64;
    const row=Number(match[2]);
    return Number.isSafeInteger(row)&&column<=16384?{row,column}:null;
  };
  const columnLabel=number=>{
    let value=number,result="";
    while(value>0){const remainder=(value-1)%26;result=String.fromCharCode(65+remainder)+result;value=Math.floor((value-1)/26);}
    return result;
  };
  const mergeByRow=new Map(),mergeCoordinates=new Set();
  for(const range of mergedRanges){
    if(typeof range!=="string")return hold("XLSX merged range is invalid");
    const parts=range.split(":");
    const start=parseAddress(parts[0]),end=parseAddress(parts[1]??parts[0]);
    if(!start||!end||start.row!==end.row||end.column<start.column)
      return hold("vertical or malformed XLSX merged ranges require explicit structural review",[{range}]);
    if(end.column-start.column>63)return hold("XLSX merged range exceeds the per-row source-cell limit",[{range}]);
    const rowMerges=mergeByRow.get(start.row)??[];
    rowMerges.push({range,start,end});
    mergeByRow.set(start.row,rowMerges);
    for(let column=start.column;column<=end.column;column++){
      const coordinate=start.row+":"+column;
      if(mergeCoordinates.has(coordinate))return hold("overlapping XLSX merged ranges are ambiguous",[{range}]);
      mergeCoordinates.add(coordinate);
    }
  }
  const candidates=sheet.rows.filter(row=>row&&!row.hidden&&Array.isArray(row.cells)&&
    row.cells.some(cell=>Object.hasOwn(fieldByHeader,String(cell.value??"").trim().toLowerCase())));
  let headerRow;
  if (requestedHeaderRow!==undefined) {
    if(!Number.isSafeInteger(requestedHeaderRow)||requestedHeaderRow<1) return hold("explicit XLSX header row is invalid");
    headerRow=sheet.rows.find(row=>row.row===requestedHeaderRow);
    const hasHeaderContent=headerRow&&Array.isArray(headerRow.cells)&&
      headerRow.cells.some(cell=>rawString(cell.value).trim()||(cell.formula!==null&&cell.formula!==undefined));
    if(!headerRow||headerRow.hidden||!hasHeaderContent) return hold("explicit XLSX header row is hidden, empty, or unavailable");
  } else {
    if(candidates.length!==1) return hold("XLSX header row is ambiguous; choose one explicitly");
    headerRow=candidates[0];
  }
  const headerByColumn=new Map();
  for(const cell of headerRow.cells) {
    const header=rawString(cell.value).trim();
    if(header)headerByColumn.set(cell.column,header);
  }
  const hiddenColumns=sheet.hiddenColumns??[];
  if(!Array.isArray(hiddenColumns)||hiddenColumns.some(range=>!Number.isSafeInteger(range.min)||!Number.isSafeInteger(range.max)||range.min<1||range.max<range.min))
    return hold("XLSX hidden-column inventory is invalid");
  const isHiddenColumn=column=>hiddenColumns.some(range=>column>=range.min&&column<=range.max);
  const rawTypeFor=cell=>cell.formula!==null?"formula":cell.rawType==="n"?"number":
    cell.rawType==="b"?"boolean":cell.rawType==="e"?"error":
    cell.value===null||cell.value===""?"blank":"string";
  const sourceCellsFor=(sourceRow,mode)=>{
    const cells=[];
    let rowCells=sourceRow.cells;
    if(mode==="data"&&(mergeByRow.get(sourceRow.row)?.length??0)){
      rowCells=sourceRow.cells.map(cell=>({...cell}));
      for(const merge of mergeByRow.get(sourceRow.row)){
        const anchor=rowCells.find(cell=>cell.column===merge.start.column);
        if(!anchor)return null;
        anchor.mergedRange=merge.range;
        for(let column=merge.start.column+1;column<=merge.end.column;column++){
          const existing=rowCells.find(cell=>cell.column===column);
          if(existing&&(existing.formula!==null&&existing.formula!==undefined||
            existing.value!==null&&existing.value!==undefined&&existing.value!==""))
            return null;
          const address=columnLabel(column)+sourceRow.row;
          const derived={
            ...anchor,address,row:sourceRow.row,column,
            // Keep a distinct derived identity and the original anchor as provenance.
            mergedFrom:anchor.address,mergedRange:merge.range
          };
          if(existing)rowCells[rowCells.indexOf(existing)]=derived;
          else rowCells.push(derived);
        }
      }
      rowCells.sort((a,b)=>a.column-b.column);
    }
    for(const cell of rowCells) {
      const header=mode==="header"?"Column heading":headerByColumn.get(cell.column)??"";
      const field=mode==="data"?fieldByHeader[header.toLowerCase()]:null;
      const populated=cell.rawValue!==null&&cell.rawValue!==""||cell.value!==null&&cell.value!=="";
      const formula=cell.formula!==null,raw=formula?rawString(cell.formula):rawString(cell.value??cell.rawValue);
      const common={id:sheet.name+":r"+sourceRow.row+":c"+cell.column,
        locator:{sheet:sheet.name,row:sourceRow.row,column:cell.column,address:cell.address},
        header,raw,rawType:rawTypeFor(cell),
        ...(cell.mergedRange?{mergedRange:cell.mergedRange}:{}),
        ...(cell.mergedFrom?{mergedFrom:cell.mergedFrom}:{}),
        ...(formula?{formula:raw,formulaCachedValue:rawString(cell.rawValue)}:{})};
      if(!populated&&!formula) cells.push({...common,disposition:"note"});
      else if(sourceRow.hidden) cells.push({...common,disposition:"held",reason:"Hidden source row requires an explicit include or exclude decision"});
      else if(isHiddenColumn(cell.column)) cells.push({...common,disposition:"held",reason:"Hidden source column requires an explicit include or exclude decision"});
      else if(mode==="header"&&!formula&&cell.rawType!=="e") cells.push({...common,disposition:"note",reason:"Recognized worksheet header retained as source context"});
      else if(formula||cell.rawType==="e") cells.push({...common,disposition:"held",reason:"Formula or spreadsheet error requires explicit review"});
      else if(mode==="data"&&field) cells.push({...common,disposition:"mapped",field,value:cell.value});
      else cells.push({...common,disposition:"held",reason:mode==="header"?"Formula or error in header requires review":"Populated source content needs an explicit field mapping or note decision"});
    }
    if(!cells.length) cells.push({
      id:sheet.name+":r"+sourceRow.row+":empty",
      locator:{sheet:sheet.name,row:sourceRow.row},header:"",raw:"",rawType:"blank",
      disposition:sourceRow.hidden?"held":"note",
      ...(sourceRow.hidden?{reason:"Hidden source row requires an explicit include or exclude decision"}:{})
    });
    return cells;
  };
  const rowByNumber=new Map(sheet.rows.map(row=>[row.row,row]));
  const lastRow=Math.max(...sheet.rows.map(row=>row.row));
  if(!Number.isSafeInteger(lastRow)||lastRow<1||lastRow>5000) return hold("XLSX source row range exceeds the bounded IR limit");
  const orderedRows=Array.from({length:lastRow},(_,index)=>rowByNumber.get(index+1)??{row:index+1,hidden:false,cells:[]});
  const rows=[];
  for(const sourceRow of orderedRows) {
    const mode=sourceRow.row<headerRow.row?"preamble":sourceRow.row===headerRow.row?"header":"data";
    const cells=sourceCellsFor(sourceRow,mode);
    if(!cells)return hold("XLSX merged source cells are missing an anchor or conflict with populated cells",[{row:sourceRow.row}]);
    const held=cells.some(cell=>cell.disposition==="held");
    const mapped=cells.some(cell=>cell.disposition==="mapped");
    rows.push({
      id:sheet.name+":r"+sourceRow.row,kind:"row",
      locator:{sheet:sheet.name,row:sourceRow.row},
      disposition:held?"held":mapped?"mapped":"note",
      ...(held?{reason:"One or more source cells require explicit review"}:{}),
      cells
    });
  }
  return rows.length?{status:"READY",rows,headerRow:headerRow.row,authority:"none"}:
    hold("XLSX worksheet contains no source rows");
}

const docxCellRawType = "string";
// Converts native DOCX blocks directly into the same source-row inventory.
// Paragraphs, table rows, and individual cell coordinates remain distinct.
export function docxBlocksToSourceRows(document, {fieldByHeader={},headerRowByBlock={}}={}) {
  if(!object(document)||document.sourceKind!=="docx"||!Array.isArray(document.blocks)||document.blocks.length>10000||
    !object(fieldByHeader)||Array.isArray(fieldByHeader)||!object(headerRowByBlock)||Array.isArray(headerRowByBlock)) {
    return hold("DOCX block inventory or explicit header mapping is missing or invalid");
  }
  const output=[];
  for(const block of document.blocks) {
    if(block.kind==="paragraph") {
      const p=block.paragraph;
      if(!p||typeof p.text!=="string") return hold("DOCX paragraph structure is invalid");
      output.push({
        id:"block:"+block.order+":paragraph:"+p.index,kind:"paragraph",
        locator:{sourceBlock:block.order,paragraph:p.index},
        disposition:p.text.trim()?"held":"note",
        ...(p.text.trim()?{reason:"Paragraph content requires explicit classification as instruction, note, heading, or workout field"}:{}),
        cells:[{
          id:"block:"+block.order+":paragraph:"+p.index+":text",
          locator:{sourceBlock:block.order,paragraph:p.index},header:p.style??"Paragraph",
          raw:p.text,rawType:docxCellRawType,
          ...(p.text.trim()?{disposition:"held",reason:"Unclassified DOCX paragraph"}:{disposition:"note"})
        }]
      });
      continue;
    }
    if(block.kind!=="table"||!Array.isArray(block.table?.rows)) {
      const raw=String(block.text??block.localName??"");
      output.push({
        id:"block:"+block.order+":unclassified",kind:"block",
        locator:{sourceBlock:block.order},disposition:"held",
        reason:"Unclassified DOCX source block",
        cells:[{id:"block:"+block.order+":raw",locator:{sourceBlock:block.order},
          header:"Unclassified block",raw,rawType:docxCellRawType,disposition:"held",
          reason:"Source block type requires explicit review"}]
      });
      continue;
    }
    const tableRows=block.table.rows;
    const hasExplicitHeader=Object.hasOwn(headerRowByBlock,String(block.order))||
      Object.hasOwn(headerRowByBlock,block.order);
    if(!hasExplicitHeader)
      return hold("choose a DOCX header row explicitly for every table before mapping",{block:block.order});
    const requested=headerRowByBlock[String(block.order)]??headerRowByBlock[block.order];
    if(!Number.isSafeInteger(requested)||requested<1||requested>tableRows.length)
      return hold("explicit DOCX table header row is outside the source table",{block:block.order,headerRow:requested});
    const headers=(tableRows[requested-1]?.cells??[]).map(cell=>String(cell.text??"").trim());
    for(let ri=0;ri<tableRows.length;ri++) {
      const sourceRow=tableRows[ri],cells=[];
      for(let ci=0;ci<sourceRow.cells.length;ci++) {
        const cell=sourceRow.cells[ci],header=headers[ci]??"";
        const raw=String(cell.text??"");
        const isHeader=ri+1===requested,isPreamble=ri+1<requested;
        const field=!isHeader&&!isPreamble?fieldByHeader[header.toLowerCase()]:null;
        const locator={sourceBlock:block.order,tableRow:ri+1,column:ci+1};
        const complex=cell.hasNestedTable===true||cell.verticalMerge!==null&&cell.verticalMerge!==undefined||Number(cell.gridSpan??1)!==1;
        const common={id:"block:"+block.order+":row:"+String(ri+1)+":cell:"+String(ci+1),
          locator,header:isHeader?"Column heading":header||"Unlabeled column",raw,rawType:docxCellRawType};
        if(!raw.trim()) cells.push({...common,disposition:"note"});
        else if(complex) cells.push({...common,disposition:"held",reason:"Merged or nested DOCX table cell requires review"});
        else if(isHeader) cells.push({...common,disposition:"note",reason:"Selected DOCX header retained as source context"});
        else if(isPreamble) cells.push({...common,disposition:"held",reason:"DOCX table preamble needs explicit note or ignore classification"});
        else if(field) cells.push({...common,disposition:"mapped",field,value:raw});
        else cells.push({...common,disposition:"held",reason:"Populated DOCX cell has no explicit field mapping"});
      }
      if(!cells.length) cells.push({
        id:"block:"+block.order+":row:"+String(ri+1)+":empty",
        locator:{sourceBlock:block.order,tableRow:ri+1},header:"",raw:"",rawType:"blank",disposition:"note"
      });
      const held=cells.some(cell=>cell.disposition==="held");
      const mapped=cells.some(cell=>cell.disposition==="mapped");
      output.push({
        id:"block:"+block.order+":row:"+String(ri+1),kind:"row",
        locator:{sourceBlock:block.order,tableRow:ri+1},
        disposition:held?"held":mapped?"mapped":"note",
        ...(held?{reason:"One or more DOCX table cells require explicit mapping or review"}:{}),
        cells
      });
    }
  }
  return output.length?{status:"READY",rows:output,authority:"none"}:
    hold("DOCX document contains no source blocks");
}

// Applies explicit user review decisions to every held source cell. Original raw values,
// IDs and locators remain unchanged; this still grants no save or execution authority.
export function resolveWorkoutSourceIRReview(ir, decisions) {
  try {
    validateWorkoutSourceIR(ir);
    if (!object(decisions) || Array.isArray(decisions)) return hold("explicit source-cell decisions are required");
    const heldCells=ir.rows.flatMap(row=>row.cells.filter(cell=>cell.disposition==="held").map(cell=>cell.id));
    const decisionIds=Object.keys(decisions);
    if (decisionIds.length!==heldCells.length || decisionIds.some(id=>!heldCells.includes(id))) {
      return hold("review decisions must cover every held source cell exactly once");
    }
    const rows=ir.rows.map(row=>{
      const cells=row.cells.map(cell=>{
        if(cell.disposition!=="held") return clone(cell);
        const decision=decisions[cell.id];
        if(!object(decision)||!["mapped","note","ignored","held"].includes(decision.disposition))
          throw new Error("each held cell needs an explicit mapped/note/ignored/held decision");
        if(decision.disposition==="mapped") {
          if(!label(decision.field,120)||!Object.hasOwn(decision,"value")||
            !typedValue(decision.value))
            throw new Error("mapped review decisions need a field and typed value");
          return {...cell,disposition:"mapped",field:decision.field,value:clone(decision.value),reason:undefined};
        }
        if(!label(decision.reason,240)) throw new Error("note, ignored and held decisions need a reason");
        return {...cell,disposition:decision.disposition,reason:decision.reason,field:undefined,value:undefined};
      });
      const hasHeld=cells.some(cell=>cell.disposition==="held");
      const hasMapped=cells.some(cell=>cell.disposition==="mapped");
      const hasNote=cells.some(cell=>cell.disposition==="note");
      const disposition=hasHeld?"held":hasMapped?"mapped":hasNote?"note":"ignored";
      return {...row,disposition,reason:hasHeld?"One or more source cells remain held for review":null,cells};
    });
    const rebuilt=createWorkoutSourceIR({source:ir.source,rows});
    if(!rebuilt.ir) return hold("resolved source review failed canonical validation",rebuilt.details??[]);
    return {...rebuilt,status:rebuilt.status,authority:"none",saveAuthorized:false,executionAuthorized:false};
  } catch(error) {
    return hold("invalid explicit source review decisions",[{message:String(error?.message??error)}]);
  }
}

// Revises an explicit subset of source cells, including cells that were already
// mapped. This supports correcting a wrong header mapping without rebuilding or
// discarding the source inventory. Every changed cell is addressed by stable ID.
export function reviseWorkoutSourceIRCells(ir, decisions) {
  try {
    validateWorkoutSourceIR(ir);
    if(!object(decisions)||Array.isArray(decisions)||Object.keys(decisions).length<1)
      return hold("explicit source-cell revision decisions are required");
    const byId=new Map(ir.rows.flatMap(row=>row.cells.map(cell=>[cell.id,cell])));
    const ids=Object.keys(decisions);
    if(ids.some(id=>!byId.has(id))) return hold("source-cell revision references an unknown cell ID");
    const revise=(cell,decision)=>{
      if(!object(decision)||!["mapped","note","ignored","held"].includes(decision.disposition))
        throw new Error("each revised source cell needs an explicit mapped/note/ignored/held decision");
      if(decision.disposition==="mapped") {
        if(!label(decision.field,120)||!Object.hasOwn(decision,"value")||
          !typedValue(decision.value))
          throw new Error("mapped cell revisions need a field and typed value");
        return {...clone(cell),disposition:"mapped",field:decision.field,value:clone(decision.value),reason:undefined};
      }
      if(!label(decision.reason,240)) throw new Error("note, ignored and held revisions need a reason");
      return {...clone(cell),disposition:decision.disposition,reason:decision.reason,field:undefined,value:undefined};
    };
    const rows=ir.rows.map(row=>{
      const cells=row.cells.map(cell=>Object.hasOwn(decisions,cell.id)?revise(cell,decisions[cell.id]):clone(cell));
      const hasHeld=cells.some(cell=>cell.disposition==="held");
      const hasMapped=cells.some(cell=>cell.disposition==="mapped");
      const hasNote=cells.some(cell=>cell.disposition==="note");
      return {...clone(row),disposition:hasHeld?"held":hasMapped?"mapped":hasNote?"note":"ignored",
        reason:hasHeld?"One or more source cells remain held for review":null,cells};
    });
    const rebuilt=createWorkoutSourceIR({source:ir.source,rows});
    if(!rebuilt.ir) return hold("revised source cells failed canonical validation",rebuilt.details??[]);
    return {...rebuilt,authority:"none",saveAuthorized:false,executionAuthorized:false};
  } catch(error) {
    return hold("invalid source-cell revision decisions",[{message:String(error?.message??error)}]);
  }
}

// Explicitly classify an entire source row as ignored, including cells that were
// previously mapped by a header rule. Raw values and locators remain unchanged.
export function ignoreWorkoutSourceIRRow(ir, rowId, reason) {
  try {
    validateWorkoutSourceIR(ir);
    if (!label(rowId,180) || !label(reason,240)) return hold("an exact source row ID and explicit ignore reason are required");
    if (!ir.rows.some(row=>row.id===rowId)) return hold("the source row to ignore does not exist");
    const rows=ir.rows.map(row=>row.id!==rowId?clone(row):({
      ...clone(row),
      disposition:"ignored",
      reason,
      cells:row.cells.map(cell=>({
        ...clone(cell),
        disposition:"ignored",
        reason,
        field:undefined,
        value:undefined
      }))
    }));
    const rebuilt=createWorkoutSourceIR({source:ir.source,rows});
    if (!rebuilt.ir) return hold("ignored source row failed canonical validation",rebuilt.details??[]);
    return {...rebuilt,authority:"none",saveAuthorized:false,executionAuthorized:false};
  } catch(error) {
    return hold("source row could not be explicitly ignored",[{message:String(error?.message??error)}]);
  }
}

export function validateWorkoutSourceIR(ir) {
  if (!object(ir) || ir.schema!=="bfit-workout-source-ir-v1" || ir.authority!=="none" ||
      ir.saveAuthorized!==false || ir.executionAuthorized!==false ||
      !object(ir.source) || !Array.isArray(ir.rows) || !object(ir.accounting)) {
    throw new Error("invalid or authority-bearing workout source IR");
  }
  const rebuilt=createWorkoutSourceIR({source:ir.source,rows:ir.rows});
  if (!rebuilt.ir || JSON.stringify(rebuilt.ir)!==JSON.stringify(ir)) {
    throw new Error("workout source IR failed canonical validation");
  }
  return ir;
}

function runTests() {
  const results=[];
  const test=(name,fn)=>{try{if(!fn())throw new Error("assertion failed");results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:String(error)});}};
  const source={kind:"xlsx",fileName:"coach-plan.xlsx",sha256:"a".repeat(64),importedAt:"2026-12-16T10:00:00.000Z",extractor:"bfit-xlsx-reader-v1",sizeBytes:4096};
  const row=(id,rowNumber,exercise)=>({
    id,kind:"row",locator:{sheet:"Week 1",row:rowNumber},disposition:"mapped",
    cells:[
      {id:id+":exercise",locator:{sheet:"Week 1",row:rowNumber,column:1,address:"A"+rowNumber},header:"Exercise",raw:exercise,rawType:"string",disposition:"mapped",field:"movement.name",value:exercise},
      {id:id+":sets",locator:{sheet:"Week 1",row:rowNumber,column:2,address:"B"+rowNumber},header:"Sets",raw:"4",rawType:"number",disposition:"mapped",field:"prescription.sets",value:4}
    ]
  });
  const base=[
    row("row-2",2,"Bench Press"),
    {id:"row-3",kind:"row",locator:{sheet:"Week 1",row:3},disposition:"held",reason:"Comment-only source row needs coach review",cells:[
      {id:"row-3:comment",locator:{sheet:"Week 1",row:3,column:17,address:"Q3"},header:"Coach comment",raw:"STOP if knee pain",rawType:"string",disposition:"held",reason:"Unmapped coach instruction"}
    ]},
    row("row-4",4,"Deadlift")
  ];
  test("preserves comment-only rows between exercises without shifting source identity",()=>{
    const result=createWorkoutSourceIR({source,rows:base});
    return result.status==="REVIEW_REQUIRED"&&result.ir.rows[0].id==="row-2"&&result.ir.rows[1].id==="row-3"&&
      result.ir.rows[2].id==="row-4"&&result.ir.rows[2].cells[0].value==="Deadlift"&&result.ir.accounting.held===1;
  });
  test("retains every raw cell, locator and original unit text",()=>{
    const rows=[{...row("r2",2,"Flying sprint"),cells:[
      ...row("r2",2,"Flying sprint").cells,
      {id:"r2:distance",locator:{sheet:"Week 1",row:2,column:3,address:"C2"},header:"Distance",raw:"30 m",rawType:"string",disposition:"held",reason:"Distance unit mapping needs explicit review"}
    ]}];
    const result=createWorkoutSourceIR({source,rows});
    return result.ir.rows[0].cells[2].raw==="30 m"&&result.ir.rows[0].cells[2].locator.address==="C2";
  });
  test("requires explicit accounting for unknown populated cells",()=>{
    const rows=[{...row("r2",2,"Squat"),cells:[...row("r2",2,"Squat").cells,
      {id:"r2:unknown",locator:{sheet:"Week 1",row:2,column:9,address:"I2"},header:"Coach code",raw:"X9",rawType:"string",disposition:"held",reason:"Unknown column"}]}];
    return createWorkoutSourceIR({source,rows}).ir.accounting.held===1;
  });
  test("rejects malformed row notes instead of silently dropping them",()=>{
    const invalid=row("r2",2,"Squat");invalid.notes="coach note";
    return createWorkoutSourceIR({source,rows:[invalid]}).status==="HOLD";
  });
  test("preserves valid row notes exactly",()=>{
    const noted=row("r2",2,"Squat");noted.notes=["Coach: stop before pain","Keep sprint intent high"];
    const result=createWorkoutSourceIR({source,rows:[noted]});
    return result.ir.rows[0].notes.join("|")===noted.notes.join("|");
  });
  test("requires explicit reason for held source rows",()=>{
    const held=row("r2",2,"Squat");held.disposition="held";held.reason="";
    return createWorkoutSourceIR({source,rows:[held]}).status==="HOLD";
  });
  test("rejects duplicate source row identities",()=>{
    const duplicate=[row("same",2,"Squat"),row("same",3,"Deadlift")];
    return createWorkoutSourceIR({source,rows:duplicate}).status==="HOLD";
  });
  test("rejects duplicate source cell identities",()=>{
    const duplicate=row("r2",2,"Squat");duplicate.cells[1].id=duplicate.cells[0].id;
    return createWorkoutSourceIR({source,rows:[duplicate]}).status==="HOLD";
  });
  test("requires a reason when source content is held or ignored",()=>{
    const invalid=row("r2",2,"Squat");invalid.cells[1].disposition="ignored";
    return createWorkoutSourceIR({source,rows:[invalid]}).status==="HOLD";
  });
  test("refuses implicit source unit conversion",()=>{
    const rows=[{...row("r2",2,"Sprint"),cells:[
      ...row("r2",2,"Sprint").cells,
      {id:"r2:distance",locator:{sheet:"Week 1",row:2,column:3,address:"C2"},header:"Distance",raw:"30 yd",rawType:"string",disposition:"held",reason:"Do not convert without explicit mapping"}
    ]}];
    const result=createWorkoutSourceIR({source,rows});
    return result.ir.rows[0].cells[2].raw==="30 yd"&&result.ir.accounting.held===1;
  });
  test("validates canonical round-trip and has no save or execution authority",()=>{
    const result=createWorkoutSourceIR({source,rows:base});
    return validateWorkoutSourceIR(result.ir)===result.ir&&result.ir.authority==="none"&&
      result.ir.saveAuthorized===false&&result.ir.executionAuthorized===false;
  });

  test("accepts an explicitly selected XLSX header row before any field mapping exists",()=>{
    const sheet={name:"Week 1",hidden:false,hiddenColumns:[],mergedRanges:[],rows:[
      {row:1,hidden:false,cells:[
        {address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null},
        {address:"B1",row:1,column:2,value:"Sets",rawValue:"Sets",rawType:"s",formula:null}
      ]},
      {row:2,hidden:false,cells:[
        {address:"A2",row:2,column:1,value:"Front squat",rawValue:"Front squat",rawType:"s",formula:null},
        {address:"B2",row:2,column:2,value:4,rawValue:4,rawType:"n",formula:null}
      ]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{headerRow:1,fieldByHeader:{}});
    return result.status==="READY"&&result.headerRow===1&&
      result.rows[0].cells.every(cell=>cell.disposition==="note")&&
      result.rows[1].cells.every(cell=>cell.disposition==="held")&&
      result.rows[1].cells[0].header==="Exercise"&&result.rows[1].cells[0].raw==="Front squat";
  });
  test("XLSX native worksheet adapter preserves blank and comment-only rows without CSV round-trip",()=>{
    const sheet={name:"Week 1",hidden:false,rows:[
      {row:1,cells:[{address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null},
        {address:"B1",row:1,column:2,value:"Sets",rawValue:"Sets",rawType:"s",formula:null}]},
      {row:2,cells:[{address:"A2",row:2,column:1,value:"Bench Press",rawValue:"Bench Press",rawType:"s",formula:null},
        {address:"B2",row:2,column:2,value:4,rawValue:"4",rawType:"n",formula:null}]},
      {row:3,cells:[{address:"Q3",row:3,column:17,value:"STOP if knee pain",rawValue:"STOP if knee pain",rawType:"inlineStr",formula:null}]},
      {row:4,cells:[{address:"A4",row:4,column:1,value:"Deadlift",rawValue:"Deadlift",rawType:"s",formula:null},
        {address:"B4",row:4,column:2,value:3,rawValue:"3",rawType:"n",formula:null}]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name",sets:"prescription.sets"}});
    return result.status==="READY"&&result.rows.length===4&&result.rows[0].locator.row===1&&
      result.rows[0].disposition==="note"&&result.rows[0].cells[0].raw==="Exercise"&&
      result.rows[1].locator.row===2&&result.rows[2].locator.row===3&&result.rows[2].disposition==="held"&&
      result.rows[3].locator.row===4&&result.rows[3].cells[0].raw==="Deadlift";
  });
  test("XLSX native adapter retains pre-header title and note rows for explicit review",()=>{
    const sheet={name:"Plan",hidden:false,rows:[
      {row:1,cells:[{address:"A1",row:1,column:1,value:"SPRING TRAINING",rawValue:"SPRING TRAINING",rawType:"inlineStr",formula:null}]},
      {row:2,cells:[{address:"A2",row:2,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null}]},
      {row:3,cells:[{address:"A3",row:3,column:1,value:"Squat",rawValue:"Squat",rawType:"s",formula:null}]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name"}});
    return result.status==="READY"&&result.rows.length===3&&result.rows[0].disposition==="held"&&
      result.rows[0].cells[0].raw==="SPRING TRAINING"&&result.rows[1].disposition==="note"&&
      result.rows[2].cells[0].value==="Squat";
  });
  test("XLSX native adapter refuses ambiguous header rows unless one is explicitly selected",()=>{
    const sheet={name:"Plan",hidden:false,rows:[
      {row:1,cells:[{address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null}]},
      {row:2,cells:[{address:"A2",row:2,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null}]},
      {row:3,cells:[{address:"A3",row:3,column:1,value:"Squat",rawValue:"Squat",rawType:"s",formula:null}]}
    ]};
    return xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name"}}).status==="HOLD"&&
      xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name"},headerRow:2}).status==="READY";
  });
  test("XLSX native adapter holds hidden rows and hidden-column content",()=>{
    const sheet={name:"Plan",hidden:false,hiddenColumns:[{min:2,max:2}],rows:[
      {row:1,cells:[{address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null},
        {address:"B1",row:1,column:2,value:"Coach note",rawValue:"Coach note",rawType:"s",formula:null}]},
      {row:2,hidden:true,cells:[{address:"A2",row:2,column:1,value:"Squat",rawValue:"Squat",rawType:"s",formula:null}]},
      {row:3,cells:[{address:"A3",row:3,column:1,value:"Deadlift",rawValue:"Deadlift",rawType:"s",formula:null},
        {address:"B3",row:3,column:2,value:"Avoid pain",rawValue:"Avoid pain",rawType:"s",formula:null}]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name"}});
    return result.status==="READY"&&result.rows[1].disposition==="held"&&
      result.rows[1].cells[0].disposition==="held"&&result.rows[2].cells[1].disposition==="held";
  });
  test("XLSX native adapter synthesizes missing blank row coordinates between source rows",()=>{
    const sheet={name:"Plan",hidden:false,rows:[
      {row:1,cells:[{address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null}]},
      {row:2,cells:[{address:"A2",row:2,column:1,value:"Squat",rawValue:"Squat",rawType:"s",formula:null}]},
      {row:4,cells:[{address:"A4",row:4,column:1,value:"Deadlift",rawValue:"Deadlift",rawType:"s",formula:null}]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name"}});
    return result.status==="READY"&&result.rows.length===4&&result.rows[2].locator.row===3&&
      result.rows[2].disposition==="note"&&result.rows[3].locator.row===4&&
      result.rows[3].cells[0].value==="Deadlift";
  });
  test("XLSX native adapter holds formula cells and unmapped populated columns",()=>{
    const sheet={name:"Week 1",hidden:false,rows:[
      {row:1,cells:[{address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null}]},
      {row:2,cells:[{address:"A2",row:2,column:1,value:"Sprint",rawValue:"Sprint",rawType:"s",formula:null},
        {address:"B2",row:2,column:2,value:30,rawValue:"30",rawType:"n",formula:"A1"}]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name"}});
    return result.rows[1].disposition==="held"&&result.rows[1].cells[1].rawType==="formula"&&
      result.rows[1].cells[1].raw==="A1"&&result.rows[1].cells[1].formulaCachedValue==="30";
  });

  test("XLSX horizontal merged prescription is carried into every covered weekday column",()=>{
    const sheet={name:"Strength",hidden:false,hiddenColumns:[],mergedRanges:["B2:D2"],rows:[
      {row:1,cells:[
        {address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null},
        {address:"B1",row:1,column:2,value:"Monday",rawValue:"Monday",rawType:"s",formula:null},
        {address:"C1",row:1,column:3,value:"Wednesday",rawValue:"Wednesday",rawType:"s",formula:null},
        {address:"D1",row:1,column:4,value:"Friday",rawValue:"Friday",rawType:"s",formula:null}
      ]},
      {row:2,cells:[
        {address:"A2",row:2,column:1,value:"Rack Deadlift",rawValue:"Rack Deadlift",rawType:"s",formula:null},
        {address:"B2",row:2,column:2,value:"3x5 @ 245lb",rawValue:"3x5 @ 245lb",rawType:"s",formula:null}
      ]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{
      exercise:"movement.name",monday:"prescription.monday",wednesday:"prescription.wednesday",friday:"prescription.friday"
    }});
    const cells=result.rows?.[1]?.cells??[];
    const monday=cells.find(cell=>cell.locator.address==="B2");
    const wednesday=cells.find(cell=>cell.locator.address==="C2");
    const friday=cells.find(cell=>cell.locator.address==="D2");
    return result.status==="READY"&&monday?.value==="3x5 @ 245lb"&&
      wednesday?.value===monday.value&&friday?.value===monday.value&&
      wednesday.field==="prescription.wednesday"&&friday.field==="prescription.friday"&&
      wednesday.mergedFrom==="B2"&&friday.mergedRange==="B2:D2";
  });
  test("XLSX unmerged blank weekday cells stay blank and are never filled from adjacent cells",()=>{
    const sheet={name:"Strength",hidden:false,hiddenColumns:[],mergedRanges:[],rows:[
      {row:1,cells:[
        {address:"A1",row:1,column:1,value:"Monday",rawValue:"Monday",rawType:"s",formula:null},
        {address:"B1",row:1,column:2,value:"Wednesday",rawValue:"Wednesday",rawType:"s",formula:null},
        {address:"C1",row:1,column:3,value:"Friday",rawValue:"Friday",rawType:"s",formula:null}
      ]},
      {row:2,cells:[
        {address:"A2",row:2,column:1,value:"Squat 3x5",rawValue:"Squat 3x5",rawType:"s",formula:null},
        {address:"B2",row:2,column:2,value:"",rawValue:"",rawType:"s",formula:null}
      ]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{
      monday:"prescription.monday",wednesday:"prescription.wednesday",friday:"prescription.friday"
    }});
    const cells=result.rows?.[1]?.cells??[];
    return result.status==="READY"&&cells.find(cell=>cell.locator.address==="A2")?.value==="Squat 3x5"&&
      cells.find(cell=>cell.locator.address==="B2")?.disposition==="note"&&
      !cells.some(cell=>cell.locator.address==="C2"&&cell.disposition==="mapped");
  });
  test("XLSX merged weekday values do not overwrite a separate day-specific prescription",()=>{
    const sheet={name:"Strength",hidden:false,hiddenColumns:[],mergedRanges:["B2:C2"],rows:[
      {row:1,cells:[
        {address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null},
        {address:"B1",row:1,column:2,value:"Monday",rawValue:"Monday",rawType:"s",formula:null},
        {address:"C1",row:1,column:3,value:"Wednesday",rawValue:"Wednesday",rawType:"s",formula:null},
        {address:"D1",row:1,column:4,value:"Friday",rawValue:"Friday",rawType:"s",formula:null}
      ]},
      {row:2,cells:[
        {address:"A2",row:2,column:1,value:"Front Squat",rawValue:"Front Squat",rawType:"s",formula:null},
        {address:"B2",row:2,column:2,value:"3x5 @ 185lb",rawValue:"3x5 @ 185lb",rawType:"s",formula:null},
        {address:"D2",row:2,column:4,value:"3x5 @ 195lb",rawValue:"3x5 @ 195lb",rawType:"s",formula:null}
      ]}
    ]};
    const result=xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{
      exercise:"movement.name",monday:"prescription.monday",wednesday:"prescription.wednesday",friday:"prescription.friday"
    }});
    const cells=result.rows?.[1]?.cells??[];
    return result.status==="READY"&&cells.find(cell=>cell.locator.address==="B2")?.value==="3x5 @ 185lb"&&
      cells.find(cell=>cell.locator.address==="C2")?.value==="3x5 @ 185lb"&&
      cells.find(cell=>cell.locator.address==="D2")?.value==="3x5 @ 195lb";
  });
  test("XLSX vertical merged ranges remain held rather than guessing cross-row meaning",()=>{
    const sheet={name:"Strength",hidden:false,hiddenColumns:[],mergedRanges:["B2:B3"],rows:[
      {row:1,cells:[{address:"A1",row:1,column:1,value:"Exercise",rawValue:"Exercise",rawType:"s",formula:null}]},
      {row:2,cells:[{address:"A2",row:2,column:1,value:"Squat",rawValue:"Squat",rawType:"s",formula:null}]},
      {row:3,cells:[{address:"A3",row:3,column:1,value:"Deadlift",rawValue:"Deadlift",rawType:"s",formula:null}]}
    ]};
    return xlsxWorksheetToSourceRows(sheet,{fieldByHeader:{exercise:"movement.name"}}).status==="HOLD";
  });

  test("DOCX native block adapter preserves prose and table-row identity",()=>{
    const document={sourceKind:"docx",blocks:[
      {order:0,kind:"paragraph",paragraph:{index:0,text:"Rest 3 minutes between sprints",style:"Normal"}},
      {order:1,kind:"table",table:{rows:[
        {cells:[{text:"Exercise"},{text:"Distance"}]},
        {cells:[{text:"Flying Sprint"},{text:"30 m"}]},
        {cells:[{text:"",},{text:""}]}
      ]}}
    ]};
    const result=docxBlocksToSourceRows(document,{
      fieldByHeader:{exercise:"movement.name",distance:"prescription.distance"},
      headerRowByBlock:{"1":1}
    });
    return result.status==="READY"&&result.rows.length===4&&result.rows[0].kind==="paragraph"&&
      result.rows[1].locator.tableRow===1&&result.rows[2].cells[0].value==="Flying Sprint"&&
      result.rows[2].cells[1].value==="30 m"&&result.rows[3].disposition==="note";
  });
  test("DOCX adapter supports an explicitly selected header row after a title preamble",()=>{
    const document={sourceKind:"docx",blocks:[{order:4,kind:"table",table:{rows:[
      {cells:[{text:"WEEK 1 STRENGTH PLAN"}]},
      {cells:[{text:"Exercise"},{text:"Distance"}]},
      {cells:[{text:"Flying Sprint"},{text:"30 m"}]}
    ]}}]};
    const result=docxBlocksToSourceRows(document,{
      fieldByHeader:{exercise:"movement.name",distance:"prescription.distance"},
      headerRowByBlock:{"4":2}
    });
    return result.status==="READY"&&result.rows.length===3&&
      result.rows[0].disposition==="held"&&result.rows[0].cells[0].raw==="WEEK 1 STRENGTH PLAN"&&
      result.rows[1].disposition==="note"&&result.rows[2].cells[0].value==="Flying Sprint"&&
      result.rows[2].cells[1].value==="30 m";
  });
  test("DOCX adapter requires explicit header selection for every table",()=>{
    const document={sourceKind:"docx",blocks:[{order:1,kind:"table",table:{rows:[
      {cells:[{text:"Exercise"}]},{cells:[{text:"Back squat"}]}
    ]}}]};
    return docxBlocksToSourceRows(document,{fieldByHeader:{}}).status==="HOLD";
  });
  test("DOCX adapter rejects invalid explicit header row selection",()=>{
    const document={sourceKind:"docx",blocks:[{order:1,kind:"table",table:{rows:[{cells:[{text:"Exercise"}]}]}}]};
    return docxBlocksToSourceRows(document,{headerRowByBlock:{"1":2}}).status==="HOLD";
  });
  test("DOCX unclassified prose is retained as held source, not discarded",()=>{
    const result=docxBlocksToSourceRows({sourceKind:"docx",blocks:[
      {order:7,kind:"paragraph",paragraph:{index:2,text:"Coach: stop if mechanics deteriorate",style:"Normal"}}
    ]});
    return result.rows[0].disposition==="held"&&result.rows[0].cells[0].raw==="Coach: stop if mechanics deteriorate";
  });
  test("rejects invalid source hashes",()=>{
    return createWorkoutSourceIR({source:{...source,sha256:"not-a-hash"},rows:[row("r2",2,"Squat")]}).status==="HOLD";
  });
  test("explicit review mapping resolves held cells without changing raw provenance",()=>{
    const initial=createWorkoutSourceIR({source,rows:base});
    const resolved=resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"mapped",field:"notes.coachCue",value:"STOP if knee pain"}});
    const reviewed=resolved.ir?.rows[1];
    return resolved.status==="READY_FOR_REVIEW"&&reviewed.disposition==="mapped"&&
      reviewed.cells[0].raw==="STOP if knee pain"&&reviewed.cells[0].locator.address==="Q3"&&
      reviewed.cells[0].field==="notes.coachCue"&&resolved.ir.authority==="none";
  });
  test("explicit note and ignore decisions retain reasons and source content",()=>{
    const initial=createWorkoutSourceIR({source,rows:base});
    const noted=resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"note",reason:"Coach instruction retained as context"}});
    const ignored=resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"ignored",reason:"Coach confirmed this is obsolete"}});
    return noted.status==="READY_FOR_REVIEW"&&noted.ir.rows[1].cells[0].raw==="STOP if knee pain"&&
      noted.ir.rows[1].cells[0].reason==="Coach instruction retained as context"&&
      ignored.status==="READY_FOR_REVIEW"&&ignored.ir.accounting.ignored===1;
  });
  test("revises an existing mapped cell without losing its source identity or raw value",()=>{
    const initial=createWorkoutSourceIR({source,rows:[row("r2",2,"Squat")]});
    const cell=initial.ir.rows[0].cells[0];
    const revised=reviseWorkoutSourceIRCells(initial.ir,{[cell.id]:{
      disposition:"mapped",field:"movement.name",value:"Front squat"
    }});
    const result=revised.ir?.rows[0].cells[0];
    return revised.status==="READY_FOR_REVIEW"&&result.id===cell.id&&
      result.raw===cell.raw&&result.locator.address===cell.locator.address&&
      result.value==="Front squat"&&result.field==="movement.name"&&
      revised.saveAuthorized===false&&revised.executionAuthorized===false;
  });
  test("rejects source-cell revisions that reference unknown identities",()=>{
    const initial=createWorkoutSourceIR({source,rows:[row("r2",2,"Squat")]});
    return reviseWorkoutSourceIRCells(initial.ir,{"unknown-cell":{
      disposition:"ignored",reason:"Not part of this source"
    }}).status==="HOLD";
  });
  test("explicitly ignores an already-mapped row without losing its raw source cells",()=>{
    const initial=createWorkoutSourceIR({source,rows:[row("r2",2,"Squat")]});
    const ignored=ignoreWorkoutSourceIRRow(initial.ir,"r2","Coach confirmed this row is a heading");
    const sourceRow=ignored.ir?.rows[0];
    return ignored.status==="READY_FOR_REVIEW"&&sourceRow.disposition==="ignored"&&
      sourceRow.cells.every(cell=>cell.disposition==="ignored"&&cell.reason==="Coach confirmed this row is a heading")&&
      sourceRow.cells[0].raw==="Squat"&&sourceRow.cells[0].locator.address==="A2"&&
      ignored.ir.accounting.ignored===2&&ignored.saveAuthorized===false&&ignored.executionAuthorized===false;
  });
  test("requires exact held-cell decision coverage",()=>{
    const initial=createWorkoutSourceIR({source,rows:base});
    return resolveWorkoutSourceIRReview(initial.ir,{}).status==="HOLD"&&
      resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"note",reason:"Reviewed"},extra:{disposition:"note",reason:"Extra"}}).status==="HOLD";
  });
  test("keeps unresolved held cells held and blocks readiness",()=>{
    const initial=createWorkoutSourceIR({source,rows:base});
    const result=resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"held",reason:"Need coach confirmation"}});
    return result.status==="REVIEW_REQUIRED"&&result.ir.accounting.held===1&&result.saveAuthorized===false;
  });
  test("requires a reason for ignored or note decisions and a typed mapping for mapped decisions",()=>{
    const initial=createWorkoutSourceIR({source,rows:base});
    return resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"ignored"}}).status==="HOLD"&&
      resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"mapped",field:"notes.coachCue"}}).status==="HOLD";
  });
  test("review resolution does not mutate the original source IR",()=>{
    const initial=createWorkoutSourceIR({source,rows:base}),before=JSON.stringify(initial.ir);
    resolveWorkoutSourceIRReview(initial.ir,{"row-3:comment":{disposition:"note",reason:"Retain as note"}});
    return JSON.stringify(initial.ir)===before;
  });
  return results;
}
export {runTests};
if (typeof process!=="undefined" && process.argv[1] &&
    new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())) {
  const results=runTests();console.log(JSON.stringify(results,null,2));
  if(results.some(result=>!result.pass))process.exitCode=1;
}
