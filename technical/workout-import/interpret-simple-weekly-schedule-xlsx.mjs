// Conservative adapter for common weekly training calendars with day columns.
// Week labels, day descriptions, date formulas, and ancillary weekly metrics remain source-only.
const hold=reason=>({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
const DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const DAY_INDEX=new Map(DAYS.map((day,index)=>[day.toLowerCase(),{day,index}]));
for(const [alias,index] of [["mon",0],["tue",1],["tues",1],["wed",2],["thu",3],["thur",3],["thurs",3],["fri",4],["sat",5],["sun",6]]){
  DAY_INDEX.set(alias,{day:DAYS[index],index});
}
const clean=value=>value==null?"":String(value).trim();
const colName=number=>{let n=number,label="";while(n){const r=(n-1)%26;label=String.fromCharCode(65+r)+label;n=Math.floor((n-1)/26);}return label;};
const colNumber=label=>{let n=0;for(const ch of label)n=n*26+ch.charCodeAt(0)-64;return n;};
const normalizeDay=value=>DAY_INDEX.get(clean(value).toLowerCase().replace(/[^a-z]/g,""))??null;
const valueOf=cell=>{
  if(!cell)return null;
  if(cell.formula!=null){
    if(cell.formulaWithoutCachedValue||cell.formulaCachedValue==null)return null;
    return cell.formulaCachedValue;
  }
  return cell.value;
};
const serialDate=value=>{
  const number=Number(value);
  if(!Number.isFinite(number)||number<1||number>2958465)return null;
  return new Date(Date.UTC(1899,11,30)+Math.round(number)*86400000).toISOString().slice(0,10);
};
const isoDate=value=>{
  if(typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
  return serialDate(value);
};
const sourceCell=cell=>({
  address:cell?.address??null,column:cell?.column??null,raw:cell?.value??null,
  formula:cell?.formula??null,cached:cell?.formulaCachedValue??null,
  kind:cell?.formula!=null?"formula":cell?.rawType==="e"?"error":"literal",
  hyperlink:cell?.hyperlink??null
});
const rowSummary=(row,index)=>{
  const cells=[...(index.get(row.row)?.values()??[])].sort((a,b)=>a.column-b.column);
  return cells.filter(cell=>valueOf(cell)!=null&&clean(valueOf(cell))!=="")
    .map(cell=>colName(cell.column)+": "+clean(valueOf(cell))).join(" · ");
};
function buildIndex(sheet){
  const index=new Map();
  for(const row of sheet.rows){
    const cells=new Map();
    for(const cell of row.cells)cells.set(cell.column,cell);
    index.set(row.row,cells);
  }
  return index;
}
function get(index,row,column){return column==null?null:index.get(row)?.get(column)??null;}
function nonempty(cell){const value=valueOf(cell);return value!=null&&clean(value)!=="";}
function mergedRangeForCell(ranges,address){
  if(typeof address!=="string")return null;
  const cell=/^([A-Z]+)([1-9]\d*)$/.exec(address);
  if(!cell)return null;
  const column=colNumber(cell[1]),row=Number(cell[2]);
  for(const range of ranges??[]){
    const match=/^([A-Z]+)([1-9]\d*)(?::([A-Z]+)([1-9]\d*))?$/.exec(range);
    if(!match)continue;
    const startColumn=colNumber(match[1]),startRow=Number(match[2]);
    const endColumn=colNumber(match[3]??match[1]),endRow=Number(match[4]??match[2]);
    if(row>=startRow&&row<=endRow&&column>=startColumn&&column<=endColumn)
      return {range,startAddress:match[1]+startRow,endAddress:(match[3]??match[1])+(match[4]??match[2]),startColumn,endColumn,startRow,endRow};
  }
  return null;
}
function extraValue(cell){
  return {label:null,value:valueOf(cell),raw:cell?.value??null,formula:cell?.formula??null,cached:cell?.formulaCachedValue??null,address:cell?.address??null,column:cell?.column??null,hyperlink:cell?.hyperlink??null};
}
export function interpretSimpleWeeklyScheduleSheet(sheet){
  if(!sheet||sheet.hidden||sheet.state&&sheet.state!=="visible"||!Array.isArray(sheet.rows)||!sheet.rows.length)return hold("visible weekly schedule worksheet required");
  if(sheet.rows.some(row=>row.hidden))return hold("hidden rows require explicit review");
  const index=buildIndex(sheet);
  const lastRow=Math.max(...sheet.rows.map(row=>row.row));
  const headerCandidates=[];
  for(let row=1;row<=Math.min(20,lastRow);row++){
    const cells=[...(index.get(row)?.values()??[])];
    const dayColumns=cells.map(cell=>({column:cell.column,...(normalizeDay(cell.value)??{})})).filter(item=>item.day);
    const unique=new Set(dayColumns.map(item=>item.day));
    const ordered=dayColumns.slice().sort((a,b)=>a.column-b.column);
    if(dayColumns.length>=5&&unique.size===dayColumns.length&&ordered.every((item,i)=>i===0||item.index>ordered[i-1].index)){
      headerCandidates.push({row,dayColumns:ordered});
    }
  }
  if(headerCandidates.length!==1)return hold("a single weekly header row with at least five ordered weekday columns is required");
  const {row:headerRow,dayColumns}=headerCandidates[0];
  const firstDayColumn=dayColumns[0].column;
  const precedingHeader=clean(get(index,headerRow,firstDayColumn-1)?.value).toLowerCase().replace(/[^a-z]/g,"");
  const hasDateColumn=["weekof","date","weekstart","weekending"].includes(precedingHeader);
  const dateColumn=hasDateColumn?firstDayColumn-1:null;
  const periodLabelColumn=hasDateColumn?firstDayColumn-2:firstDayColumn-1;
  if(periodLabelColumn<1)return hold("a period or week-label column is required to the left of the weekday columns");
  const headerLabel=clean(valueOf(get(index,headerRow,periodLabelColumn)));
  const headerPreamble=headerLabel&&!/^(?:week|wk|week number|week label|period)$/i.test(headerLabel)?{text:headerLabel,source:sourceCell(get(index,headerRow,periodLabelColumn))}:null;
  const usedColumns=new Set([...dayColumns.map(item=>item.column),periodLabelColumn,...(dateColumn?[dateColumn]:[])]);
  const maxColumn=Math.max(...sheet.rows.flatMap(row=>row.cells.map(cell=>cell.column)),0);
  const extraColumns=Array.from({length:maxColumn},(_,i)=>i+1).filter(column=>!usedColumns.has(column)&&(
    nonempty(get(index,headerRow,column))||sheet.rows.some(row=>row.row>headerRow&&(nonempty(get(index,row.row,column))||get(index,row.row,column)?.formula!=null))
  ));
  if(sheet.hiddenColumns?.some(range=>[...usedColumns].some(column=>column>=range.min&&column<=range.max)))return hold("hidden columns overlap the weekly schedule labels or weekday columns");
  const extraHeaders=extraColumns.map(column=>({column,label:clean(get(index,headerRow,column)?.value)||("Column "+colName(column))}));
  const preambleRows=[],unassignedRows=[],weeks=[],dailyDetails=[];
  const dayAnnotations={};
  let populatedDayCells=0,emptyDaySlots=0;
  for(let rowNumber=headerRow+1;rowNumber<=lastRow;rowNumber++){
    const labelCell=get(index,rowNumber,periodLabelColumn);
    const dateCell=get(index,rowNumber,dateColumn);
    if(labelCell?.rawType==="e"||dateCell?.rawType==="e")return hold("error-valued period label or date at row "+rowNumber);
    if(labelCell?.formula!=null&&labelCell.formulaWithoutCachedValue)return hold("period-label formula is missing its cached result at row "+rowNumber);
    if(dateCell?.formula!=null&&dateCell.formulaWithoutCachedValue)return hold("week-of formula is missing its cached result at row "+rowNumber);
    const labelValue=valueOf(labelCell),dateValue=valueOf(dateCell);
    const periodLabel=clean(labelValue)||clean(dateValue);
    const dayCells=dayColumns.map(item=>({day:item.day,column:item.column,cell:get(index,rowNumber,item.column)}));
    const hasDayContent=dayCells.some(item=>nonempty(item.cell));
    const metadataCells=extraColumns.map(column=>get(index,rowNumber,column)).filter(nonempty);
    const hasMetadata=metadataCells.length>0;
    if(!periodLabel){
      if(!hasDayContent&&!hasMetadata)continue;
      const source=(index.get(rowNumber)?.values()??[]);
      if(weeks.length===0&&hasDayContent){
        const annotations={};
        for(const item of dayCells)if(nonempty(item.cell)){
          const text=clean(valueOf(item.cell));
          (dayAnnotations[item.day]??=[]).push(text);
          annotations[item.day]={text,source:sourceCell(item.cell)};
        }
        preambleRows.push({sourceRow:rowNumber,dayAnnotations:annotations,source:[...source].map(sourceCell)});
      }else{
        const summary=rowSummary({row:rowNumber},index)||"Unlabelled weekly source row";
        unassignedRows.push({sourceRow:rowNumber,text:summary,source:[...source].map(sourceCell)});
        const sourceRow=rowNumber*1000;
        dailyDetails.push({
          sourceRow,date:"Unassigned",order:0,section:"Unassigned row",rowKind:"unassigned-weekly-row",
          exerciseOrDrill:summary,prescriptionText:null,keyCue:null,
          purpose:"Unlabelled row retained for human disposition; no schedule or exercise meaning inferred.",
          lookupKey:null,requiresHumanClassification:true,additionalFields:{sourceRow:rowNumber},
          source:[...source].map(sourceCell)
        });
      }
      continue;
    }
    const weekMatch=periodLabel.match(/\b(?:week|wk|w)\s*0*(\d+)\b/i);
    const weekNumber=weekMatch?Number(weekMatch[1]):null;
    const weekOf=isoDate(dateValue);
    const weekOfRaw=dateValue??null;
    const weeklyMetadata=extraHeaders.map(header=>{
      const cell=get(index,rowNumber,header.column);
      if(!cell||!nonempty(cell)&&cell.formula==null)return null;
      return {...extraValue(cell),label:header.label};
    }).filter(Boolean);
    const weeklyMetadataSummary=weeklyMetadata.filter(item=>item.value!=null&&clean(item.value)!=="")
      .map(item=>item.label+": "+clean(item.value)).join(" · ");
    const populated=[];
    for(const item of dayCells){
      const cell=item.cell;
      if(!nonempty(cell)){
        if(!mergedRangeForCell(sheet.mergedRanges,colName(item.column)+rowNumber))emptyDaySlots++;
        continue;
      }
      if(cell.rawType==="e")return hold("error-valued weekday cell at "+(cell.address??("row "+rowNumber)));
      if(cell.formula!=null&&cell.formulaWithoutCachedValue)return hold("weekday formula is missing its cached result at "+(cell.address??("row "+rowNumber)));
      const text=clean(valueOf(cell));
      const sourceRow=rowNumber*1000+item.column;
      const annotation=(dayAnnotations[item.day]??[]).join(" · ")||null;
      const merged=mergedRangeForCell(sheet.mergedRanges,cell.address);
      const mergedWeekdays=merged?dayColumns.filter(day=>day.column>=merged.startColumn&&day.column<=merged.endColumn&&rowNumber>=merged.startRow&&rowNumber<=merged.endRow).map(day=>day.day):[];
      const additionalFields={};
      if(periodLabel)additionalFields["Period label"]=periodLabel;
      if(weekOfRaw!=null)additionalFields["Week of"]=String(weekOfRaw);
      if(annotation)additionalFields["Day category"]=annotation;
      if(weeklyMetadataSummary)additionalFields["Weekly metadata"]=weeklyMetadataSummary;
      const detail={
        sourceRow,date:periodLabel,order:dayColumns.findIndex(day=>day.day===item.day)+1,
        section:item.day,rowKind:"weekly-schedule-entry",exerciseOrDrill:text,
        prescriptionText:null,keyCue:null,
        purpose:"Weekly schedule text retained verbatim; not classified as an executable exercise.",
        lookupKey:null,requiresHumanClassification:true,additionalFields,
        mergedRange:merged?.range??null,mergedWeekdays,
        source:[{...sourceCell(cell),mergedRange:merged?.range??null,mergedWeekdays},sourceCell(labelCell),...(dateCell?[sourceCell(dateCell)]:[]),...weeklyMetadata.map(source=>({address:source.address,column:source.column,raw:source.raw,formula:source.formula,cached:source.cached,kind:source.formula!=null?"formula":"literal",hyperlink:source.hyperlink??null}))]
      };
      dailyDetails.push(detail);
      populated.push({day:item.day,text,sourceRow,address:cell.address,mergedRange:merged?.range??null,mergedWeekdays});
      populatedDayCells++;
    }
    const source=[...(index.get(rowNumber)?.values()??[])].sort((a,b)=>a.column-b.column).map(sourceCell);
    weeks.push({
      sourceRow:rowNumber,periodLabel,weekNumber,weekOf,weekOfRaw,
      populatedDays:populated.length,dayEntries:populated,weeklyMetadata,weeklyMetadataSummary,
      dayAnnotations:{...dayAnnotations},source
    });
  }
  if(!weeks.length)return hold("no weekly period rows were found below the weekday header");
  if(weeks.length>156)return hold("weekly schedule exceeds the 156-period review limit");
  const first=weeks[0],last=weeks.at(-1);
  const summary={
    masterDays:weeks.length,detailRows:populatedDayCells,weeklyRows:weeks.length,
    populatedDayCells,emptyDaySlots,mergedRangeCount:(sheet.mergedRanges??[]).length,firstWeek:first.weekNumber,lastWeek:last.weekNumber,
    firstPeriodLabel:first.periodLabel,lastPeriodLabel:last.periodLabel,
    firstWeekLabel:first.periodLabel,lastWeekLabel:last.periodLabel,
    lastWeekOf:last.weekOf,dayHeaders:dayColumns.map(item=>item.day),
    extraHeaders:extraHeaders.map(item=>item.label),
    preambleRows:preambleRows.length,unassignedRows:unassignedRows.length,
    exerciseCandidates:0,mobilityCandidates:0,unclassifiedRows:dailyDetails.length,
    phaseCounts:{},microcycleNumbers:[]
  };
  return {
    status:"REVIEW_REQUIRED",profile:"simple-weekly-schedule-v1",sheetName:sheet.name,
    anchorDate:first.periodLabel,headerRow,periodLabelColumn,dateColumn,
    masterSchedule:weeks.map(week=>({
      sourceRow:week.sourceRow,date:week.weekOf??week.periodLabel,periodLabel:week.periodLabel,
      weekNumber:week.weekNumber,weekOf:week.weekOf,weeklyMetadata:week.weeklyMetadata,
      weeklyMetadataSummary:week.weeklyMetadataSummary,dayAnnotations:week.dayAnnotations,
      source:week.source
    })),
    dailyDetails,preparatoryDays:[],weeks,preambleRows,unassignedRows,dayAnnotations,headerPreamble,
    mergedRanges:[...(sheet.mergedRanges??[])],
    summary,warnings:[
      "Weekday entries remain source text; no exercises, prescriptions, or training outcomes are inferred.",
      "Additional columns are preserved as weekly metadata, not treated as workout movements.",
      ...((sheet.mergedRanges??[]).length?["Merged-cell events remain one source event; their original range and covered weekdays are retained without duplicating the event."]:[])
    ],
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}
function fixture(){
  const rows=[];
  const put=(row,column,value,extra={})=>{
    let item=rows.find(entry=>entry.row===row);
    if(!item)rows.push(item={row,hidden:false,cells:[]});
    item.cells.push({row,column,address:colName(column)+row,value,formula:null,formulaCachedValue:null,formulaWithoutCachedValue:false,rawType:typeof value==="number"?"n":"inlineStr",...extra});
  };
  ["WU/CD notes","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].forEach((value,i)=>put(1,i+1,value));
  ["Long Run","Workout","Easy","Workout","Easy","Easy","Rest"].forEach((value,i)=>put(2,i+2,value));
  const data=[
    ["Week 1 (Nov6-12)","Long run 45 min","400s + drills","Easy 30 min","Threshold work","Easy 30 min","Pre-meet strides","Seminole Classic"],
    ["Week 2 (Nov13-19)","Long run 50 min","","", "Strength","Off","Easy 35 min","Off"],
    ["Week 3 (Nov20-26)","Long run","Workout","Easy","Workout","Easy","Off","Off"]
  ];
  data.forEach((values,i)=>values.forEach((value,j)=>{if(value!=="")put(i+3,j+1,value);}));
  return {name:"Wrestling",state:"visible",hidden:false,rows,hiddenColumns:[],mergedRanges:["B4:D4"]};
}
function dateFixture(){
  const rows=[];
  const put=(row,column,value,formula=null,cached=null,formulaWithoutCachedValue=false)=>{
    let item=rows.find(entry=>entry.row===row);
    if(!item)rows.push(item={row,hidden:false,cells:[]});
    item.cells.push({row,column,address:colName(column)+row,value,formula,formulaCachedValue:cached,formulaWithoutCachedValue,rawType:typeof value==="number"?"n":"inlineStr"});
  };
  ["Week","Week Of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday","MPW"].forEach((value,i)=>put(1,i+1,value));
  ["Long Run","Workout","Easy","Workout","Easy","Easy","Rest"].forEach((value,i)=>put(2,i+3,value));
  const days=["Long run 45 min","400s + drills","Easy 30 min","Threshold work","Easy 30 min","Pre-meet strides","Race"];
  for(let i=0;i<2;i++){
    const row=i+3;
    put(row,1,"Week "+(i+1));
    put(row,2,i===0?43941:null,i===0?null:"B3+7",i===0?null:"43948");
    days.forEach((value,j)=>put(row,j+3,value+(i?" · progression":"")));
    put(row,10,i===0?32:null,i===0?null:"J3+1",i===0?null:"33");
  }
  return {name:"Weekly Schedule Example",state:"visible",hidden:false,rows,hiddenColumns:[],mergedRanges:[]};
}
export function runSimpleWeeklyScheduleTests(){
  const result=interpretSimpleWeeklyScheduleSheet(fixture());
  const dated=interpretSimpleWeeklyScheduleSheet(dateFixture());
  const sixDay=interpretSimpleWeeklyScheduleSheet({...fixture(),rows:fixture().rows.map(row=>({...row,cells:row.cells.filter(cell=>cell.column<=7)}))});
  const tests=[
    ["recognizes a seven-day weekly schedule",result.profile==="simple-weekly-schedule-v1"&&result.summary.dayHeaders.length===7],
    ["recognizes a six-day weekly schedule",sixDay.profile==="simple-weekly-schedule-v1"&&sixDay.summary.dayHeaders.length===6],
    ["preserves week labels and populated day entries",result.summary.weeklyRows===3&&result.summary.populatedDayCells===19],
    ["preserves blank day slots and explicit Off entries",result.summary.emptyDaySlots===0&&result.dailyDetails.some(row=>row.exerciseOrDrill==="Off")],
    ["retains preamble day categories without treating them as workouts",result.summary.preambleRows===1&&result.dayAnnotations.Monday?.[0]==="Long Run"],
    ["retains a warmup/cooldown note in the weekday header row",result.headerPreamble?.text==="WU/CD notes"&&result.headerPreamble.source.address==="A1"],
    ["preserves merged multi-day events once with their original weekday span",result.summary.mergedRangeCount===1&&result.dailyDetails.filter(row=>row.exerciseOrDrill==="Long run 50 min").length===1&&result.dailyDetails.find(row=>row.exerciseOrDrill==="Long run 50 min")?.mergedRange==="B4:D4"&&result.dailyDetails.find(row=>row.exerciseOrDrill==="Long run 50 min")?.mergedWeekdays.join(",")==="Monday,Tuesday,Wednesday"],
    ["retains ancillary weekly metadata and date formulas",dated.profile==="simple-weekly-schedule-v1"&&dated.masterSchedule[1].weekOf==="2020-04-27"&&dated.masterSchedule[1].weeklyMetadata[0].formula==="J3+1"&&dated.masterSchedule[1].weeklyMetadata[0].value==="33"],
    ["ignores empty preformatted columns when listing weekly metadata",interpretSimpleWeeklyScheduleSheet({...dateFixture(),rows:dateFixture().rows.map(row=>({...row,cells:[...row.cells,{row:row.row,column:11,address:"K"+row.row,value:null,formula:null,formulaCachedValue:null,formulaWithoutCachedValue:false,rawType:"n"}]}))}).summary.extraHeaders.join(",")==="MPW"],
    ["retains formula provenance for Week Of dates",dated.masterSchedule[1].source.some(cell=>cell.address==="B4"&&cell.formula==="B3+7"&&cell.cached==="43948")],
    ["grants no save or execution authority and creates no exercise candidates",result.authority==="none"&&result.saveAuthorized===false&&result.executionAuthorized===false&&result.summary.exerciseCandidates===0],
    ["holds worksheets with fewer than five weekday columns",interpretSimpleWeeklyScheduleSheet({...fixture(),rows:fixture().rows.map(row=>({...row,cells:row.cells.filter(cell=>cell.column<=5)}))}).status==="HOLD"],
    ["holds hidden weekday columns",interpretSimpleWeeklyScheduleSheet({...fixture(),hiddenColumns:[{min:2,max:2}]}).status==="HOLD"],
    ["holds date formulas without cached results",interpretSimpleWeeklyScheduleSheet({...dateFixture(),rows:dateFixture().rows.map(row=>({...row,cells:row.cells.map(cell=>cell.address==="B4"?{...cell,formulaCachedValue:null,formulaWithoutCachedValue:true}:cell)}))}).status==="HOLD"]
  ];
  return tests.map(([name,pass])=>({name,pass}));
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){
  const results=runSimpleWeeklyScheduleTests();
  console.log(JSON.stringify(results,null,2));
  if(results.some(result=>!result.pass))process.exitCode=1;
}
