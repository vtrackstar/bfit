import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";
// Review-only interpreter for week-by-row / weekday-by-column coaching calendars.
// It preserves each cell verbatim and never invents sets, reps, distances or timing.
const DAYS = new Map([
 ["monday","Monday"],["mon","Monday"],["tuesday","Tuesday"],["tue","Tuesday"],["tues","Tuesday"],
 ["wednesday","Wednesday"],["wed","Wednesday"],["wednesday/saturday","Wednesday/Saturday"],["wednesday / saturday","Wednesday/Saturday"],["thursday","Thursday"],["thu","Thursday"],["thur","Thursday"],
 ["friday","Friday"],["fri","Friday"],["saturday","Saturday"],["sat","Saturday"],["sunday","Sunday"],["sun","Sunday"]
]);
const text = value => value == null ? "" : String(value).trim();
const cellMap = sheet => {
 const map=new Map();
 for(const row of sheet.rows)for(const cell of row.cells)map.set(row.row+":"+cell.column,cell);
 return map;
};
const cellAt=(map,row,col)=>map.get(row+":"+col)??null;
const isWeek=value=>/^(?:week\s*)?\d+(?:\s*\([^)]*\))?$/i.test(text(value)) ||
 /^(?:nov|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct)\s*\d/i.test(text(value)) ||
 /^\d{4}-\d{2}-\d{2}$/.test(text(value)) ||
 (value instanceof Date&&Number.isFinite(value.valueOf())) ||
 (typeof value==="number"&&Number.isFinite(value)&&value>=20000&&value<=80000);
const weekDateLabel=value=>{
 if(value instanceof Date&&Number.isFinite(value.valueOf()))return value.toISOString().slice(0,10);
 const raw=text(value);if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw;
 if(typeof value==="number"&&Number.isFinite(value)&&value>=20000&&value<=80000)return new Date(Date.UTC(1899,11,30)+Math.floor(value)*86400000).toISOString().slice(0,10);
 return "";
};
const isRest=value=>/^(off|rest|recovery|break|holiday|christmas break|thanksgiving break)$/i.test(text(value));
const isEvent=value=>/\b(?:meet|invitational|classic|duals?|championship|districts|states|competition)\b/i.test(text(value));
const classify=value=>{
 if(isRest(value))return "rest-or-recovery";
 if(isEvent(value))return "competition-or-event";
 if(/\b(?:plyo|jump|bound|hop|landing|throw)\b/i.test(value))return "jump-or-throw-session";
 if(/\b(?:sprint|run|hill|fartlek|tempo|interval|campus run|150m|300m|400m|600m|800m|1000m)\b/i.test(value))return "running-or-conditioning-session";
 if(/\b(?:lift|strength|squat|deadlift|bench|clean|snatch|press|weight room)\b/i.test(value))return "strength-session";
 if(/\b(?:drill|teaching|technique|movement|defense|stance|shot|reversal|skill)\b/i.test(value))return "skill-or-drill-session";
 if(/\b(?:warm.?up|cool.?down|wu\/cd)\b/i.test(value))return "warmup-or-cooldown";
 return "unclassified-session-content";
};
const splitAmPmSegments=value=>{
 const source=String(value??"");
 const matches=[...source.matchAll(/\b(AM|PM)(?:\s*\((\d+)\))?\s*:\s*/gi)];
 if(!matches.length)return null;
 const leading=source.slice(0,matches[0].index).replace(/^\s*(?:(?:\/\s*-\s*\/)|\/|-)\s*/,"").trim();
 const parts=matches.map((match,index)=>{
  const start=match.index+match[0].length;
  const end=matches[index+1]?.index??source.length;
  const raw=source.slice(start,end).replace(/^\s*(?:(?:\/\s*-\s*\/)|\/|-)\s*/,"").replace(/\s*(?:(?:\/\s*-\s*\/)|\/|-)\s*$/,"").trim();
  const period=match[1].toUpperCase();
  const ordinal=match[2]?" "+match[2]:"";
  return {label:period+ordinal,text:raw};
 }).filter(part=>part.text.length>0);
 return leading?[{label:null,text:leading},...parts]:parts;
};

export function interpretWeeklyMatrixWorkbookSheet(sheet,options={}){
 const hold=reason=>({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!sheet||sheet.hidden||!Array.isArray(sheet.rows))return hold("visible worksheet required");
 if(sheet.rows.some(row=>row.hidden))return hold("hidden source rows require an explicit include or exclude decision");
 const defaultPeriodLabel=text(options.defaultPeriodLabel);
 const hasDefaultPeriod=defaultPeriodLabel.length>0;
 const sourceKind=options.sourceKind==="docx"?"docx":"xlsx";
 const map=cellMap(sheet);
 const mergedDayCells=new Map();
 const toColumn=letters=>[...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
 for(const range of sheet.mergedRanges??[]){
  const match=/^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(range);
  if(!match)continue;
  const startColumn=toColumn(match[1]),startRow=Number(match[2]),endColumn=toColumn(match[3]),endRow=Number(match[4]);
  if(startColumn===endColumn&&startRow===endRow)continue;
  const origin=cellAt(map,startRow,startColumn);
  if(!origin||text(origin.value)==="")continue;
   mergedDayCells.set(startRow+":"+startColumn,{...origin,merged:true,mergedFrom:origin.address});
  for(let row=startRow;row<=endRow;row++)for(let column=startColumn;column<=endColumn;column++){
   if(row===startRow&&column===startColumn)continue;
   mergedDayCells.set(row+":"+column,{...origin,row,column,address:null,merged:true,mergedFrom:origin.address,rawType:origin.rawType,formula:origin.formula});
  }
 }
 const headerCandidates=[],undatedHeaderCandidates=[];
 const summaryHeader=/^(?:mpw|weekly mileage|miles per week|weekly total(?: mileage)?|total miles|total mileage)$/i;
 const weekHeader=/^(?:week(?:\s+(?:of|starting|start|beginning))?|week\s*beginning)$/i;
 for(let row=1;row<=Math.min(10,sheet.rows.at(-1)?.row??0);row++){
  const headerCells=sheet.rows.find(item=>item.row===row)?.cells??[];
  const weekHeaderCell=headerCells.find(cell=>weekHeader.test(text(cell.value)));
  const weekColumn=weekHeaderCell?.column??1;
  const summaryColumns=headerCells.filter(cell=>summaryHeader.test(text(cell.value))).map(cell=>({column:cell.column,label:text(cell.value)}));
  const found=[];
  for(const cell of headerCells){const day=DAYS.get(text(cell.value).toLowerCase());if(day)found.push({column:cell.column,day});}
  const weekEvidence=sheet.rows.some(candidate=>candidate.row>row&&isWeek(cellAt(map,candidate.row,weekColumn)?.value)) ||
   (hasDefaultPeriod&&sheet.rows.some(candidate=>candidate.row>row&&candidate.cells.some(cell=>text(cell.value))));
  const effectiveFound=weekColumn===1&&weekEvidence&&found.some(item=>item.column===1)?found.filter(item=>item.column!==1):found;
  if(effectiveFound.length>=4&&effectiveFound.length<=7&&effectiveFound.every((item,index)=>index===0||item.column>effectiveFound[index-1].column)){
   const candidate={headerRow:row,dayColumns:effectiveFound,weekColumn,weekHeaderColumn:weekHeaderCell?.column??null,weekHeaderIsDate:!!weekHeaderCell&&/\bof\b|\bbeginning\b|\bstart\b/i.test(text(weekHeaderCell.value)),summaryColumns};
   if(weekEvidence)headerCandidates.push(candidate);else undatedHeaderCandidates.push(candidate);
  }
 }
 if(headerCandidates.length!==1){if(headerCandidates.length===0&&undatedHeaderCandidates.length===1)return hold("weekday schedule has no explicit week/date anchor; add a start date before importing this undated template");return hold("weekly matrix header is ambiguous or unsupported");}
 const {headerRow,dayColumns,weekColumn,weekHeaderColumn,weekHeaderIsDate,summaryColumns}=headerCandidates[0];
 if((sheet.hiddenColumns??[]).some(range=>weekColumn>=range.min&&weekColumn<=range.max))return hold("week-label source column is hidden");
 if(dayColumns.some(item=>(sheet.hiddenColumns??[]).some(range=>item.column>=range.min&&item.column<=range.max)))return hold("weekday source column is hidden");
 if(summaryColumns.some(item=>(sheet.hiddenColumns??[]).some(range=>item.column>=range.min&&item.column<=range.max)))return hold("weekly summary metric column is hidden");
 const recognizedColumns=new Set([weekColumn,...dayColumns.map(item=>item.column),...summaryColumns.map(item=>item.column)]);
 for(const row of sheet.rows)if(row.row>headerRow&&row.cells.some(cell=>!recognizedColumns.has(cell.column)&&(text(cell.value)!==""||cell.formula!=null)))return hold("unrecognized populated source column "+row.cells.find(cell=>!recognizedColumns.has(cell.column)&&(text(cell.value)!==""||cell.formula!=null)).address+" requires explicit mapping");
 const sessions=[],sourceNotes=[],dayOverviewPeriods=new Map();
 const headerCells=sheet.rows.find(item=>item.row===headerRow)?.cells??[];
 for(const cell of headerCells){
  const isDay=dayColumns.some(item=>item.column===cell.column),isWeekHeader=cell.column===weekHeaderColumn;
  const isSummary=summaryColumns.some(item=>item.column===cell.column);
  if(!isDay&&!isWeekHeader&&!isSummary&&text(cell.value))sourceNotes.push({sourceBlock:0,sourceRow:headerRow,worksheet:sheet.name,address:cell.address??null,style:"Schedule header context",text:text(cell.value)});
 }
 for(const row of sheet.rows){
  if(row.row<=headerRow)continue;
  const weekCell=cellAt(map,row.row,weekColumn);
  let week=text(weekCell?.value);
  if(weekHeaderIsDate){const dateLabel=weekDateLabel(weekCell?.value);if(dateLabel)week=dateLabel;}
  const weeklyMetrics=summaryColumns.map(item=>({label:item.label,cell:cellAt(map,row.row,item.column)})).filter(item=>text(item.cell?.value)!=="");
  for(const metric of weeklyMetrics)sourceNotes.push({sourceBlock:0,sourceRow:row.row,worksheet:sheet.name,address:metric.cell.address??null,style:"Weekly summary metric",text:metric.label+": "+text(metric.cell.value)});
  const dayValues=dayColumns.map(item=>{const actual=cellAt(map,row.row,item.column);const merged=mergedDayCells.get(row.row+":"+item.column);return {day:item.day,column:item.column,cell:actual&&text(actual.value)!==""?merged??actual:merged??actual??null};});
  const hasContent=!!week||dayValues.some(item=>text(item.cell?.value));
  if(!hasContent)continue;
  if(hasDefaultPeriod&&/^(?:w|week)$/i.test(week)){
   const context=row.cells.map(cell=>(cell.column===1?"Period":dayColumns.find(item=>item.column===cell.column)?.day??("Column "+cell.column))+": "+text(cell.value)).filter(x=>!x.endsWith(": ")).join(" | ");
   if(context)sourceNotes.push({sourceRow:row.row,rowKind:"period-context-row",text:context});
   continue;
  }
  if(!week&&hasDefaultPeriod)week=defaultPeriodLabel;
  if(!week){
   const populatedDayCells=dayValues.filter(item=>text(item.cell?.value));
   const isDayOverview=populatedDayCells.length>=4&&populatedDayCells.every(item=>
    /^\s*(?:AM|PM)(?:\s*\(\d+\))?\s*:/i.test(text(item.cell?.value))
   );
   if(isDayOverview){
    for(const item of populatedDayCells){
     const labels=splitAmPmSegments(text(item.cell?.value))?.map(part=>part.label).filter(Boolean)??[];
     dayOverviewPeriods.set(item.day,new Set(labels.map(label=>label.split(" ")[0])));
    }
    sourceNotes.push({sourceRow:row.row,rowKind:"day-type-overview",style:"Daily schedule overview",
     text:populatedDayCells.map(item=>item.day+": "+text(item.cell?.value)).join(" | ")});
   }else{
    sourceNotes.push({sourceRow:row.row,rowKind:"unassigned-row-context",text:row.cells.map(cell=>cell.address+": "+text(cell.value)).filter(x=>!x.endsWith(": ")).join(" | ")});
   }
   continue;
  }
  if(!isWeek(week)&&week!==defaultPeriodLabel)return hold("week-label column contains a non-week label at row "+row.row+"; layout needs explicit review");
  for(const item of dayValues){
   const description=text(item.cell?.value);
   if(!description)continue;
   const rowKind=isRest(description)?"rest-day":isEvent(description)?"event-day":"session-description";
   sessions.push({
    sourceRow:row.row,sourceCell:item.cell?.address??null,weekLabel:week,day:item.day,
    order:sessions.length,description,rowKind,classification:classify(description),
    requiresHumanClassification:!["rest-day","event-day"].includes(rowKind)||classify(description)==="unclassified-session-content",
    prescriptionText:description,structuredPrescription:null,
    source:{sheet:sheet.name,row:row.row,column:item.column,cell:item.cell?.address??null,merged:item.cell?.merged===true,mergedFrom:item.cell?.mergedFrom??null,raw:item.cell?.value??null,rawType:item.cell?.rawType??null,formula:item.cell?.formula??null,weekSource:{address:weekCell?.address??null,raw:weekCell?.rawValue??weekCell?.value??null,value:weekCell?.value??null,rawType:weekCell?.rawType??null,formula:weekCell?.formula??null},weeklyMetrics:weeklyMetrics.map(metric=>({label:metric.label,address:metric.cell.address??null,raw:metric.cell.rawValue??metric.cell.value??null,value:metric.cell.value??null})),sourceBlock:options.sourceBlock??null}
   });
  }
 }
 const expandedSessions=sessions.flatMap(item=>{
  const parts=splitAmPmSegments(item.description);
  const overviewPeriods=dayOverviewPeriods.get(item.day)??new Set();
  if(!parts?.length){
   if(!overviewPeriods.has("AM"))return [item];
   return [{...item,day:item.day+" AM",source:{...item.source,sourcePartLabel:"AM (day overview)"}}];
  }
  return parts.map(part=>{
   const label=part.label??(overviewPeriods.has("AM")?"AM":"Unassigned");
   return {
    ...item,day:item.day+" "+label,description:part.text,prescriptionText:part.text,
    classification:classify(part.text),rowKind:isRest(part.text)?"rest-day":isEvent(part.text)?"event-day":"session-description",
    source:{...item.source,sourcePartLabel:part.label??(label==="AM"?"AM (day overview)":"unassigned leading block"),segmentRaw:part.text}
   };
  });
 });
 if(!expandedSessions.length)return hold("weekly matrix contains no populated training-day cells");
 const weeks=[...new Set(expandedSessions.map(item=>item.weekLabel))];
 const engineSessions=[];
 for(const weekLabel of weeks)for(const day of new Set(expandedSessions.filter(item=>item.weekLabel===weekLabel).map(item=>item.day))){
  const sourceItems=expandedSessions.filter(item=>item.weekLabel===weekLabel&&item.day===day);
  if(!sourceItems.length)continue;
  engineSessions.push({label:weekLabel+" · "+day,week:weekLabel,sessionType:sourceItems.some(item=>item.rowKind==="event-day")?"event":sourceItems.every(item=>item.rowKind==="rest-day")?"recovery":"training",
   movements:sourceItems.map(item=>({
    name:item.description.replace(/\s+/g," ").slice(0,160),kind:"other",prescription:{notes:item.description,purpose:item.classification},
    sourceDetails:{source:item.source,classification:item.classification,requiresHumanClassification:true}
   }))});
 }
 const enginePlan=createWorkoutEnginePlan({name:sheet.name+" training calendar",sessions:engineSessions,
  source:{kind:sourceKind,sheet:sheet.name,profile:"weekly-matrix-v1",requiresHumanReview:true}});
 if(enginePlan.schema!=="bfit-workout-engine-plan-v1")return hold("weekly calendar could not be represented in the shared workout engine review contract");
 return {
  status:"REVIEW_REQUIRED",profile:"weekly-matrix-v1",sheetName:sheet.name,headerRow,weekColumn,
  summaryColumns:summaryColumns.map(item=>({label:item.label,column:item.column})),dayColumns:dayColumns.map(item=>({day:item.day,column:item.column})),weeks,sessions:expandedSessions,sourceNotes,enginePlan,
  summary:{weeks:weeks.length,sessionCells:expandedSessions.length,engineSessions:engineSessions.length,
   restDays:expandedSessions.filter(item=>item.rowKind==="rest-day").length,eventDays:expandedSessions.filter(item=>item.rowKind==="event-day").length,
   unclassified:expandedSessions.filter(item=>item.requiresHumanClassification).length},
  authority:"none",saveAuthorized:false,executionAuthorized:false
 };
}
export function assembleWeeklyMatrixReviewDraft(review, options = {}) {
 const hold = reason => ({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!review||review.status!=="REVIEW_REQUIRED"||review.authority!=="none"||!Array.isArray(review.sessions))return hold("weekly matrix is not cleared for review assembly");
 if(!Array.isArray(review.sourceNotes??[])||(review.sourceNotes??[]).some(note=>String(note?.text??"").length>8192))return hold("weekly matrix source context exceeds the supported 8192-character note limit; source text was not truncated");
 const sourceKind=options.sourceKind==="docx"?"docx":"xlsx";
 const sourceLayout=options.sourceLayout??"weekly-matrix";
 const records=review.sessions.map((item,index)=>{
  const sourceRow=index+2;
  const isRest=item.rowKind==="rest-day";
  const kind="other";
  const source=[{
   column:item.source?.column??null,header:item.day,raw:item.description,originalRaw:item.source?.raw??null,segmentLabel:item.source?.sourcePartLabel??null,
   address:item.source?.cell??null,rawType:item.source?.rawType??null,
   sourceBlock:item.source?.sourceBlock??null,sourceTableRow:item.source?.row??null,
   merged:item.source?.merged===true,mergedFrom:item.source?.mergedFrom??null
  }];
  return {
   sourceRow,sourceId:null,source,phase:null,week:item.weekLabel,day:item.day,date:null,
   session:item.weekLabel+" / "+item.day,dayType:isRest?"rest":"training",
   exercise:isRest?"Rest / Recovery":item.description.replace(/\s+/g," ").slice(0,120),metric:null,
   prescription:isRest?{notes:item.description,purpose:"rest-day"}:{
    sets:null,reps:null,role:"main",kind,protocol:item.prescriptionText,
    notes:"Imported from a weekly schedule cell. The source did not provide a separate exercise-by-exercise prescription."
   },
   observation:null,
   sourceDetails:{
    section:item.weekLabel+" · "+item.day,sourceLabel:item.description,
    plannedPrescription:item.prescriptionText,keyCue:null,purpose:item.classification,
    lookupKey:null,plyometricPrescription:null,contactCounts:null,
    additionalFields:{sourceKind:sourceKind+"-weekly-matrix",worksheet:review.sheetName,
     weekLabel:item.weekLabel,day:item.day,rowKind:item.rowKind,
     classification:item.classification,requiresHumanClassification:item.requiresHumanClassification,source:item.source}
   },
   issues:item.requiresHumanClassification?[{row:sourceRow,code:"SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW",severity:"hold"}]:[]
  };
 });
 const preview={
  version:"bfit-import-preview-v1",mode:"prescription",authority:"none",
  disposition:"REVIEW_REQUIRED",records,blankRows:[],issues:[]
 };
 const assembled=assembleReviewDraft(preview,options);
 if(assembled.status!=="REVIEW_REQUIRED")return assembled;
 assembled.draft.sourceKind=sourceKind;
 assembled.draft.sourceLayout=sourceLayout;
 assembled.draft.sourceSheet=review.sheetName;
 if(Number.isSafeInteger(options.sourceBlock))assembled.draft.sourceDocxBlock=options.sourceBlock;
 assembled.draft.sourceNotes=(review.sourceNotes??[]).map(note=>({
  ...(Number.isSafeInteger(note.sourceRow)?{sourceRow:note.sourceRow}:{sourceBlock:Number.isSafeInteger(note.sourceBlock)?note.sourceBlock:0}),
  ...(typeof note.worksheet==="string"?{worksheet:note.worksheet}:{}),
  ...(typeof note.address==="string"?{address:note.address}:{}),
  style:note.style??note.rowKind??"Schedule context",
  text:String(note.text??"")
})).filter(note=>note.text.trim());
 assembled.draft.sourceRowCount=records.length;
 assembled.draft.requiresReview=true;
 assembled.draft.scheduleSummary=JSON.parse(JSON.stringify(review.summary??{}));
 assembled.authority="none";assembled.saveAuthorized=false;assembled.executionAuthorized=false;
 return assembled;
}

export function weeklyMatrixInterpreterTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(error){tests.push({name,pass:false,error:String(error)});}};
 const sheet={name:"Mid Distance",hidden:false,hiddenColumns:[],rows:[
  {row:1,hidden:false,cells:["WU: Campus Run CD: 800m","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map((value,i)=>({address:String.fromCharCode(65+i)+"1",row:1,column:i+1,value,rawType:"inlineStr",formula:null}))},
  {row:2,hidden:false,cells:["Week 1 (Nov27-Dec3)","2xPlyo Ladder / Short Hills","600-800-1000-800-600-400 @ 5K pace w/ 2min rest","3x3xHills","1xCampus Run (Run As You Feel)","1-2-3-2-1 Fartlek",""].map((value,i)=>({address:String.fromCharCode(65+i)+"2",row:2,column:i+1,value:value||null,rawType:"inlineStr",formula:null}))},
  {row:3,hidden:false,cells:["Week 2 (Dec4-10)","Rest","","","","",""].map((value,i)=>({address:String.fromCharCode(65+i)+"3",row:3,column:i+1,value:value||null,rawType:"inlineStr",formula:null}))}
 ]};
 check("recognizes weekday matrix and preserves interval descriptions",()=>{const r=interpretWeeklyMatrixWorkbookSheet(sheet);return r.status==="REVIEW_REQUIRED"&&r.sessions.length===6&&r.sessions[1].description==="600-800-1000-800-600-400 @ 5K pace w/ 2min rest"&&r.sessions[1].prescriptionText===r.sessions[1].description&&r.sessions[1].structuredPrescription===null;});
 check("keeps rest days separate from workout descriptions",()=>{const r=interpretWeeklyMatrixWorkbookSheet(sheet);return r.sessions.some(s=>s.rowKind==="rest-day"&&s.description==="Rest");});
 check("preserves week and day identity",()=>{const r=interpretWeeklyMatrixWorkbookSheet(sheet);return r.sessions[0].weekLabel==="Week 1 (Nov27-Dec3)"&&r.sessions[0].day==="Monday"&&r.sessions[2].day==="Wednesday"&&r.enginePlan.schema==="bfit-workout-engine-plan-v1";});
 check("expands merged event cells across the covered weekdays",()=>{const merged={...sheet,mergedRanges:["B3:F3"],rows:sheet.rows.map(row=>row.row===3?{...row,cells:[...row.cells.filter(cell=>cell.column!==3&&cell.column!==4&&cell.column!==5&&cell.column!==6)]}:row)};const r=interpretWeeklyMatrixWorkbookSheet(merged);const eventDays=r.sessions.filter(s=>s.description==="Rest");return eventDays.length===5&&eventDays.every(s=>s.source.merged&&s.source.mergedFrom==="B3");});
 check("weekly matrix becomes shared workout sessions without inventing set prescriptions",()=>{const review=interpretWeeklyMatrixWorkbookSheet(sheet);const draft=assembleWeeklyMatrixReviewDraft(review);return draft.status==="REVIEW_REQUIRED"&&draft.draft.sessions.length===6&&draft.draft.sessions.some(session=>session.movements[0]?.prescription.protocol===session.movements[0]?.exercise)&&draft.draft.sessions.some(session=>session.dayType==="rest"&&session.movements.length===0);});
 check("supports week labels in the first Monday column without treating them as workouts",()=>{const wrestling={name:"Wrestling",hidden:false,hiddenColumns:[],rows:[
  {row:1,hidden:false,cells:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map((value,i)=>({address:String.fromCharCode(65+i)+"1",row:1,column:i+1,value,rawType:"inlineStr",formula:null}))},
  {row:2,hidden:false,cells:["Week 1 (Nov6-12)","Teaching - Stance/Shots","Conditioning - Plyos","Teaching - Movement/Defense","Conditioning - Running","Off"].map((value,i)=>({address:String.fromCharCode(65+i)+"2",row:2,column:i+1,value,rawType:"inlineStr",formula:null}))}
 ]};const r=interpretWeeklyMatrixWorkbookSheet(wrestling);return r.status==="REVIEW_REQUIRED"&&r.sessions.length===5&&!r.sessions.some(item=>item.day==="Monday"&&item.description.startsWith("Week 1"));});
 check("imports pre-Week-1 month-range rows as literal schedule weeks",()=>{const values=[["WU: Campus Run CD: 800m","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],["Nov6-12","Campus Run","Mobility","Tempo Run","Strength","Easy Run","Off"],["Nov13-19","Campus Run","Mobility","Tempo Run","Strength","Easy Run","Off"],["Nov20-26","Campus Run","Mobility","Tempo Run","Strength","Easy Run","Off"],["Week 1","Campus Run","Mobility","Tempo Run","Strength","Easy Run","Off"]];const mattie={name:"Sheet for Mattie",hidden:false,hiddenColumns:[],rows:values.map((row,ri)=>({row:ri+1,hidden:false,cells:row.map((value,ci)=>({address:String.fromCharCode(65+ci)+(ri+1),row:ri+1,column:ci+1,value:value||null,rawType:"inlineStr",formula:null}))}))};const r=interpretWeeklyMatrixWorkbookSheet(mattie);return r.status==="REVIEW_REQUIRED"&&r.sessions.length===24&&["Nov6-12","Nov13-19","Nov20-26","Week 1"].every(label=>r.sessions.some(session=>session.weekLabel===label&&session.day==="Monday"))&&!r.sourceNotes.some(note=>note.style==="Unassigned row context"&&/Nov6-12|Nov13-19|Nov20-26/.test(note.text));});
 check("holds populated columns outside the recognized week and weekday schedule",()=>{const extra=structuredClone(sheet);extra.rows[1].cells.push({address:"H2",row:2,column:8,value:"Coach note not mapped",rawType:"inlineStr",formula:null});return interpretWeeklyMatrixWorkbookSheet(extra).status==="HOLD";});
 check("holds oversized source context instead of truncating schedule notes",()=>{const review=interpretWeeklyMatrixWorkbookSheet(sheet);review.sourceNotes=[{sourceRow:1,text:"N".repeat(8193)}];const draft=assembleWeeklyMatrixReviewDraft(review);return draft.status==="HOLD"&&draft.draft===null;});
 check("preserves L.P.-style day overview and assigns an unprefixed leading block to AM",()=>{const values=[
  ["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
  ["","AM: Full Body\nPM: Running","AM: Running\nPM: Upper Body","AM: Running\nPM: Recovery","AM: Cardio\nPM: Recovery","AM: Legs\nPM: Recovery","AM: Full Body\nPM: Running","AM: Long Run\nPM: Recovery"],
  ["Week 1","AM: Squat\nPM: Easy Run","AM(1): Fartlek\nAM(2): Tempo\nPM: Upper Body","AM: Easy Run\nPM: Recovery","35 seconds of work per set\n15 seconds of rest\n10x high knees\n9.plank\nPM: Recovery","AM: Squats\nPM: Recovery","AM: Full Body\nPM: Running","AM: Long Run\nPM: Recovery"]
 ];const lp={name:"L.P. weekly grid",hidden:false,hiddenColumns:[],rows:values.map((row,ri)=>({row:ri+1,hidden:false,cells:row.map((value,ci)=>({address:String.fromCharCode(65+ci)+(ri+1),row:ri+1,column:ci+1,value:value||null,rawType:"inlineStr",formula:null}))}))};const r=interpretWeeklyMatrixWorkbookSheet(lp,{sourceKind:"docx"});const thursday=r.sessions.find(item=>item.weekLabel==="Week 1"&&item.day==="Thursday AM");const ok=r.status==="REVIEW_REQUIRED"&&r.sessions.length===15&&r.sourceNotes.some(note=>note.style==="Daily schedule overview"&&note.text.includes("Thursday: AM: Cardio"))&&thursday?.description.includes("35 seconds of work per set")&&thursday?.description.includes("9.plank");if(!ok)throw new Error(JSON.stringify({status:r.status,sessions:r.sessions?.map(item=>({day:item.day,description:item.description})),sourceNotes:r.sourceNotes,thursday}));return true;});
 check("retains a leading block before PM as unassigned when no day overview authorizes AM",()=>{const source=structuredClone(sheet);source.rows=source.rows.slice(0,2);source.rows[1].cells[0].value="Week 1";source.rows[1].cells[5].value="prework circuit\nPM: Recovery";const r=interpretWeeklyMatrixWorkbookSheet(source);const ok=r.status==="REVIEW_REQUIRED"&&r.sessions.some(item=>item.day==="Friday Unassigned"&&item.description==="prework circuit")&&r.sessions.some(item=>item.day==="Friday PM"&&item.description==="Recovery");if(!ok)throw new Error(JSON.stringify({status:r.status,sessions:r.sessions?.map(item=>({day:item.day,description:item.description}))}));return true;});
 check("supports a Week Of column and preserves MPW weekly metrics as source context",()=>{const values=[["* means 1mi WU/CD","Week Of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday","MPW"],["","2020-08-31","Easy Run","Strength","Intervals","Recovery","Tempo","Long Run","Off",24],["","2020-09-07","Recovery","Strength","Intervals","Recovery","Tempo","Long Run","Off",28]];const rick={name:"Guice (800)",hidden:false,hiddenColumns:[],rows:values.map((row,ri)=>({row:ri+1,hidden:false,cells:row.map((value,ci)=>({address:String.fromCharCode(65+ci)+(ri+1),row:ri+1,column:ci+1,value:value||null,rawType:typeof value==="number"?"n":"inlineStr",formula:null}))}))};const r=interpretWeeklyMatrixWorkbookSheet(rick),draft=assembleWeeklyMatrixReviewDraft(r);return r.status==="REVIEW_REQUIRED"&&r.weekColumn===2&&r.summaryColumns[0]?.label==="MPW"&&r.sessions.length===14&&r.sessions[0].weekLabel==="2020-08-31"&&r.sessions[0].source.weekSource.address==="B2"&&r.sourceNotes.some(n=>n.address==="A1"&&n.text.includes("WU/CD"))&&r.sourceNotes.some(n=>n.address==="J2"&&n.text==="MPW: 24")&&draft.status==="REVIEW_REQUIRED"&&draft.draft.sourceNotes.some(n=>n.worksheet==="Guice (800)"&&n.address==="J2"&&n.text==="MPW: 24");});
 check("holds undated seven-day AM/PM templates until a week/date anchor is supplied",()=>{const values=[["Weekly Workout Plan"],[],["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],["AM Workout","Workout A","Workout A","Workout A","Workout A","Workout A","Workout A","Workout A"],["AM Breakdown","Details","Details","Details","Details","Details","Details","Details"],["PM Workout","Workout B","Workout B","Workout B","Workout B","Workout B","Workout B","Workout B"],["PM Breakdown","Details","Details","Details","Details","Details","Details","Details"]];const undated={name:"Weekly Workout",hidden:false,hiddenColumns:[],rows:values.map((row,ri)=>({row:ri+1,hidden:false,cells:row.map((value,ci)=>({address:String.fromCharCode(65+ci)+(ri+1),row:ri+1,column:ci+1,value:value||null,rawType:"inlineStr",formula:null}))}))};const r=interpretWeeklyMatrixWorkbookSheet(undated);return r.status==="HOLD"&&/no explicit week\/date anchor/.test(r.reason)&&r.saveAuthorized===false&&r.executionAuthorized===false;});
 check("does not grant save or execution authority",()=>{const r=interpretWeeklyMatrixWorkbookSheet(sheet);return r.authority==="none"&&!r.saveAuthorized&&!r.executionAuthorized;});
 return tests;
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const results=weeklyMatrixInterpreterTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;}
