// Read-only adapter for the single-table College Jumper / daily-column Training Plan.
// Preserves each complete day as one unclassified source record. It deliberately does
// not split compound prescriptions into movements or grant save/execution authority.
const hold = reason => ({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
const clean = value => value == null ? "" : value instanceof Date && Number.isFinite(value.valueOf()) ? value.toISOString().slice(0,10) : String(value).trim();
const dateOnly = value => {
  if(value instanceof Date && Number.isFinite(value.valueOf())) return value.toISOString().slice(0,10);
  if(typeof value==="number" && Number.isFinite(value)) return new Date(Date.UTC(1899,11,30)+Math.round(value)*86400000).toISOString().slice(0,10);
  const s=clean(value); if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if(/^\d{1,6}(?:\.0+)?$/.test(s)){const serial=Number(s);if(Number.isSafeInteger(serial)&&serial>=1&&serial<=2958465)return new Date(Date.UTC(1899,11,30)+serial*86400000).toISOString().slice(0,10);}
  return null;
};
const addDays=(iso,n)=>new Date(Date.parse(iso+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
const expected=["Date","Day","Week","Phase","Primary Session","Ankle / Lower Leg","Sprint Work","Jump / Plyo","Optional Dunk","Recovery","Contacts","Guardrail"];
function cell(sheet,row,column,index){
  const source=index.get(row);
  return source?.cells?.find(c=>c.column===column)??null;
}
function sourceCell(sheet,row,column,index){
  const c=cell(sheet,row,column,index);
  return {address:c?.address??null,column,raw:c?.value??null,formula:c?.formula??null,kind:c?.formula!=null?"formula":c?.rawType==="e"?"error":"literal"};
}
export function isDailyColumnTrainingPlanSheet(sheet){
  if(!sheet||!Array.isArray(sheet.rows))return false;
  const index=new Map(sheet.rows.map(r=>[r.row,r]));
  return sheet.rows.some(row=>row.row>=1&&row.row<=15&&
    expected.every((header,i)=>clean(cell(sheet,row.row,i+1,index)?.value)===header));
}
export function interpretDailyColumnTrainingPlanSheet(sheet){
  if(!sheet||sheet.hidden||!Array.isArray(sheet.rows)) return hold("visible daily-column Training Plan worksheet required");
  if(sheet.rows.some(r=>r.hidden)) return hold("hidden rows require an explicit include/exclude decision");
  if(sheet.hiddenColumns?.some(range=>range.min<=12&&range.max>=1)) return hold("hidden columns in the recognized 12-column source require explicit review");
  const index=new Map(sheet.rows.map(r=>[r.row,r]));
  let headerRow=null, headers=null;
  for(let row=1;row<=15;row++){
    const values=Array.from({length:12},(_,i)=>clean(cell(sheet,row,i+1,index)?.value));
    if(JSON.stringify(values)===JSON.stringify(expected)){headerRow=row;headers=values;break;}
  }
  if(headerRow===null) return hold("daily-column Training Plan headers do not match the recognized 12-column schema");
  const rows=sheet.rows.filter(r=>r.row>headerRow&&r.cells.some(c=>c.column>=1&&c.column<=12&&(c.value!=null||c.formula!=null))).sort((a,b)=>a.row-b.row);
  if(rows.length!==58) return hold("daily-column source must contain exactly 58 dated rows: two re-entry days plus 56 program days");
  if(rows.some((r,i)=>r.row!==headerRow+1+i)) return hold("blank or missing rows inside the 58-day schedule require review");
  const parsed=[];
  for(const r of rows){
    const cells=Array.from({length:12},(_,i)=>sourceCell(sheet,r.row,i+1,index));
    if(cells.some(c=>c.kind!=="literal")) return hold("formula/error content requires review at source row "+r.row);
    const date=dateOnly(cells[0].raw);
    if(!date) return hold("invalid date at source row "+r.row);
    const day=clean(cells[1].raw);
    const week=clean(cells[2].raw);
    const contacts=cells[10].raw;
    if(contacts!=="" && (!Number.isFinite(Number(contacts))||Number(contacts)<0)) return hold("invalid contact count at source row "+r.row);
    parsed.push({sourceRow:r.row,date,day,week,phase:clean(cells[3].raw),primarySession:clean(cells[4].raw),ankleLowerLeg:clean(cells[5].raw),sprintWork:clean(cells[6].raw),jumpPlyo:clean(cells[7].raw),optionalDunk:clean(cells[8].raw),recovery:clean(cells[9].raw),contacts:contacts===""?null:Number(contacts),guardrail:clean(cells[11].raw),source:cells});
  }
  for(let i=1;i<parsed.length;i++) if(parsed[i].date!==addDays(parsed[i-1].date,1)) return hold("daily-column dates are not consecutive at source row "+parsed[i].sourceRow);
  if(parsed[0].day!=="R1"||parsed[1].day!=="R2") return hold("the first two rows must be explicitly identified as re-entry days R1 and R2");
  for(let i=0;i<56;i++) if(parsed[i+2].day!==String(i+1)) return hold("expected numbered program day "+(i+1)+" at source row "+parsed[i+2].sourceRow);
  const preparatoryDays=parsed.slice(0,2);
  const programDays=parsed.slice(2);
  const masterSchedule=programDays.map(d=>({
    sourceRow:d.sourceRow,date:d.date,day:"Day "+d.day,trainingWeek:"Week "+d.week,phase:d.phase,
    mainSession:d.primarySession,hipPm:d.ankleLowerLeg,footballIq:null,guardrail:d.guardrail,
    source:d.source.slice(0,6).concat(d.source.slice(11,12))
  }));
  const dailyDetails=programDays.map(d=>({
    sourceRow:d.sourceRow,date:d.date,day:"Day "+d.day,order:1,section:"Main",
    rowKind:"unclassified-session-content",exerciseOrDrill:d.primarySession||"Daily training prescription",
    prescriptionText:null,keyCue:null,purpose:"Compound daily-column source row; keep all training categories together for explicit human review.",
    lookupKey:null,plyometricPrescription:d.jumpPlyo||null,
    contactCounts:{primerLow:null,development:null,bilateral:null,unilateral:null,moderatePlus:null,total:d.contacts},
    additionalFields:{
      "Ankle / Lower Leg":d.ankleLowerLeg,"Sprint Work":d.sprintWork,"Jump / Plyo":d.jumpPlyo,
      "Optional Dunk":d.optionalDunk,"Recovery":d.recovery,"Guardrail":d.guardrail,
      "Contacts":d.contacts,"Day":d.day,"Week":d.week,"Phase":d.phase
    },
    requiresHumanClassification:true,source:d.source
  }));
  const weeklyContacts={};
  for(const d of programDays){const key=String(d.week);weeklyContacts[key]=(weeklyContacts[key]??0)+(d.contacts??0);}
  return {
    status:"REVIEW_REQUIRED",profile:"daily-column-training-plan-v1",sheetName:sheet.name,
    anchorDate:programDays[0].date,masterSchedule,dailyDetails,preparatoryDays,
    summary:{masterDays:56,detailRows:56,reentryDays:2,exerciseCandidates:0,mobilityCandidates:0,sessionFocusRows:0,guardrailRows:0,coachingInstructionRows:0,unclassifiedRows:56,contactSummaryRows:programDays.filter(d=>d.contacts!==null).length,weeklyContacts},
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}
function testSheet(){
  const rows=[];const put=(row,column,value)=>{let r=rows.find(x=>x.row===row);if(!r)rows.push(r={row,hidden:false,cells:[]});r.cells.push({row,column,address:String.fromCharCode(64+column)+row,value,formula:null,rawType:typeof value==="number"?"n":"inlineStr"});};
  expected.forEach((v,i)=>put(3,i+1,v));
  for(let i=0;i<58;i++){const n=i<2?"R"+(i+1):String(i-1);const row=4+i;const date=addDays("2026-10-03",i);[date,n,i<2?0:Math.ceil((i-1)/7),i<2?"Re-entry / Week 0":"Phase "+Math.ceil((i-1)/14),"Primary "+n,"Ankle "+n,"Sprint "+n,"Plyo "+n,"Dunk "+n,"Recovery "+n,i===0?0:12,"Guardrail "+n].forEach((v,j)=>put(row,j+1,v));}
  return {name:"Training Plan",hidden:false,rows};
}
export function runDailyColumnTrainingPlanTests(){
  const r=interpretDailyColumnTrainingPlanSheet(testSheet());
  const tests=[
    ["recognizes 12-column daily format",r.status==="REVIEW_REQUIRED"&&r.profile==="daily-column-training-plan-v1"],
    ["detects the exact daily-column schema for browser routing",isDailyColumnTrainingPlanSheet(testSheet())],
    ["does not claim unrelated worksheets match the daily-column schema",!isDailyColumnTrainingPlanSheet({name:"Jumpers",rows:[{row:1,cells:[{column:1,value:"Monday"}]}]})],
    ["resolves Excel date serials",dateOnly(46300)==="2026-10-05"],
    ["preserves 56 numbered days and two re-entry days",r.masterSchedule?.length===56&&r.preparatoryDays?.length===2&&r.summary.reentryDays===2],
    ["keeps compound prescriptions unclassified",r.dailyDetails?.length===56&&r.dailyDetails.every(x=>x.rowKind==="unclassified-session-content"&&x.requiresHumanClassification)],
    ["preserves each source category and contacts",r.dailyDetails?.[0]?.additionalFields?.["Ankle / Lower Leg"]==="Ankle 1"&&r.dailyDetails?.[0]?.additionalFields?.["Sprint Work"]==="Sprint 1"&&r.dailyDetails?.[0]?.contactCounts.total===12],
    ["retains source cell provenance",r.dailyDetails?.[0]?.source?.length===12&&r.dailyDetails?.[0]?.source?.[0]?.address==="A6"],
    ["grants no save or execution authority",r.authority==="none"&&r.saveAuthorized===false&&r.executionAuthorized===false],
    ["holds missing rows",interpretDailyColumnTrainingPlanSheet({...testSheet(),rows:testSheet().rows.slice(0,-1)}).status==="HOLD"],
    ["holds hidden source columns",interpretDailyColumnTrainingPlanSheet({...testSheet(),hiddenColumns:[{min:11,max:11}]}).status==="HOLD"]
  ];
  return tests.map(([name,pass])=>({name,pass}));
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const r=runDailyColumnTrainingPlanTests();console.log(JSON.stringify(r,null,2));if(r.some(x=>!x.pass))process.exitCode=1;}
