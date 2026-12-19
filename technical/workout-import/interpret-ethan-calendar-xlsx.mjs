import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";

const text=value=>value==null?"":String(value).trim();
const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const validDate=value=>typeof value==="string"&&/^\\d{4}-\\d{2}-\\d{2}$/.test(value)&&
 Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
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
  const match=/^([A-Z]{1,3})([1-9]\\d*):([A-Z]{1,3})([1-9]\\d*)$/.exec(range);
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
 const sessions=[],weekRows=[],sourceNotes=[];
 for(const row of sheet.rows){
  if(row.row===1)continue;
  const weekCell=valueAt(row.row,4),dateCell=valueAt(row.row,5);
  const weekNumber=Number(weekCell?.value),weekOf=text(dateCell?.value);
  if(!Number.isSafeInteger(weekNumber)||weekNumber<1||!validDate(weekOf)){
   const hasDays=Array.from({length:7},(_,i)=>text(valueAt(row.row,i+6)?.value)).some(Boolean);
   if(hasDays)return hold("calendar row "+row.row+" has workout content but lacks a safely resolved week number or Monday date");
   continue;
  }
  const phase=text(valueAt(row.row,1)?.value)||null;
  const microcycle=Number.isFinite(Number(valueAt(row.row,2)?.value))?Number(valueAt(row.row,2)?.value):null;
  const cycleWeek=Number.isFinite(Number(valueAt(row.row,3)?.value))?Number(valueAt(row.row,3)?.value):null;
  weekRows.push({sourceRow:row.row,phase,microcycle,cycleWeek,weekNumber,weekOf});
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
   name:item.description.split(/\\r?\\n/)[0].slice(0,120)||item.day,
   kind:"other",role:"main",prescription:{protocol:item.description,notes:"Full coach-authored calendar cell preserved verbatim; review and structure the prescription before execution."},
   sourceDetails:{sourceKind:"ethan-weekly-calendar",description:item.description,classification:item.classification,
    phase:item.phase,microcycle:item.microcycle,cycleWeek:item.cycleWeek,weekNumber:item.weekNumber,weekOf:item.weekOf,
    source:{sheet:sheet.name,row:item.sourceRow,cell:item.sourceCell,column:item.sourceColumn,merged:item.merged,mergedFrom:item.mergedFrom}}
  }]
 }));
 const enginePlan=createWorkoutEnginePlan({name:"Ethan's Road to 50 Feet",sessions:engineSessions,
  source:{kind:"xlsx",sheet:sheet.name,profile:"ethan-phase-microcycle-weekly-calendar-v1",requiresHumanReview:true}});
 if(enginePlan.status!=="REVIEW_REQUIRED")return hold("Ethan calendar could not be represented by the shared workout engine");
 return {status:"REVIEW_REQUIRED",profile:"ethan-phase-microcycle-weekly-calendar-v1",sheetName:sheet.name,
  weeks:weekRows,sessions,enginePlan,
  summary:{weeks:weekRows.length,sessionDays:sessions.length,phases:[...new Set(weekRows.map(x=>x.phase).filter(Boolean))],
   recoveryDays:sessions.filter(x=>x.rowKind==="recovery-day").length,mergedEntries:sessions.filter(x=>x.merged).length},
  authority:"none",saveAuthorized:false,executionAuthorized:false};
}
export function ethanCalendarInterpreterTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(error){tests.push({name,pass:false,error:String(error)});}};
 const rows=[
  {row:1,hidden:false,cells:["Phase","Microcycle","Cycle Week","Week Number","Week of",...dayNames].map((value,i)=>({address:String.fromCharCode(65+i)+"1",row:1,column:i+1,value,rawType:"inlineStr"}))},
  {row:2,hidden:false,cells:[{address:"A2",row:2,column:1,value:"I | Summer"},{address:"B2",row:2,column:2,value:1},{address:"C2",row:2,column:3,value:1},{address:"D2",row:2,column:4,value:1},{address:"E2",row:2,column:5,value:"2025-05-05"},{address:"F2",row:2,column:6,value:"Max Velocity Sprints\\n5x10sec Isometric Circuit"},{address:"L2",row:2,column:12,value:"Yoga / Active Recovery"}]},
  {row:3,hidden:false,cells:[{address:"C3",row:3,column:3,value:2},{address:"D3",row:3,column:4,value:2},{address:"E3",row:3,column:5,value:"2025-05-12"},{address:"F3",row:3,column:6,value:"Track Meet"}]}
 ];
 const sheet={name:"Workout Calendar",hidden:false,rows,mergedRanges:["A2:A3","F2:K2"]};
 check("recognizes phase/microcycle weekly calendar and computes weekday dates",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);return r.status==="REVIEW_REQUIRED"&&r.sessions.some(x=>x.day==="Monday"&&x.date==="2025-05-05")&&r.sessions.some(x=>x.day==="Sunday"&&x.date==="2025-05-11");});
 check("preserves merged weekday cells and original source coordinates",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);const merged=r.sessions.filter(x=>x.sourceRow===2&&x.merged);return merged.length===5&&merged.every(x=>x.mergedFrom==="F2"&&x.description.includes("Max Velocity"));});
 check("retains phase, microcycle, and recovery as separate session context",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);return r.sessions[0].phase==="I | Summer"&&r.sessions[0].microcycle===1&&r.sessions.some(x=>x.rowKind==="recovery-day"&&x.day==="Sunday");});
 check("preserves original prescriptions as review-only coach-authored text",()=>{const r=interpretEthanCalendarWorkbookSheet(sheet);const m=r.enginePlan.sessions.find(x=>x.day==="Monday").movements[0];return m.prescription.protocol.includes("5x10sec")&&r.authority==="none"&&!r.saveAuthorized&&!r.executionAuthorized;});
 return tests;
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const results=ethanCalendarInterpreterTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;}
