import { assembleReviewDraft } from "./assemble-review-draft.mjs";
const text=v=>String(v??"").trim();
const dateValue=v=>{
 if(v instanceof Date&&Number.isFinite(v.valueOf()))return v.toISOString().slice(0,10);
 if(typeof v==="string"){let m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim());if(m){const d=new Date(Date.UTC(+m[3],+m[1]-1,+m[2]));return d.getUTCFullYear()===+m[3]&&d.getUTCMonth()===+m[1]-1&&d.getUTCDate()===+m[2]?d.toISOString().slice(0,10):null;}}
 return null;
};
const addDays=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
const col=n=>{let s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
export function interpretAmPmWorkoutPlanWorkbookSheet(sheet){
 const hold=reason=>({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!sheet||sheet.hidden||sheet.name!=="Workout Plan"||!Array.isArray(sheet.rows))return null;
 if(/archived/i.test(text(sheet.rows.find(r=>r.row===1)?.cells.find(c=>c.column===1)?.value)))return hold("This Workout Plan tab is explicitly archived; choose the current Training Plan instead.");
 const get=(r,c)=>sheet.rows.find(x=>x.row===r)?.cells.find(x=>x.column===c)??null;
 const headers=Array.from({length:6},(_,i)=>text(get(5,i+1)?.value));
 if(JSON.stringify(headers)!==JSON.stringify(["Date","Day","AM","PM","Primary athletic qualities","Progression / guardrail"]))return null;
 let weekHeading=null;const days=[];
 for(const row of sheet.rows){
  if(row.row<=5)continue;
  const first=text(get(row.row,1)?.value);
  if(/^Week\s*\d+/i.test(first)){weekHeading=first;continue;}
  if(first==="Date")continue;
  if(first==="Training Rules"||first==="Reference")break;
  const extraCell=row.cells.find(cell=>cell.column>6&&(text(cell.value)!==""||cell.formula!=null));
  if(extraCell)return hold("unrecognized AM/PM source column "+extraCell.address+" requires explicit mapping");
  const am=text(get(row.row,3)?.value),pm=text(get(row.row,4)?.value);
  const date=dateValue(get(row.row,1)?.value);
  if(!date){if(am||pm)return hold("AM/PM workout row "+row.row+" has content but no safely readable literal date");continue;}
  const day=text(get(row.row,2)?.value);
  const expected=new Intl.DateTimeFormat("en-US",{weekday:"long",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
  if(day.toLowerCase()!==expected.toLowerCase())return hold("AM/PM workout row "+row.row+" day label conflicts with its date");
  days.push({row:row.row,date,day,weekHeading,week:Number(/Week\s*(\d+)/i.exec(weekHeading??"")?.[1]??Math.ceil(days.length/7)+1),
   am,pm,qualities:text(get(row.row,5)?.value),guardrail:text(get(row.row,6)?.value)});
 }
 if(days.length!==56)return hold("AM/PM workout plan must contain 56 dated daily rows; found "+days.length);
 for(let i=1;i<days.length;i++)if(days[i].date!==addDays(days[i-1].date,1))return hold("AM/PM workout dates are not consecutive");
 const records=[];let sourceRow=2;
 for(let index=0;index<days.length;index++){
  const day=days[index];
  for(const [label,value,column,role] of [["AM",day.am,3,"main"],["PM",day.pm,4,"recovery"]]){
   if(!value)continue;
   const kind=label==="PM"?"mobility":"other",rawType=get(day.row,column)?.rawType??"inlineStr",address=get(day.row,column)?.address??(col(column)+day.row);
   const source=[{column,header:label,raw:value,rawValue:value,rawType,cellType:rawType,address,kind:"literal",formula:null}];
   const sourceDetails={section:label,sourceLabel:value,plannedPrescription:value,keyCue:day.guardrail||null,
    purpose:day.qualities||null,lookupKey:null,plyometricPrescription:null,contactCounts:null,
    additionalFields:{sourceKind:"ampm-workout-plan",worksheet:sheet.name,weekHeading:day.weekHeading,
     originalRow:day.row,day:day.day,date:day.date,qualities:day.qualities,guardrail:day.guardrail}};
   const off=label==="AM"&&/^off\s*\/\s*recovery/i.test(value);
   records.push({sourceRow:sourceRow++,sourceId:null,source,phase:day.weekHeading,week:String(day.week),day:day.day,date:day.date,
    session:"Day "+(index+1)+" "+label,exercise:off?null:value.slice(0,120),metric:null,role,kind,group:null,dayType:off?"rest":"training",
    prescription:off?{}:{kind,role,protocol:value,notes:day.guardrail||null,purpose:day.qualities||null},sourceDetails,reviewIssues:[]});
  }
 }
 const assembled=assembleReviewDraft({version:"bfit-import-preview-v1",mode:"prescription",authority:"none",disposition:"REVIEW_REQUIRED",records,blankRows:[],issues:[]});
 if(assembled.status!=="REVIEW_REQUIRED")return assembled;
 assembled.draft.sourceKind="xlsx";assembled.draft.sourceLayout="56-day-am-pm-workout-plan";
 assembled.draft.sourceRowCount=records.length;assembled.draft.requiresReview=true;
 assembled.draft.sourceNotes=[{sourceBlock:0,style:"Schedule context",text:"56-day AM/PM plan. AM and PM remain separate sessions; composite workout text is retained for review."}];
 return {...assembled,profile:"56-day-am-pm-workout-plan",summary:{days:days.length,amSessions:days.filter(x=>x.am).length,pmSessions:days.filter(x=>x.pm).length}};
}
export function ampmWorkoutPlanTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(e){tests.push({name,pass:false,error:String(e)});}};
 const rows=[{row:1,hidden:false,cells:[{address:"A1",row:1,column:1,value:"56-Day Rebuild — Workout Plan"}]},
  {row:4,hidden:false,cells:[{address:"A4",row:4,column:1,value:"Week 1 — Re-entry"}]},
  {row:5,hidden:false,cells:["Date","Day","AM","PM","Primary athletic qualities","Progression / guardrail"].map((value,i)=>({address:col(i+1)+"5",row:5,column:i+1,value}))}];
 for(let i=0;i<56;i++){const r=6+i,d=addDays("2026-09-21",i),date=new Date(d+"T00:00:00Z"),day=new Intl.DateTimeFormat("en-US",{weekday:"long",timeZone:"UTC"}).format(date);rows.push({row:r,hidden:false,cells:[{address:"A"+r,row:r,column:1,value:(date.getUTCMonth()+1)+"/"+date.getUTCDate()+"/"+date.getUTCFullYear()},{address:"B"+r,row:r,column:2,value:day},{address:"C"+r,row:r,column:3,value:i%2?"Strength A — squat 4x5":"Off / recovery"},{address:"D"+r,row:r,column:4,value:"Mobility 15 min"},{address:"E"+r,row:r,column:5,value:"Strength and mobility"},{address:"F"+r,row:r,column:6,value:"Keep quality"}]});}
 const result=interpretAmPmWorkoutPlanWorkbookSheet({name:"Workout Plan",hidden:false,rows});
 check("imports 56-day AM and PM as separate dated sessions",()=>result.status==="REVIEW_REQUIRED"&&result.draft.sessions.length===112&&result.draft.sessions[0].sourceSessionLabel.endsWith("AM")&&result.draft.sessions[1].sourceSessionLabel.endsWith("PM"));
 check("preserves weekly phase, guardrails and typed mobility",()=>result.draft.sessions.some(s=>s.movements.some(m=>m.kind==="mobility"&&m.sourceDetails.purpose==="Strength and mobility")));
 check("holds archived Workout Plan tabs",()=>interpretAmPmWorkoutPlanWorkbookSheet({name:"Workout Plan",rows:[{row:1,cells:[{column:1,value:"ARCHIVED Workout Plan"}]}]}).status==="HOLD");
 check("holds populated columns outside the recognized AM/PM schema",()=>{const extra=structuredClone(rows);extra.find(row=>row.row===6).cells.push({address:"G6",row:6,column:7,value:"Unmapped note"});return interpretAmPmWorkoutPlanWorkbookSheet({name:"Workout Plan",hidden:false,rows:extra}).status==="HOLD";});
 return tests;
}
