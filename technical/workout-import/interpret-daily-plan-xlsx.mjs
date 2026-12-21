import { assembleReviewDraft } from "./assemble-review-draft.mjs";
import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
// Review-only interpreter for the simple 56-day "Training Plan" workbook.
const text=value=>value==null?"":String(value).trim();
const dateOnly=value=>{
 if(typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)){const d=new Date(value+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===value?value:null;}
 if(value instanceof Date&&Number.isFinite(value.valueOf()))return value.toISOString().slice(0,10);
 return null;
};
const addDays=(iso,n)=>new Date(Date.parse(iso+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
const dayName=iso=>new Intl.DateTimeFormat("en-US",{weekday:"long",timeZone:"UTC"}).format(new Date(iso+"T00:00:00Z"));
const get=(sheet,row,col)=>sheet.rows.find(item=>item.row===row)?.cells.find(cell=>cell.column===col)??null;
function interpretBfitDailyProgramSheet(sheet){
 const hold=reason=>({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
 const dataRows=sheet.rows.filter(row=>row.row>4&&row.cells.some(cell=>text(cell.value)));
 if(!dataRows.length||dataRows.length>365)return hold("daily program must contain between 1 and 365 dated rows");
 if(dataRows[0].row!==5||dataRows.some((row,index)=>row.row!==index+5))return hold("daily program rows are missing or out of order");
 const sourceNotes=sheet.rows.filter(row=>row.row<4).flatMap(row=>(row.cells??[]).filter(cell=>text(cell.value)).map(cell=>({sourceBlock:0,sourceRow:row.row,worksheet:sheet.name,address:cell.address??null,style:row.row===1?"Worksheet title":"Worksheet context",text:text(cell.value)})));
 const days=[];
 let previousDate=null,previousWeek=-1;
 for(let index=0;index<dataRows.length;index++){
  const row=dataRows[index];
  const cells=Array.from({length:8},(_,i)=>get(sheet,row.row,i+1));
  if(cells.some(cell=>cell?.formula!=null||cell?.rawType==="e"))return hold("formula or error inside daily program at row "+row.row);
  const values=cells.map(cell=>cell?.value??null);
  const date=dateOnly(values[0]);
  if(!date)return hold("literal program date is missing or invalid at A"+row.row);
  if(index===0)previousDate=date;
  else if(date!==addDays(previousDate,1))return hold("daily program dates are not consecutive at row "+row.row);
  const expectedDay=dayName(date);
  const day=text(values[1]);
  if(!day||day.toLowerCase()!==expectedDay.toLowerCase())return hold("weekday label conflicts with date at row "+row.row);
  const week=Number(values[2]);
  if(!Number.isSafeInteger(week)||week<0||week<previousWeek)return hold("training week is missing, invalid, or moves backward at row "+row.row);
  const phase=text(values[3]);
  const mainSession=text(values[4]);
  const hipPm=text(values[5]);
  const skillTask=text(values[6]);
  const guardrail=text(values[7]);
  if(!phase)return hold("training phase is missing at row "+row.row);
  if(!mainSession&&!hipPm)return hold("daily row contains no workout instructions at row "+row.row);
  const dayType=/\b(recovery|rest|off)\b/i.test(mainSession)?"recovery":"training";
  days.push({
   dayNumber:index+1,date,week,phase,day:expectedDay,dayType,
   mainSession:mainSession||null,mobilityFocus:hipPm||null,skillTask:skillTask||null,
   coachingCue:guardrail||null,guardrail:guardrail||null,
   contentKind:dayType==="training"?"composite-session-instruction":"recovery-instruction",
   requiresHumanClassification:true,
   source:cells.map(cell=>({address:cell?.address??null,raw:cell?.value??null,formula:cell?.formula??null,rawType:cell?.rawType??null}))
  });
  previousDate=date;previousWeek=week;
 }
 const engineSessions=days.map(day=>({
  label:"Week "+day.week+" · "+day.phase+" · Day "+day.dayNumber+" · "+day.day,
  date:day.date,week:day.week,sessionType:day.dayType,
  movements:[
   ...(day.mainSession?[{name:day.mainSession.replace(/\s+/g," ").slice(0,160),kind:"other",role:day.dayType==="training"?"main":"recovery",
    prescription:{notes:day.guardrail??null,purpose:day.contentKind},
    cues:day.guardrail??null,sourceDetails:{source:day.source,phase:day.phase,trainingWeek:day.week,skillTask:day.skillTask,guardrail:day.guardrail,requiresHumanClassification:true}}]:[]),
   ...(day.mobilityFocus?[{name:day.mobilityFocus.replace(/\s+/g," ").slice(0,160),kind:"other",role:"mobility",
    prescription:{notes:day.mobilityFocus},sourceDetails:{source:day.source,phase:day.phase,trainingWeek:day.week,contentKind:"hip-pm-instruction"}}]:[])
  ]
 }));
 const enginePlan=createWorkoutEnginePlan({name:"BFIT daily training plan",sessions:engineSessions,
  source:{kind:"xlsx",sheet:sheet.name,profile:"bfit-daily-program-v1",programStart:days[0].date,requiresHumanReview:true}});
 if(enginePlan.schema!=="bfit-workout-engine-plan-v1")return hold("daily program could not be represented in the shared workout engine review contract");
 return {status:"REVIEW_REQUIRED",profile:"bfit-daily-program-v1",sheetName:sheet.name,programStart:days[0].date,programDays:days.length,days,enginePlan,sourceNotes,
  summary:{trainingDays:days.filter(day=>day.dayType==="training").length,recoveryDays:days.filter(day=>day.dayType==="recovery").length,engineSessions:engineSessions.length},
  authority:"none",saveAuthorized:false,executionAuthorized:false};
}

export function interpretDailyPlanWorkbookSheet(sheet,workbook){
 const hold=reason=>({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!sheet||sheet.hidden||!Array.isArray(sheet.rows))return hold("daily plan sheet required");
 if(sheet.rows.some(row=>row.hidden))return hold("hidden source rows require explicit review");
 const headers=Array.from({length:8},(_,i)=>text(get(sheet,4,i+1)?.value));
 const extraSourceCell=sheet.rows.filter(row=>row.row>4).flatMap(row=>row.cells).find(cell=>cell.column>8&&(text(cell.value)!==""||cell.formula!=null));
 if(extraSourceCell)return hold("unrecognized populated daily-plan source column "+extraSourceCell.address+" requires explicit mapping");
 const bfitExpected=["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"];
 if(JSON.stringify(headers)===JSON.stringify(bfitExpected))return interpretBfitDailyProgramSheet(sheet);
 if(!workbook?.sheets)return hold("daily plan and workbook context required");
 const expected=["Day #","Date","Week","Day","Type","Main Session","Mobility Focus","Coaching Cue"];
 if(JSON.stringify(headers)!==JSON.stringify(expected))return hold("not a recognized daily-plan layout");
 const settings=workbook.sheets.find(item=>item.name==="Settings");
 const startDate=dateOnly(get(settings,5,2)?.value);
 const programDays=Number(get(settings,6,2)?.value);
 if(!startDate||!Number.isSafeInteger(programDays)||programDays<1||programDays>365)return hold("program start or duration is missing or invalid in Settings");
 const sourceNotes=sheet.rows.filter(row=>row.row<4).flatMap(row=>(row.cells??[]).filter(cell=>text(cell.value)).map(cell=>({sourceBlock:0,sourceRow:row.row,worksheet:sheet.name,address:cell.address??null,style:row.row===1?"Worksheet title":"Worksheet context",text:text(cell.value)})));
 const settingsNote=(row,label)=>{const cell=get(settings,row,2),value=text(cell?.value);if(value)sourceNotes.push({sourceBlock:1,sourceRow:row,worksheet:settings.name,address:cell.address??"B"+row,style:"Settings context",text:label+": "+value});};
 sourceNotes.push({sourceBlock:1,sourceRow:5,worksheet:settings.name,address:get(settings,5,2)?.address??"B5",style:"Program setting",text:"Program start: "+startDate});
 sourceNotes.push({sourceBlock:1,sourceRow:6,worksheet:settings.name,address:get(settings,6,2)?.address??"B6",style:"Program setting",text:"Program days: "+programDays});
 settingsNote(11,"Client data policy");settingsNote(12,"Marketing disclosure");
 const days=[];
 const trailingPlanRow=sheet.rows.find(row=>row.row>=5+programDays&&row.cells.some(cell=>cell.column<=8&&(text(cell.value)!==""||cell.formula!=null)));
 if(trailingPlanRow)return hold("populated content continues beyond the declared "+programDays+"-day plan at row "+trailingPlanRow.row);
 for(let row=5;row<5+programDays;row++){
  const cells=Array.from({length:8},(_,i)=>get(sheet,row,i+1));
  const values=cells.map(cell=>cell?.value??null);
  const dayNumber=Number(values[0]);
  if(dayNumber!==row-4)return hold("day numbering is missing or out of order at row "+row);
  const expectedDate=addDays(startDate,dayNumber-1);
  const dateCell=cells[1],dateFormula=text(dateCell?.formula).replace(/^=/,"");
  const allowedDateFormula="Settings!$B$5+A"+row+"-1";
  let date=null;
  if(dateCell?.formula!=null){
   if(dateFormula!==allowedDateFormula)return hold("unsupported date formula at row "+row);
   date=expectedDate;
  }else date=dateOnly(values[1]);
  if(date!==expectedDate)return hold("date does not match the literal program start and day sequence at row "+row);
  const type=text(values[4]).toUpperCase();
  if(!["TRAIN","RECOVERY","REST","OFF"].includes(type))return hold("unrecognized plan type at row "+row);
  const dayFormula=text(cells[3]?.formula).replace(/^=/,"");
  const expectedDay=dayName(date);
  const dayFormulaAllowed=dayFormula==='TEXT(B'+row+',"ddd")';
  const dayValue=dayFormulaAllowed?expectedDay:text(values[3]);
  if(cells[3]?.formula!=null&&!dayFormulaAllowed)return hold("unsupported weekday formula at row "+row);
  if(dayValue&&dayValue.toLowerCase()!==expectedDay.toLowerCase()&&dayValue.slice(0,3).toLowerCase()!==expectedDay.slice(0,3).toLowerCase())return hold("weekday label conflicts with date at row "+row);
  if(cells.slice(4).some(cell=>cell?.formula!=null||cell?.rawType==="e"))return hold("formula or error inside plan instructions at row "+row);
  days.push({
   dayNumber,date,week:Number(values[2])||Math.ceil(dayNumber/7),day:expectedDay,
   dayType:type==="TRAIN"?"training": "recovery",
   mainSession:text(values[5])||null,mobilityFocus:text(values[6])||null,coachingCue:text(values[7])||null,
   contentKind:type==="TRAIN"?"composite-session-instruction":"recovery-instruction",
   requiresHumanClassification:type==="TRAIN",
   source:cells.map(cell=>({address:cell?.address??null,raw:cell?.value??null,formula:cell?.formula??null,rawType:cell?.rawType??null}))
  });
 }
 const engineSessions=days.map(day=>({
  label:"Day "+day.dayNumber+" · "+day.day+" · "+day.dayType,
  date:day.date,week:day.week,sessionType:day.dayType,
  movements:[
   ...(day.mainSession?[{name:day.mainSession,kind:"other",role:day.dayType==="training"?"main":"recovery",
    prescription:{notes:day.coachingCue??null,purpose:day.contentKind},
    cues:day.coachingCue??null,sourceDetails:{source:day.source,requiresHumanClassification:day.requiresHumanClassification}}]:[]),
   ...(day.mobilityFocus?[{name:day.mobilityFocus,kind:"other",role:"mobility",
    prescription:{notes:day.mobilityFocus},sourceDetails:{source:day.source,contentKind:"mobility-focus"}}]:[])
  ]
 }));
 const enginePlan=createWorkoutEnginePlan({name:"56-day training plan",sessions:engineSessions,
  source:{kind:"xlsx",sheet:sheet.name,profile:"daily-plan-56-day-v1",programStart:startDate,requiresHumanReview:true}});
 if(enginePlan.schema!=="bfit-workout-engine-plan-v1")return hold("daily plan could not be represented in the shared workout engine review contract");
 return {status:"REVIEW_REQUIRED",profile:"daily-plan-56-day-v1",sheetName:sheet.name,programStart:startDate,programDays,days,enginePlan,sourceNotes,
  summary:{trainingDays:days.filter(day=>day.dayType==="training").length,recoveryDays:days.filter(day=>day.dayType==="recovery").length,engineSessions:engineSessions.length},
  authority:"none",saveAuthorized:false,executionAuthorized:false};
}
export function assembleDailyPlanReviewDraft(review){
 const hold=reason=>({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!review||review.status!=="REVIEW_REQUIRED"||!Array.isArray(review.days))return hold("Daily-plan source is not cleared for review assembly");
 const bfitLayout=review.profile==="bfit-daily-program-v1";
 const records=[];let sourceRow=2;
 const colName=n=>{let s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
 const kindOf=value=>{const s=value.toLowerCase();if(/jump|plyo|bound|hop|pogo/.test(s))return "plyometric";if(/sprint|run|acceleration/.test(s))return "sprint";if(/strength|squat|deadlift|press|row|lift/.test(s))return "strength";if(/mobility|hip|stretch|yoga/.test(s))return "mobility";return "other";};
 for(const day of review.days){
  const session=bfitLayout?["Week "+day.week,day.phase,"Day "+day.dayNumber+" · "+day.day].filter(Boolean).join(" · "):"Day "+day.dayNumber+" · "+day.day;
  const add=(value,section,column,role,kind)=>{
   if(!value)return;
   const row=day.sourceRow??day.dayNumber+(bfitLayout?4:4);
   const sourceCell=day.source?.[column-1]??{};
   const address=sourceCell.address??(colName(column)+row);
   const rawType=sourceCell.rawType??"inlineStr";
   const source=[{column,header:section,raw:value,rawValue:value,rawType,cellType:rawType,address,kind:"literal",formula:null}];
   const details={section,sourceLabel:value,plannedPrescription:value,keyCue:day.coachingCue??null,
    purpose:day.contentKind,lookupKey:null,plyometricPrescription:null,contactCounts:null,
    additionalFields:{sourceKind:bfitLayout?"bfit-daily-program":"daily-plan-56-day",dayNumber:day.dayNumber,date:day.date,week:day.week,trainingWeek:day.week,day:day.day,phase:day.phase??null,
     planType:day.dayType,skillTask:day.skillTask??null,guardrail:day.guardrail??day.coachingCue??null,source:day.source,requiresHumanClassification:day.requiresHumanClassification}};
   records.push({sourceRow:sourceRow++,sourceId:null,source,phase:day.phase??null,week:String(day.week),day:day.day,date:day.date,session,
    exercise:value.replace(/\s+/g," ").slice(0,120),metric:null,role,kind,group:null,dayType:day.dayType??"training",
    prescription:{kind,role,protocol:value,notes:day.coachingCue??day.guardrail??null,purpose:day.contentKind},sourceDetails:details,reviewIssues:[]});
  };
  add(day.mainSession,"Main session",bfitLayout?5:6,day.dayType==="recovery"?"recovery":"main",bfitLayout?"other":kindOf(day.mainSession??""));
  add(day.mobilityFocus,bfitLayout?"Hip / PM":"Mobility focus",bfitLayout?6:7,"recovery",bfitLayout?"other":"mobility");
 }
 if(!records.length)return hold("Daily plan contains no workout instructions");
 const assembled=assembleReviewDraft({version:"bfit-import-preview-v1",mode:"prescription",authority:"none",disposition:"REVIEW_REQUIRED",records,blankRows:[],issues:[]});
 if(assembled.status!=="REVIEW_REQUIRED")return assembled;
 assembled.draft.sourceKind="xlsx";assembled.draft.sourceLayout=bfitLayout?"bfit-daily-program":"daily-plan-56-day";
 assembled.draft.sourceNotes=[...(review.sourceNotes??[])];
  if(!assembled.draft.sourceNotes.some(note=>note.style==="Program setting"&&note.address==="B5"))assembled.draft.sourceNotes.push({sourceBlock:0,style:"Daily plan",text:"Program start "+review.programStart+" · "+review.programDays+" planned days"});
 if(bfitLayout)for(const day of review.days){
  const sourceRow=day.dayNumber+4;
  if(day.skillTask)assembled.draft.sourceNotes.push({sourceRow,style:"Madden / Football IQ",text:day.skillTask});
  if(day.guardrail)assembled.draft.sourceNotes.push({sourceRow,style:"Guardrail",text:day.guardrail});
 }
 assembled.draft.sourceRowCount=records.length;assembled.draft.requiresReview=true;
 return assembled;
}

export function dailyPlanInterpreterTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(error){tests.push({name,pass:false,error:String(error)});}};
 const settings={name:"Settings",hidden:false,rows:[{row:5,hidden:false,cells:[{address:"B5",row:5,column:2,value:"2026-07-06",rawType:"inlineStr",formula:null}]},{row:6,hidden:false,cells:[{address:"B6",row:6,column:2,value:56,rawType:"n",formula:null}]},{row:11,hidden:false,cells:[{address:"B11",row:11,column:2,value:"Sample / fictional only",rawType:"inlineStr",formula:null}]},{row:12,hidden:false,cells:[{address:"B12",row:12,column:2,value:"Illustrative example. Not actual client results.",rawType:"inlineStr",formula:null}]}]};
 const headers=["Day #","Date","Week","Day","Type","Main Session","Mobility Focus","Coaching Cue"];
 const rows=[{row:1,hidden:false,cells:[{address:"A1",row:1,column:1,value:"56-DAY TRAINING PLAN | FICTIONAL EXAMPLE",rawType:"inlineStr",formula:null}]},{row:2,hidden:false,cells:[{address:"A2",row:2,column:1,value:"Illustrative example. Not actual client results.",rawType:"inlineStr",formula:null}]},{row:4,hidden:false,cells:headers.map((value,i)=>({address:String.fromCharCode(65+i)+"4",row:4,column:i+1,value,rawType:"inlineStr",formula:null}))}];
 for(let day=1;day<=56;day++){const row=day+4,date=addDays("2026-07-06",day-1),type=day%2?"TRAIN":"RECOVERY";rows.push({row,hidden:false,cells:[
  {address:"A"+row,row,column:1,value:day,rawType:"n",formula:null},
  {address:"B"+row,row,column:2,value:null,rawType:"n",formula:"Settings!$B$5+A"+row+"-1"},
  {address:"C"+row,row,column:3,value:Math.ceil(day/7),rawType:"n",formula:null},
  {address:"D"+row,row,column:4,value:null,rawType:"str",formula:'TEXT(B'+row+',"ddd")'},
  {address:"E"+row,row,column:5,value:type,rawType:"inlineStr",formula:null},
  {address:"F"+row,row,column:6,value:type==="TRAIN"?"Full body A: squat, row, push": "Walk or active recovery",rawType:"inlineStr",formula:null},
  {address:"G"+row,row,column:7,value:"Warm-up + movement control",rawType:"inlineStr",formula:null},
  {address:"H"+row,row,column:8,value:"Quality over load",rawType:"inlineStr",formula:null}
 ]});}
 const sheet={name:"Training Plan",hidden:false,rows};
 const workbook={sheets:[settings]};
 const bfitHeaders=["Date","Day","Training Week","Phase","Main Session","Hip / PM","Madden / Football IQ","Guardrail"];
 const bfitRows=[{row:1,hidden:false,cells:[{address:"A1",row:1,column:1,value:"Current Training Plan",rawType:"inlineStr",formula:null}]},{row:2,hidden:false,cells:[{address:"A2",row:2,column:1,value:"Current source of truth. Four re-entry days precede the numbered plan.",rawType:"inlineStr",formula:null}]},{row:4,hidden:false,cells:bfitHeaders.map((value,i)=>({address:String.fromCharCode(65+i)+"4",row:4,column:i+1,value,rawType:"inlineStr",formula:null}))}];
 for(let day=1;day<=56;day++){
  const row=day+4,date=addDays("2026-10-01",day-1),week=day<=4?0:Math.ceil((day-4)/7);
  const phase=week===0?"Re-entry":"Training phase "+week;
  const type=day===1?"Recovery only. No catch-up workout.":"Main session: strength circuit 3x5 and controlled conditioning.";
  bfitRows.push({row,hidden:false,cells:[
   {address:"A"+row,row,column:1,value:date,rawType:"inlineStr",formula:null},
   {address:"B"+row,row,column:2,value:dayName(date),rawType:"inlineStr",formula:null},
   {address:"C"+row,row,column:3,value:week,rawType:"n",formula:null},
   {address:"D"+row,row,column:4,value:phase,rawType:"inlineStr",formula:null},
   {address:"E"+row,row,column:5,value:type,rawType:"inlineStr",formula:null},
   {address:"F"+row,row,column:6,value:"Hip / PM: mobility circuit 2x6",rawType:"inlineStr",formula:null},
   {address:"G"+row,row,column:7,value:day%2?"Optional skill review 5-10 min":"",rawType:"inlineStr",formula:null},
   {address:"H"+row,row,column:8,value:"Keep the session controlled and repeatable.",rawType:"inlineStr",formula:null}
  ]});
 }
 const bfitSheet={name:"Training Plan",hidden:false,rows:bfitRows};
 const bfitReview=interpretDailyPlanWorkbookSheet(bfitSheet,{sheets:[]});
 const bfitAssembly=assembleDailyPlanReviewDraft(bfitReview);
 check("recognizes 56-day daily plan and resolves only exact date formulas",()=>{const r=interpretDailyPlanWorkbookSheet(sheet,workbook);return r.status==="REVIEW_REQUIRED"&&r.days.length===56&&r.days[0].date==="2026-07-06"&&r.days[1].day==="Tuesday"&&r.enginePlan.schema==="bfit-workout-engine-plan-v1"&&r.enginePlan.sessions.length===56;});
 check("preserves worksheet title and Settings policy/disclosure as source notes",()=>{const r=assembleDailyPlanReviewDraft(interpretDailyPlanWorkbookSheet(sheet,workbook));return r.draft.sourceNotes.some(n=>n.worksheet==="Training Plan"&&n.address==="A1"&&n.text.includes("FICTIONAL EXAMPLE"))&&r.draft.sourceNotes.some(n=>n.worksheet==="Settings"&&n.address==="B11"&&n.text.includes("fictional"))&&r.draft.sourceNotes.some(n=>n.worksheet==="Settings"&&n.address==="B12"&&n.text.includes("Not actual client results"));});
 check("preserves All-In-One worksheet title and row-2 context",()=>bfitAssembly.draft.sourceNotes.some(n=>n.worksheet==="Training Plan"&&n.address==="A1"&&n.text.includes("Current Training Plan"))&&bfitAssembly.draft.sourceNotes.some(n=>n.worksheet==="Training Plan"&&n.address==="A2"&&n.text.includes("Current source of truth")));
 check("assembles simple 56-day plan into standard day sessions with mobility rows",()=>{const r=interpretDailyPlanWorkbookSheet(sheet,workbook);const assembled=assembleDailyPlanReviewDraft(r);return assembled.status==="REVIEW_REQUIRED"&&assembled.draft.sessions.length===56&&assembled.draft.sessions.some(s=>s.movements.some(m=>m.kind==="mobility"));});
 check("keeps composite training instruction separate from recovery instruction",()=>{const r=interpretDailyPlanWorkbookSheet(sheet,workbook);return r.days[0].contentKind==="composite-session-instruction"&&r.days[1].contentKind==="recovery-instruction";});
 check("rejects changed date formula instead of evaluating it",()=>{const bad=structuredClone(sheet);bad.rows.find(row=>row.row===5).cells.find(cell=>cell.column===2).formula="TODAY()";return interpretDailyPlanWorkbookSheet(bad,workbook).status==="HOLD";});
 check("holds populated workout rows beyond the declared program duration",()=>{const extra=structuredClone(sheet);extra.rows.push({row:61,hidden:false,cells:[{address:"A61",row:61,column:1,value:57,rawType:"n",formula:null},{address:"F61",row:61,column:6,value:"Additional session not included in Settings duration",rawType:"inlineStr",formula:null}]});return interpretDailyPlanWorkbookSheet(extra,workbook).status==="HOLD";});
 check("does not grant persistence or execution authority",()=>{const r=interpretDailyPlanWorkbookSheet(sheet,workbook);return r.authority==="none"&&!r.saveAuthorized&&!r.executionAuthorized;});
 check("recognizes All-In-One daily schedule with consecutive source dates and explicit week zero",()=>bfitReview.status==="REVIEW_REQUIRED"&&bfitReview.profile==="bfit-daily-program-v1"&&bfitReview.programDays===56&&bfitReview.programStart==="2026-10-01"&&bfitReview.days[0].week===0&&bfitReview.days[4].week===1&&bfitReview.enginePlan.sessions.length===56);
 check("assembles All-In-One daily schedule into separate main and Hip/PM review blocks",()=>bfitAssembly.status==="REVIEW_REQUIRED"&&bfitAssembly.draft.sessions.length===56&&bfitAssembly.draft.sessions.every(s=>s.movements.length===2)&&bfitAssembly.draft.sessions.every(s=>s.movements.every(m=>m.kind==="other"&&m.metric===null))&&bfitAssembly.draft.sourceLayout==="bfit-daily-program");
 check("preserves phase, skill task and guardrail without treating football IQ as exercise",()=>bfitReview.days[0].phase==="Re-entry"&&bfitReview.days[0].skillTask==="Optional skill review 5-10 min"&&bfitReview.days[0].guardrail==="Keep the session controlled and repeatable."&&bfitAssembly.draft.sourceNotes.some(n=>n.style==="Madden / Football IQ")&&bfitAssembly.draft.sourceNotes.some(n=>n.style==="Guardrail"));
 check("rejects a nonconsecutive source date in the All-In-One schedule",()=>{const bad=structuredClone(bfitSheet);bad.rows.find(row=>row.row===6).cells.find(cell=>cell.column===1).value="2026-10-03";return interpretDailyPlanWorkbookSheet(bad,{sheets:[]}).status==="HOLD";});
 check("holds daily-plan content outside the recognized eight-column schema",()=>{const extra=structuredClone(bfitSheet);extra.rows.find(row=>row.row===5).cells.push({address:"I5",row:5,column:9,value:"Unmapped coach note",rawType:"inlineStr",formula:null});return interpretDailyPlanWorkbookSheet(extra,{sheets:[]}).status==="HOLD";});
 check("All-In-One schedule remains review-only with no save or execution authority",()=>bfitReview.authority==="none"&&!bfitReview.saveAuthorized&&!bfitReview.executionAuthorized&&bfitAssembly.draft.requiresReview===true);
 return tests;
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const results=dailyPlanInterpreterTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;}
