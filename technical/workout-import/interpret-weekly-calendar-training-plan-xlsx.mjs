// Conservative adapter for a weekly calendar with Phase / Microcycle / Cycle Week
// metadata and Monday-Sunday columns. Day descriptions remain unclassified source text.
const hold = reason => ({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
const expected=["Phase","Microcycle","Cycle Week","Week Number","Week of","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const clean=v=>v==null?"":String(v).trim();
const serialDate=v=>{
  const n=Number(v);
  if(!Number.isFinite(n)||n<1||n>2958465)return null;
  return new Date(Date.UTC(1899,11,30)+Math.round(n)*86400000).toISOString().slice(0,10);
};
const isoDate=v=>{
  if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
  return serialDate(v);
};
const addDays=(iso,n)=>new Date(Date.parse(iso+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
function cellsByRow(sheet){
  return new Map(sheet.rows.map(row=>[row.row,new Map(row.cells.map(cell=>[cell.column,cell]))]));
}
function get(index,row,col){return index.get(row)?.get(col)??null;}
function sourceCell(index,row,col){
  const cell=get(index,row,col);
  return {address:cell?.address??null,column:col,raw:cell?.value??null,formula:cell?.formula??null,kind:cell?.formula!=null?"formula":cell?.rawType==="e"?"error":"literal",cached:cell?.formulaCachedValue??null};
}
function mergedValue(sheet,index,row,col){
  const own=get(index,row,col);
  if(own?.value!=null&&clean(own.value)!=="")return own.value;
  for(const range of sheet.mergedRanges??[]){
    const m=/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
    if(!m)continue;
    const number=s=>[...s].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
    const c1=number(m[1]),c2=number(m[3]),r1=Number(m[2]),r2=Number(m[4]);
    if(row>=r1&&row<=r2&&col>=c1&&col<=c2)return get(index,r1,c1)?.value??null;
  }
  return null;
}
export function interpretWeeklyCalendarTrainingPlanSheet(sheet){
  if(!sheet||sheet.hidden||sheet.state&&sheet.state!=="visible"||!Array.isArray(sheet.rows))return hold("visible weekly-calendar worksheet required");
  if(sheet.rows.some(r=>r.hidden))return hold("hidden rows require explicit review");
  if(sheet.hiddenColumns?.some(r=>r.min<=12&&r.max>=1))return hold("hidden columns overlap the weekly calendar");
  const index=cellsByRow(sheet);
  let headerRow=null;
  for(let row=1;row<=10;row++){
    const actual=Array.from({length:12},(_,i)=>clean(get(index,row,i+1)?.value));
    if(JSON.stringify(actual)===JSON.stringify(expected)){headerRow=row;break;}
  }
  if(headerRow===null)return hold("weekly-calendar headers do not match the recognized Phase-to-Sunday layout");
  const rows=sheet.rows.filter(r=>r.row>headerRow&&r.cells.some(c=>c.column<=12&&(c.value!=null||c.formula!=null))).sort((a,b)=>a.row-b.row);
  if(rows.length<2||rows.length>156)return hold("weekly calendar must contain between 2 and 156 consecutive week rows");
  if(rows.some((r,i)=>r.row!==headerRow+1+i))return hold("blank or missing rows inside the weekly calendar require review");
  const weeks=[],dailyDetails=[],phaseCounts={},microcycles=new Set();
  let previousWeek=null,previousDate=null,detailCount=0;
  for(const row of rows){
    const n=row.row;
    const weekCell=get(index,n,4),dateCell=get(index,n,5);
    const weekRaw=weekCell?.formula!=null?weekCell.formulaCachedValue:weekCell?.value;
    const dateRaw=dateCell?.formula!=null?dateCell.formulaCachedValue:dateCell?.value;
    if(weekCell?.formula!=null&&!/^=?D\d+\+1$/.test(weekCell.formula))return hold("unrecognized Week Number formula at row "+n);
    if(dateCell?.formula!=null&&!/^=?E\d+\+7$/.test(dateCell.formula))return hold("unrecognized Week of formula at row "+n);
    if(weekCell?.formula!=null&&weekCell.formulaWithoutCachedValue||dateCell?.formula!=null&&dateCell.formulaWithoutCachedValue)return hold("week/date formula is missing its cached result at row "+n);
    const weekNumber=Number(weekRaw),weekOf=isoDate(dateRaw);
    if(!Number.isSafeInteger(weekNumber)||weekNumber<1||!weekOf)return hold("invalid week number or start date at row "+n);
    if(previousWeek!==null&&weekNumber!==previousWeek+1)return hold("week numbers are not consecutive at row "+n);
    if(previousDate!==null&&weekOf!==addDays(previousDate,7))return hold("week start dates are not seven days apart at row "+n);
    previousWeek=weekNumber;previousDate=weekOf;
    const phase=clean(mergedValue(sheet,index,n,1))||null;
    const microcycleValue=mergedValue(sheet,index,n,2);
    const microcycle=microcycleValue==null||clean(microcycleValue)===""?null:Number(microcycleValue);
    const cycleWeekRaw=get(index,n,3)?.value;
    const cycleWeek=cycleWeekRaw==null||clean(cycleWeekRaw)===""?null:Number(cycleWeekRaw);
    if(microcycle!==null&&(!Number.isFinite(microcycle)||microcycle<0))return hold("invalid Microcycle value at row "+n);
    if(cycleWeek!==null&&(!Number.isFinite(cycleWeek)||cycleWeek<0))return hold("invalid Cycle Week value at row "+n);
    if(phase)phaseCounts[phase]=(phaseCounts[phase]??0)+1;
    if(microcycle!==null)microcycles.add(microcycle);
    const source=Array.from({length:12},(_,i)=>sourceCell(index,n,i+1));
    if(source.some(c=>c.kind==="error"))return hold("error-valued cell at source row "+n);
    const populated=[];
    for(let dayIndex=0;dayIndex<7;dayIndex++){
      const col=6+dayIndex,cell=get(index,n,col),raw=clean(cell?.value);
      if(!raw)continue;
      const date=addDays(weekOf,dayIndex);
      const sourceRow=n*100+col;
      populated.push({day:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"][dayIndex],date,text:raw,sourceRow,address:cell.address});
      dailyDetails.push({
        sourceRow,date,order:1,section:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"][dayIndex],
        rowKind:"unclassified-session-content",exerciseOrDrill:raw,prescriptionText:null,keyCue:null,
        purpose:"Weekly-calendar day description retained verbatim; no exercise or prescription inference.",
        lookupKey:null,requiresHumanClassification:true,
        additionalFields:{weekNumber,weekOf,phase,microcycle,cycleWeek,dayOfWeek:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"][dayIndex]},
        source:[sourceCell(index,n,col)]
      });
      detailCount++;
    }
    weeks.push({sourceRow:n,weekNumber,weekOf,weekEnd:addDays(weekOf,6),phase,microcycle,cycleWeek,populatedDays:populated.length,dayEntries:populated,source});
  }
  return {
    status:"REVIEW_REQUIRED",profile:"weekly-calendar-v1",sheetName:sheet.name,anchorDate:weeks[0].weekOf,
    masterSchedule:weeks.map(w=>({
      sourceRow:w.sourceRow,date:w.weekOf,day:"Week "+w.weekNumber,trainingWeek:"Week "+w.weekNumber,
      phase:w.phase,mainSession:(w.microcycle==null?"":"Microcycle "+w.microcycle)+(w.cycleWeek==null?"":(w.microcycle==null?"":" · ")+"Cycle week "+w.cycleWeek),
      hipPm:null,footballIq:null,guardrail:null,source:w.source.slice(0,5)
    })),
    dailyDetails,preparatoryDays:[],
    summary:{masterDays:weeks.length,detailRows:detailCount,weeklyRows:weeks.length,populatedDayCells:detailCount,
      emptyDaySlots:weeks.length*7-detailCount,phaseCounts,microcycleNumbers:[...microcycles].sort((a,b)=>a-b),
      firstWeek:weeks[0].weekNumber,lastWeek:weeks.at(-1).weekNumber,lastWeekOf:weeks.at(-1).weekOf,
      exerciseCandidates:0,mobilityCandidates:0,sessionFocusRows:0,guardrailRows:0,coachingInstructionRows:0,unclassifiedRows:detailCount},
    weeks,authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}
function fixture(){
 const rows=[],put=(r,c,v,formula=null,cached=null)=>{let row=rows.find(x=>x.row===r);if(!row)rows.push(row={row:r,hidden:false,cells:[]});row.cells.push({row:r,column:c,address:String.fromCharCode(64+c)+r,value:v,formula,formulaCachedValue:cached,formulaWithoutCachedValue:false,rawType:"inlineStr"});};
 expected.forEach((v,i)=>put(1,i+1,v));
 for(let i=0;i<3;i++){const r=i+2;put(r,1,i===0?"Phase I":null);put(r,2,i===0?1:null);put(r,3,i===0?1:i+1);put(r,4,i+1===1?1:String(i+1),"=D"+(r-1)+"+1",String(i+1));put(r,5,i===0?"2025-05-05":null,i===0?null:"=E"+(r-1)+"+7",String(45782+i*7));put(r,6,i===0?"Sprint session":null);put(r,12,i===2?"Off":null);}
 return {name:"Calendar",hidden:false,state:"visible",rows,hiddenColumns:[],mergedRanges:["A2:A4","B2:B4"]};
}

function scaleFixture(){
 const rows=[],mergedRanges=["A2:A13","A14:A31","A32:A38","A39:A55","A56:A67","B2:B6","B7:B10","B11:B13","B14:B16","F2:K2"];
 const put=(r,c,v,formula=null,cached=null)=>{
  let row=rows.find(x=>x.row===r);
  if(!row)rows.push(row={row:r,hidden:false,cells:[]});
  let label="",n=c;while(n){const k=(n-1)%26;label=String.fromCharCode(65+k)+label;n=Math.floor((n-1)/26);}
  row.cells.push({row:r,column:c,address:label+r,value:v,formula,formulaCachedValue:cached,formulaWithoutCachedValue:false,rawType:typeof v==="number"?"n":"inlineStr"});
 };
 expected.forEach((v,i)=>put(1,i+1,v));
 for(const [r,label] of [[2,"I\nSummer"],[14,"II\nFall"],[32,"III\nWinter"],[39,"IV\nSpring"],[56,"V\nSummer"]])put(r,1,label);
 for(const [r,value] of [[2,1],[7,2],[11,3],[14,1]])put(r,2,value);
 const active=new Map([
  [1,[0,6]],[2,[0,1,2,3,4,5,6]],[3,[0,1,2,3,4,5,6]],[4,[0,1,2,3,4,5,6]],
  [5,[0,1,2,3,4,5,6]],[6,[0,1,2,3,4,5,6]],[7,[0,1,2,3,4,5,6]],[8,[0,1,2,3,4,5,6]],
  [9,[0,1,2,3,4,5,6]],[10,[0,1,2,3,4,5,6]],[11,[0,1,2,3,4,5,6]],[12,[0,1,2,3,4,5,6]],
  [13,[0]],[15,[3,4]],[38,[0]],[41,[5]],[54,[5]]
 ]);
 for(let i=0;i<78;i++){
  const r=i+2,week=i+1,date=45782+i*7;
  put(r,3,(i%4)+1);
  if(i===0){put(r,4,1);put(r,5,date);}
  else{put(r,4,null,"=D"+(r-1)+"+1",String(week));put(r,5,null,"=E"+(r-1)+"+7",String(date));}
  for(const day of active.get(week)??[])put(r,6+day,"Session "+week+" "+(day+1));
 }
 return {name:"Workout Calendar",hidden:false,state:"visible",rows,hiddenColumns:[],mergedRanges};
}

export function runWeeklyCalendarTrainingPlanTests(){
 const result=interpretWeeklyCalendarTrainingPlanSheet(fixture());
 const scale=interpretWeeklyCalendarTrainingPlanSheet(scaleFixture());
 const tests=[
  ["recognizes weekly calendar",result.profile==="weekly-calendar-v1"],
  ["preserves all weeks and blank day slots",result.masterSchedule.length===3&&result.summary.emptyDaySlots===19],
  ["retains populated weekday descriptions verbatim",result.dailyDetails.length===2&&result.dailyDetails[0].exerciseOrDrill==="Sprint session"&&result.dailyDetails[1].exerciseOrDrill==="Off"],
  ["resolves merged phase and microcycle metadata",result.weeks.every(w=>w.phase==="Phase I"&&w.microcycle===1)],
  ["preserves week/date formula provenance and cached values",result.weeks[1].source[3].formula==="=D2+1"&&result.weeks[1].source[3].cached==="2"],
  ["grants no save or execution authority",result.authority==="none"&&result.saveAuthorized===false&&result.executionAuthorized===false],
  ["holds missing formula cache",interpretWeeklyCalendarTrainingPlanSheet({...fixture(),rows:fixture().rows.map(r=>({...r,cells:r.cells.map(c=>c.address==="D3"?{...c,formulaCachedValue:null,formulaWithoutCachedValue:true}:c)}))}).status==="HOLD"],
  ["accepts OOXML formula bodies without a leading equals sign",interpretWeeklyCalendarTrainingPlanSheet({...fixture(),rows:fixture().rows.map(r=>({...r,cells:r.cells.map(c=>c.formula?{...c,formula:c.formula.replace(/^=/,"")}:c)}))}).status==="REVIEW_REQUIRED"],
  ["holds nonconsecutive week numbers",interpretWeeklyCalendarTrainingPlanSheet({...fixture(),rows:fixture().rows.map(r=>({...r,cells:r.cells.map(c=>c.address==="D3"?{...c,value:"4",formulaCachedValue:"4"}:c)}))}).status==="HOLD"],
  ["qualifies a 78-week calendar with 85 populated day cells and 461 blanks",scale.status==="REVIEW_REQUIRED"&&scale.summary.weeklyRows===78&&scale.summary.populatedDayCells===85&&scale.summary.emptyDaySlots===461&&scale.summary.unclassifiedRows===85],
  ["resolves merged phase and microcycle metadata across the full calendar",scale.summary.phaseCounts["I\nSummer"]===12&&scale.summary.phaseCounts["II\nFall"]===18&&scale.summary.phaseCounts["III\nWinter"]===7&&scale.summary.phaseCounts["IV\nSpring"]===17&&scale.summary.phaseCounts["V\nSummer"]===12&&JSON.stringify(scale.summary.microcycleNumbers)==="[1,2,3]"],
  ["preserves week 78 formulas and cached values",scale.weeks?.length===78&&scale.weeks[77].source[3].formula==="=D78+1"&&scale.weeks[77].source[3].cached==="78"&&scale.weeks[77].source[4].formula==="=E78+7"&&scale.weeks[77].source[4].cached==="46321"],
  ["keeps the final 12 unlabelled weeks blank instead of inventing phases",scale.weeks?.slice(66).every(w=>w.phase===null)===true]
 ];
 return tests.map(([name,pass])=>({name,pass}));
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const r=runWeeklyCalendarTrainingPlanTests();console.log(JSON.stringify(r,null,2));if(r.some(x=>!x.pass))process.exitCode=1;}
