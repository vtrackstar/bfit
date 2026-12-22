import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";

const text=value=>value==null?"":String(value).trim();
const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const validDate=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
const dateOnly=value=>{
 if(value instanceof Date&&Number.isFinite(value.valueOf()))return value.toISOString().slice(0,10);
 if(typeof value==="string"){const v=value.trim();return validDate(v)?v:null;}
 if(typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=100000){
  const d=new Date(Date.UTC(1899,11,30)+Math.floor(value)*86400000);
  const v=d.toISOString().slice(0,10);return validDate(v)?v:null;
 }
 return null;
};
const addDays=(date,days)=>new Date(Date.parse(date+"T00:00:00Z")+days*86400000).toISOString().slice(0,10);
const columnNumber=letters=>[...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
const classification=value=>{
 const v=value.toLowerCase();
 if(/^(off|rest|recovery|yoga \/ active recovery|active recovery)/.test(v))return "recovery";
 if(/meet|competition|invitational|championship/.test(v))return "competition";
 if(/sprint|acceleration|max velocity|tempo/.test(v))return "sprint";
 if(/plyo|jump|bound|hop|pool jump/.test(v))return "plyometric";
 if(/weight room|strength|squat|snatch|deadlift|press/.test(v))return "strength";
 if(/isometric|mobility|yoga/.test(v))return "mobility-or-isometric";
 return "unclassified";
};
export function interpretEthanCalendarWorkbookSheet(sheet){
 const hold=reason=>({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!sheet||sheet.hidden||!Array.isArray(sheet.rows))return hold("visible Ethan calendar worksheet required");
 if(sheet.rows.some(row=>row.hidden))return hold("hidden rows require explicit include or exclude review");
 const cells=new Map();
 for(const row of sheet.rows)for(const cell of row.cells)cells.set(row.row+":"+cell.column,cell);
 const at=(r,c)=>cells.get(r+":"+c)??null;
 const headers=Array.from({length:12},(_,i)=>text(at(1,i+1)?.value));
 const expected=["Phase","Microcycle","Cycle Week","Week Number","Week of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
 if(JSON.stringify(headers)!==JSON.stringify(expected))return hold("not the recognized Ethan phase/microcycle weekly calendar");
 const merged=new Map();
 for(const range of sheet.mergedRanges??[]){
  const match=/^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(range);
  if(!match)continue;
  const c1=columnNumber(match[1]),r1=Number(match[2]),c2=columnNumber(match[3]),r2=Number(match[4]);
  const origin=at(r1,c1);
  if(!origin||text(origin.value)==="")continue;
  for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++){
   if(r===r1&&c===c1)continue;
   merged.set(r+":"+c,{...origin,row:r,column:c,address:null,merged:true,mergedFrom:origin.address});
  }
 }
 const valueAt=(r,c)=>at(r,c)??merged.get(r+":"+c)??null;
 const sessions=[],weekRows=[],sourceNotes=[],resolvedWeeks=new Map(),resolvedDates=new Map();
 for(const row of sheet.rows){
  if(row.row===1)continue;
  const weekCell=valueAt(row.row,4),dateCell=valueAt(row.row,5);
  const weekFormula=text(weekCell?.formula).replace(/^=/,"");
  const dateFormula=text(dateCell?.formula).replace(/^=/,"");
  const previousWeek=resolvedWeeks.get(row.row-1)??null;
  const previousDate=resolvedDates.get(row.row-1)??null;
  const weekFormulaMatch=/^D([1-9]\d*)\+1$/.exec(weekFormula);
  const dateFormulaMatch=/^E([1-9]\d*)\+7$/.exec(dateFormula);
  const resolvedWeek=weekCell?.formula!=null
    ?(weekFormulaMatch&&Number(weekFormulaMatch[1])===row.row-1&&Number.isSafeInteger(previousWeek)&&previousWeek>0?previousWeek+1:null)
    :Number(weekCell?.value);
  const resolvedDate=dateCell?.formula!=null
    ?(dateFormulaMatch&&Number(dateFormulaMatch[1])===row.row-1&&validDate(previousDate)?addDays(previousDate,7):null)
    :dateOnly(dateCell?.value);
  const weekNumber=resolvedWeek,weekOf=resolvedDate;
  if(!Number.isSafeInteger(weekNumber)||weekNumber<1||!validDate(weekOf)){
   const hasDays=Array.from({length:7},(_,i)=>text(valueAt(row.row,i+6)?.value)).some(Boolean);
   if(hasDays)return hold("calendar row "+row.row+" has workout content but lacks a safely resolved week number or Monday date");
   continue;
  }
  resolvedWeeks.set(row.row,weekNumber);resolvedDates.set(row.row,weekOf);
  const phase=text(valueAt(row.row,1)?.value)||null;
  const microcycle=Number.isFinite(Number(valueAt(row.row,2)?.value))?Number(valueAt(row.row,2)?.value):null;
  const cycleWeek=Number.isFinite(Number(valueAt(row.row,3)?.value))?Number(valueAt(row.row,3)?.value):null;
  weekRows.push({sourceRow:row.row,phase,microcycle,cycleWeek,weekNumber,weekOf,
   source:[
    {address:weekCell?.address??null,column:4,raw:weekCell?.value??null,rawType:weekCell?.rawType??null,formula:weekCell?.formula??null},
    {address:dateCell?.address??null,column:5,raw:dateCell?.value??null,rawType:dateCell?.rawType??null,formula:dateCell?.formula??null}
   ]});
  if(weekCell?.formula!=null)sourceNotes.push({sourceBlock:0,sourceRow:row.row,worksheet:sheet.name,address:weekCell.address??"D"+row.row,style:"Formula provenance",text:"Week number formula "+(weekCell.address??"D"+row.row)+": ="+weekFormula+(weekCell.value==null?" · no cached result":" · cached result: "+weekCell.value)});
  if(dateCell?.formula!=null)sourceNotes.push({sourceBlock:0,sourceRow:row.row,worksheet:sheet.name,address:dateCell.address??"E"+row.row,style:"Formula provenance",text:"Week start formula "+(dateCell.address??"E"+row.row)+": ="+dateFormula+(dateCell.value==null?" · no cached result":" · cached result: "+dateCell.value)});
  for(let i=0;i<7;i++){
   const cell=valueAt(row.row,i+6),description=text(cell?.value);
   if(!description)continue;
   const type=classification(description);
   const rest=type==="recovery";
   const session={
    sourceRow:row.row,sourceCell:cell?.address??null,sourceColumn:i+6,day:dayNames[i],
    date:addDays(weekOf,i),phase,microcycle,cycleWeek,weekNumber,weekOf,
    description,classification:type,rowKind:rest?"recovery-day":type==="competition"?"event-day":"training-day",
    merged:cell?.merged===true,mergedFrom:cell?.mergedFrom??null,rawType:cell?.rawType??null,formula:cell?.formula??null
   };
   sessions.push(session);
  }
 }
 if(!weekRows.length||!sessions.length)return hold("Ethan calendar contains no dated weekly training entries");
 const engineSessions=sessions.map(item=>({
  label:"Week "+item.weekNumber+" · "+item.day,phase:item.phase,week:item.weekNumber,day:item.day,date:item.date,
  sessionType:item.rowKind==="recovery-day"?"recovery":item.rowKind==="event-day"?"event":"training",
  movements:item.rowKind==="recovery-day"?[]:[{
   name:item.description.split(/\r?\n/)[0].slice(0,120)||item.day,
   kind:"other",role:"main",prescription:{protocol:item.description,notes:"Full coach-authored calendar cell preserved verbatim; review and structure the prescription before execution."},
   sourceDetails:{sourceKind:"ethan-weekly-calendar",description:item.description,classification:item.classification,
    phase:item.phase,microcycle:item.microcycle,cycleWeek:item.cycleWeek,weekNumber:item.weekNumber,weekOf:item.weekOf,
    source:{sheet:sheet.name,row:item.sourceRow,cell:item.sourceCell,column:item.sourceColumn,merged:item.merged,mergedFrom:item.mergedFrom}}
  }]
 }));
 const enginePlan=createWorkoutEnginePlan({name:"Ethan's Road to 50 Feet",sessions:engineSessions,
  source:{kind:"xlsx",sheet:sheet.name,profile:"ethan-phase-microcycle-weekly-calendar-v1",requiresHumanReview:true}});
 if(enginePlan.schema!=="bfit-workout-engine-plan-v1")return hold("Ethan calendar could not be represented by the shared workout engine");
 return {status:"REVIEW_REQUIRED",profile:"ethan-phase-microcycle-weekly-calendar-v1",sheetName:sheet.name,
  weeks:weekRows,sessions,enginePlan,sourceNotes,
  summary:{weeks:weekRows.length,sessionDays:sessions.length,phases:[...new Set(weekRows.map(x=>x.phase).filter(Boolean))],
   recoveryDays:sessions.filter(x=>x.rowKind==="recovery-day").length,mergedEntries:sessions.filter(x=>x.merged).length},
  authority:"none",saveAuthorized:false,executionAuthorized:false};
}
export function assembleEthanCalendarReviewDraft(review, options = {}) {
 const hold=reason=>({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!review||review.status!=="REVIEW_REQUIRED"||review.authority!=="none"||!Array.isArray(review.sessions))
  return hold("Ethan calendar source is not cleared for review assembly");
 const records=review.sessions.map((item,index)=>{
  const sourceRow=index+2;
  const rest=item.rowKind==="recovery-day";
  const kind=item.classification==="sprint"?"sprint":item.classification==="plyometric"?"plyometric":
   item.classification==="strength"?"strength":item.classification==="mobility-or-isometric"?"mobility":"other";
  const address=item.sourceCell??item.mergedFrom??null;
  const source=[{
   column:item.sourceColumn,header:item.day,field:rest?"dayType":"protocol",raw:item.description,rawValue:item.description,
   rawType:item.rawType??"inlineStr",cellType:item.rawType??"inlineStr",
   address,kind:"literal",formula:item.formula??null
  }];
  const phaseLabel=item.phase?.replace(/\s+/g," ").trim()||null;
  const descriptionLabel=item.description.replace(/\s+/g," ").trim();
  const details={
   section:phaseLabel,sourceLabel:descriptionLabel.length<=500?descriptionLabel:null,plannedPrescription:descriptionLabel.length<=500?descriptionLabel:null,
   keyCue:null,purpose:item.classification,lookupKey:null,plyometricPrescription:null,contactCounts:null,
   additionalFields:{sourceKind:"ethan-weekly-calendar",worksheet:review.sheetName,
    phase:item.phase,microcycle:item.microcycle,cycleWeek:item.cycleWeek,weekNumber:item.weekNumber,
    weekOf:item.weekOf,day:item.day,date:item.date,rowKind:item.rowKind,classification:item.classification,
    merged:item.merged,mergedFrom:item.mergedFrom,sourceColumn:item.sourceColumn,sourceCell:item.sourceCell}
  };
  return {
   sourceRow,sourceId:null,source,phase:phaseLabel,week:String(item.weekNumber),day:item.day,date:item.date,
   session:"Week "+item.weekNumber+" / "+item.day,dayType:rest?"rest":"training",
   exercise:rest?null:(item.description.split(/\r?\n/)[0].slice(0,120)||item.day),metric:null,
   prescription:rest?{}:{kind,role:"main",protocol:item.description,
    notes:"Full coach-authored calendar cell retained verbatim. Structure sets, reps, distance and duration before execution."},
   sourceDetails:rest?null:details,
   issues:item.formula?[{code:"FORMULA_SOURCE_CELL_REQUIRES_REVIEW"}]:rest?[]:[{code:"SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW"}]
  };
 });
 const normalized={disposition:"REVIEW_REQUIRED",sheetName:review.sheetName,headerMap:[],
  rows:records.map(record=>({
   sourceRow:record.sourceRow,disposition:"REVIEW_REQUIRED",fields:{
    phase:record.phase,week:record.week,day:record.day,date:record.date,session:record.session,
    dayType:record.dayType,exercise:record.exercise??"",kind:record.prescription.kind??"",
    role:record.prescription.role??"",protocol:record.prescription.protocol??"",notes:record.prescription.notes??""
   },
   sourceCells:record.source,sourceDetails:record.sourceDetails,issues:record.issues
  })),sourceNotes:review.sourceNotes??[],authority:"none"};
 const assembled=assembleXlsxReviewDraft(normalized,options);
 if(assembled.status!=="REVIEW_REQUIRED")return assembled;
 assembled.draft.sourceLayout="ethan-phase-microcycle-weekly-calendar";
 assembled.draft.sourceProfile=review.profile;
 assembled.draft.sourceSummary=JSON.parse(JSON.stringify(review.summary??{}));
 assembled.draft.requiresReview=true;
 return assembled;
}

export function ethanCalendarInterpreterTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(error){tests.push({name,pass:false,error:String(error)});}};
 const rows=[
  {row:1,hidden:false,cells:["Phase","Microcycle","Cycle Week","Week Number","Week of",...dayNames].map((value,i)=>({address:String.fromCharCode(65+i)+"1",row:1,column:i+1,value,rawType:"inlineStr"}))},
  {row:2,hidden:false,cells:[{address:"A2",row:2,column:1,value:"I | Summer"},{address:"B2",row:2,column:2,value:1},{address:"C2",row:2,column:3,value:1},{address:"D2",row:2,column:4,value:1},{address:"E2",row:2,column:5,value:"2025-05-05"},{address:"F2",row:2,column:6,value:"Max Velocity Sprints\n5x10sec Isometric Circuit"},{address:"L2",row:2,column:12,value:"Yoga / Active Recovery"}]},
  {row:3,hidden:false,cells:[{address:"C3",row:3,column:3,value:2},{address:"D3",row:3,column:4,value:2},{address:"E3",row:3,column:5,value:"2025-05-12"},{address:"F3",row:3,column:6,value:"Track Meet"}]}
 ];
 const sheet={name:"Workout Calendar",hidden:false,rows,mergedRanges:["A2:A3","F2:K2"]};
 check("assembles phase, microcycle and dated weekday cells into standard workout draft",()=>{const review=interpretEthanCalendarWorkbookSheet(sheet);const assembled=assembleEthanCalendarReviewDraft(review);return assembled.status==="REVIEW_REQUIRED"&&assembled.draft.sessions.length>=2&&assembled.draft.sessions.some(session=>session.sourceContext.date==="2025-05-05"&&session.movements.length===1)&&assembled.draft.sessions.some(session=>session.dayType==="rest"&&session.movements.length===0);});
 check("maps every calendar cell to its declared protocol or rest and requires explicit manual block review",()=>{
  const modified=structuredClone(sheet);modified.rows[1].cells[0].value="I\nSummer";
  const r=interpretEthanCalendarWorkbookSheet(modified),a=assembleEthanCalendarReviewDraft(r);
  return a.status==="REVIEW_REQUIRED"&&a.draft.sessions.every(s=>s.sourceContext.phase==="I Summer")&&
    a.draft.sessions.filter(s=>s.dayType==="training").every(s=>s.sourceRows.every(row=>row.reviewIssues.length===1&&row.reviewIssues[0].code==="SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW"))&&
    a.draft.sessions.filter(s=>s.dayType==="rest").every(s=>s.sourceRows.every(row=>row.reviewIssues.length===0))&&
    a.draft.sessions[0].movements[0].sourceDetails.additionalFields.phase==="I\nSummer"&&
    a.draft.sessions[0].movements[0].prescription.protocol.includes("\n");
 });
 check("recognizes phase/microcycle weekly calendar and computes weekday dates",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);return r.status==="REVIEW_REQUIRED"&&r.sessions.some(x=>x.day==="Monday"&&x.date==="2025-05-05")&&r.sessions.some(x=>x.day==="Sunday"&&x.date==="2025-05-11");});
 check("resolves only exact sequential week/date formulas used by the real workbook",()=>{const formulaSheet=structuredClone(sheet);formulaSheet.rows[2].cells.find(cell=>cell.column===4).value=null;formulaSheet.rows[2].cells.find(cell=>cell.column===4).formula="D2+1";formulaSheet.rows[2].cells.find(cell=>cell.column===5).value=null;formulaSheet.rows[2].cells.find(cell=>cell.column===5).formula="E2+7";const r=interpretEthanCalendarWorkbookSheet(formulaSheet);return r.status==="REVIEW_REQUIRED"&&r.sessions.some(x=>x.sourceRow===3&&x.date==="2025-05-12");});
 check("retains sequential week/date formulas as visible source provenance without executing them",()=>{const formulaSheet=structuredClone(sheet);formulaSheet.rows[2].cells.find(cell=>cell.column===4).value=null;formulaSheet.rows[2].cells.find(cell=>cell.column===4).formula="D2+1";formulaSheet.rows[2].cells.find(cell=>cell.column===5).value=null;formulaSheet.rows[2].cells.find(cell=>cell.column===5).formula="E2+7";const r=interpretEthanCalendarWorkbookSheet(formulaSheet),assembled=assembleEthanCalendarReviewDraft(r);return r.sourceNotes.some(n=>n.address==="D3"&&n.text.includes("D2+1")&&n.text.includes("no cached result"))&&r.sourceNotes.some(n=>n.address==="E3"&&n.text.includes("E2+7")&&n.text.includes("no cached result"))&&assembled.draft.sourceNotes.some(n=>n.address==="E3"&&n.text.includes("E2+7"));});
 check("preserves merged weekday cells and original source coordinates",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);const merged=r.sessions.filter(x=>x.sourceRow===2&&x.merged);return merged.length===5&&merged.every(x=>x.mergedFrom==="F2"&&x.description.includes("Max Velocity"));});
 check("retains phase, microcycle, and recovery as separate session context",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);return r.sessions[0].phase==="I | Summer"&&r.sessions[0].microcycle===1&&r.sessions.some(x=>x.rowKind==="recovery-day"&&x.day==="Sunday");});
 check("preserves original prescriptions as review-only coach-authored text",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);const m=r.enginePlan.sessions.find(x=>x.day==="Monday").movements[0];return m.prescription.protocol.includes("5x10sec")&&r.authority==="none"&&!r.saveAuthorized&&!r.executionAuthorized;});
 return tests;
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const results=ethanCalendarInterpreterTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;}
