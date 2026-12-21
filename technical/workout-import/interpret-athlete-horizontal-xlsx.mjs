import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";
// Review-only interpreter for athlete-specific horizontal four-week strength plans.
// Preserves each set row and source cell. Load/repetition pairing is exposed as a
// candidate only; ambiguous shorthand and coach notes remain human-review items.
const txt=value=>value==null?"":String(value).trim();
const week=value=>/^week\s*[1-4]$/i.test(txt(value));
const num=value=>typeof value==="number"&&Number.isFinite(value)?value:/^\d+(?:\.\d+)?$/.test(txt(value))?Number(value):null;
const letters=n=>{let out="";while(n){const r=(n-1)%26;out=String.fromCharCode(65+r)+out;n=Math.floor((n-1)/26);}return out;};
export function interpretAthleteHorizontalWorkbookSheet(sheet){
 const hold=reason=>({status:"HOLD",reason,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!sheet||sheet.hidden||!Array.isArray(sheet.rows))return hold("visible athlete worksheet required");
 if(sheet.rows.some(row=>row.hidden))return hold("hidden source rows require an explicit include or exclude decision");
 const cells=new Map();for(const row of sheet.rows)for(const cell of row.cells)cells.set(row.row+":"+cell.column,cell);
 const at=(r,c)=>cells.get(r+":"+c)??null;
 const weekRows=[];
 for(const row of sheet.rows){
  const starts=row.cells.filter(cell=>week(cell.value)).map(cell=>cell.column).sort((a,b)=>a-b);
  if(starts.length>=8&&starts.every((column,index)=>index===0||column>starts[index-1]))weekRows.push({row:row.row,starts});
 }
 if(!weekRows.length)return hold("horizontal four-week athlete layout not detected");
 const sections=[];
 for(const header of weekRows){
  const titleRow=header.row-2,exerciseRow=header.row+2,dataStart=header.row+4;
  const titleCells=[1,9,25].map(column=>at(titleRow,column)).filter(cell=>txt(cell?.value));
  const title=titleCells.map(cell=>txt(cell.value)).join(" | ");
  if(!title)return hold("athlete workout section title is missing above week row "+header.row);
  const starts=header.starts;
  const gaps=starts.slice(1).map((column,index)=>column-starts[index]);
  const sortedGaps=[...gaps].sort((a,b)=>a-b);const defaultWidth=sortedGaps.length?sortedGaps[Math.floor(sortedGaps.length/2)]:2;
  const movements=[];
  for(let i=0;i<starts.length;i++){
   const start=starts[i],end=i+1<starts.length?starts[i+1]-1:start+defaultWidth-1;
   const nextSectionHeader=weekRows.find(candidate=>candidate.row>header.row)?.row??Infinity;
   const availableLastRow=Math.min(nextSectionHeader-3,sheet.rows.at(-1)?.row??dataStart+12);
   const lastDataRow=Math.min(availableLastRow,dataStart+12);
   // Never silently truncate an athlete block at the legacy 13-row scan window.
   // If additional paired prescription content exists, hold for a deliberate
   // layout review until the block boundary can be identified safely.
   if(availableLastRow>lastDataRow){
    for(let exerciseColumn=start;exerciseColumn<=end;exerciseColumn+=2){
     for(let row=lastDataRow+1;row<=availableLastRow;row++){
      const loadCell=at(row,exerciseColumn),repCell=at(row,exerciseColumn+1);
      if(txt(loadCell?.value)||txt(repCell?.value)||loadCell?.formula||repCell?.formula)
       return hold("athlete workout block contains prescription rows beyond the supported scan window at "+(loadCell?.address??repCell?.address??(letters(exerciseColumn)+row))+"; no rows were silently omitted");
     }
    }
   }
   const weekLabel=txt(at(header.row,start)?.value);
   if(!week(weekLabel))return hold("week label is invalid at "+letters(start)+header.row);
   for(let exerciseColumn=start;exerciseColumn<=end;exerciseColumn+=2){
    const exerciseCell=at(exerciseRow,exerciseColumn);
    const exercise=txt(exerciseCell?.value);
    if(!exercise)continue;
    const prescriptionColumn=exerciseColumn+1;
    const setDetails=[],summaryDetails=[];
    for(let row=dataStart;row<=lastDataRow;row++){
     const loadCell=at(row,exerciseColumn),repCell=at(row,prescriptionColumn);
     const load=txt(loadCell?.value),reps=txt(repCell?.value);
     if(!load&&!reps)continue;
     if(/^total$/i.test(load)||/^total$/i.test(reps)){
      summaryDetails.push({sourceRow:row,loadRaw:load||null,repsRaw:reps||null,loadCell:loadCell?.address??null,repsCell:repCell?.address??null,loadFormula:loadCell?.formula??null,repsFormula:repCell?.formula??null});
      continue;
     }
     setDetails.push({sourceRow:row,loadRaw:load||null,loadValue:num(loadCell?.value),
      repsValue:/^x?\d+(?:\.\d+)?$/i.test(reps)?Number(reps.replace(/^x/i,"")):null,repsRaw:reps||null,
      loadCell:loadCell?.address??null,repsCell:repCell?.address??null,
      loadFormula:loadCell?.formula??null,repsFormula:repCell?.formula??null});
    }
    if(!setDetails.length)continue;
    const uniformReps=setDetails.every(entry=>entry.repsValue===setDetails[0].repsValue)?setDetails[0].repsValue:null;
    const repsValue=uniformReps;
    const movement={
     name:exercise,kind:"strength",week:weekLabel,sectionTitle:title,order:movements.length,
     prescription:{sets:setDetails.length,reps:Number.isSafeInteger(repsValue)?repsValue:null,
      setDetails,summaryDetails,loadBasis:null,notes:"Original set-by-set cells retained; summary rows such as Total are kept separately. Confirm load basis and shorthand during review."},
     source:{sheet:sheet.name,exerciseCell:exerciseCell.address,weekCell:at(header.row,start)?.address??null,
      weekColumn:start,prescriptionColumn,exerciseRow,dataStartRow:dataStart},
     requiresHumanReview:true
    };
    movements.push(movement);
   }
  }
  sections.push({sourceHeaderRow:header.row,titleRow,exerciseRow,dataStartRow:dataStart,title,movements});
 }
 if(!sections.some(section=>section.movements.length))return hold("horizontal athlete layout contained no paired exercise and prescription cells");
 const athleteCell=at(1,1),groupCell=at(1,13);
 const athleteLabel=txt(athleteCell?.value);
 const athlete=/^(?:name|athlete|athlete name)$/i.test(athleteLabel)?null:athleteLabel||null;
 const group=txt(groupCell?.value)||null;
 const benchmarkCells=sheet.rows.flatMap(row=>row.cells).filter(cell=>cell.row<=3&&cell.column>=26&&txt(cell.value));
 const weekLabels=[...new Set(sections.flatMap(section=>section.movements.map(movement=>movement.week)))];
 const engineSessions=[];
 for(const weekLabel of weekLabels)for(const section of sections){
  const movements=section.movements.filter(movement=>movement.week===weekLabel).map(movement=>({
   name:movement.name,kind:movement.kind??"other",prescription:{...movement.prescription},
   sourceDetails:{sectionTitle:section.title,week:weekLabel,source:movement.source,requiresHumanReview:true}
  }));
  if(movements.length)engineSessions.push({label:section.title+" · "+weekLabel,week:weekLabel,sessionType:"training",movements});
 }
 const enginePlan=createWorkoutEnginePlan({name:(athlete||sheet.name)+" · "+(group||"Training Plan"),sessions:engineSessions,
  source:{kind:"xlsx",sheet:sheet.name,profile:"athlete-horizontal-four-week-v1",requiresHumanReview:true}});
 if(enginePlan.schema!=="bfit-workout-engine-plan-v1")return hold("athlete workout could not be represented in the shared workout engine review contract");
 return {
  status:"REVIEW_REQUIRED",profile:"athlete-horizontal-four-week-v1",sheetName:sheet.name,
  athlete,group,
  benchmarkContext:benchmarkCells.map(cell=>({address:cell.address,value:cell.value})),
  sections,enginePlan,summary:{sections:sections.length,movements:sections.reduce((n,section)=>n+section.movements.length,0),
   weekLabels,setRows:sections.reduce((n,section)=>n+section.movements.reduce((m,movement)=>m+movement.prescription.setDetails.length,0),0),
   engineSessions:engineSessions.length},
  authority:"none",saveAuthorized:false,executionAuthorized:false
 };
}
export function assembleAthleteHorizontalReviewDraft(review, options = {}) {
 const hold=reason=>({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!review||review.status!=="REVIEW_REQUIRED"||review.authority!=="none"||!Array.isArray(review.sections))
  return hold("athlete horizontal source is not cleared for review assembly");
 const rows=[];let sourceRow=2;
 for(const section of review.sections){
  for(const movement of section.movements??[]){
   const details=movement.prescription?.setDetails??[];
   const sourceCells=[
    {address:movement.source?.exerciseCell??null,column:movement.source?.weekColumn??1,header:"Exercise",raw:movement.name,kind:"literal",cellType:"inlineStr",formula:null,field:"exercise"}
   ];
   for(const [index,set] of details.entries()){
    sourceCells.push({address:set.loadCell??null,column:movement.source?.weekColumn??1,header:"Set "+(index+1)+" load",raw:set.loadRaw,kind:set.loadFormula?"formula":"literal",cellType:"n",formula:set.loadFormula??null,field:null});
    sourceCells.push({address:set.repsCell??null,column:(movement.source?.weekColumn??1)+1,header:"Set "+(index+1)+" reps",raw:set.repsRaw,kind:set.repsFormula?"formula":"literal",cellType:"inlineStr",formula:set.repsFormula??null,field:null});
   }
   for(const summary of movement.prescription?.summaryDetails??[]){
    if(summary.loadRaw||summary.loadFormula)sourceCells.push({address:summary.loadCell??null,column:movement.source?.weekColumn??1,header:"Summary load",raw:summary.loadRaw,kind:summary.loadFormula?"formula":"literal",cellType:"n",formula:summary.loadFormula??null,field:null});
    if(summary.repsRaw||summary.repsFormula)sourceCells.push({address:summary.repsCell??null,column:(movement.source?.weekColumn??1)+1,header:"Summary reps",raw:summary.repsRaw,kind:summary.repsFormula?"formula":"literal",cellType:"inlineStr",formula:summary.repsFormula??null,field:null});
   }
   rows.push({
    sourceRow,disposition:"REVIEW_REQUIRED",
    fields:{week:movement.week,session:section.title+" · "+movement.week,exercise:movement.name,kind:movement.kind??"other",
     sets:String(details.length),reps:movement.prescription?.reps==null?"":String(movement.prescription.reps),
     notes:"Horizontal athlete plan. Each set's original load/repetition cells are retained separately; confirm load basis and any shorthand."},
    sourceCells,
    setDetails:JSON.parse(JSON.stringify(details)),
    sourceDetails:{section:section.title,sourceLabel:movement.name,
     plannedPrescription:details.map(item=>[item.loadRaw,item.repsRaw].filter(Boolean).join(" × ")).join(" | "),
     keyCue:null,purpose:"Athlete-specific horizontal strength prescription",lookupKey:null,
     plyometricPrescription:null,contactCounts:null,
     additionalFields:{profile:review.profile,worksheet:review.sheetName,athlete:review.athlete,group:review.group,
      week:movement.week,source:JSON.parse(JSON.stringify(movement.source??{})),
      requiresHumanReview:true,loadBasisUnspecified:true,summaryDetails:JSON.parse(JSON.stringify(movement.prescription?.summaryDetails??[]))}}
   });
   sourceRow++;
  }
 }
 if(!rows.length)return hold("athlete horizontal source contains no importable exercise rows");
 const normalized={disposition:"REVIEW_REQUIRED",sheetName:review.sheetName,headerMap:[],rows,sourceNotes:[
  {sourceBlock:0,style:"Athlete",text:review.athlete??review.sheetName},
  {sourceBlock:0,style:"Group",text:review.group??"Not specified"},
  ...(review.benchmarkContext??[]).map((item,index)=>({sourceBlock:0,style:"Benchmark "+(index+1),text:item.address+": "+String(item.value)}))
 ],authority:"none"};
 const assembled=assembleXlsxReviewDraft(normalized,options);
 if(assembled.status!=="REVIEW_REQUIRED")return assembled;
 assembled.draft.sourceLayout="athlete-horizontal-four-week";
 assembled.draft.sourceProfile=review.profile;
 assembled.draft.sourceSummary=JSON.parse(JSON.stringify(review.summary??{}));
 assembled.draft.sourceNotes=normalized.sourceNotes;
 assembled.draft.requiresReview=true;
 return assembled;
}

export function athleteHorizontalInterpreterTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(error){tests.push({name,pass:false,error:String(error)});}};
 const rows=[],put=(r,c,v)=>{let row=rows.find(x=>x.row===r);if(!row)rows.push(row={row:r,hidden:false,cells:[]});row.cells.push({address:letters(c)+r,row:r,column:c,value:v,rawType:typeof v==="number"?"n":"inlineStr",formula:null});};
 put(1,1,"Athlete A");put(1,13,"Throws Red");
 put(9,1,"Power Clean / MB Throw / Mobility");put(11,1,"Week 1");put(11,3,"Week 2");put(11,5,"Week 3");put(11,7,"Week 4");
 put(11,9,"Week 1");put(11,13,"Week 2");put(11,17,"Week 3");put(11,21,"Week 4");
 for(let c=1;c<=7;c+=2)put(13,c,"Power Clean");
 for(let c=9;c<=21;c+=4){put(13,c,"Front Squat");put(13,c+2,"KB Swing");}
 [[185,"x3"],[205,"x3"],[225,"x2"]].forEach((pair,i)=>{put(15+i,1,pair[0]);put(15+i,2,pair[1]);});
 put(15,3,205);put(15,4,"x3");put(15,5,215);put(15,6,"x2");put(15,7,225);put(15,8,"x2");
 put(15,9,185);put(15,10,"x5");put(15,11,null);put(15,12,"x5");
 put(15,13,205);put(15,14,"x4");put(15,15,null);put(15,16,"x5");
 const sheet={name:"Athlete A",hidden:false,rows};
 check("recognizes horizontal week blocks and paired set prescriptions",()=>{const r=interpretAthleteHorizontalWorkbookSheet(sheet);return r.status==="REVIEW_REQUIRED"&&r.profile==="athlete-horizontal-four-week-v1"&&r.sections[0].movements.length===8&&r.sections[0].movements[0].prescription.setDetails.length===3&&r.sections[0].movements[0].prescription.setDetails[0].loadValue===185&&r.sections[0].movements[0].prescription.setDetails[0].repsValue===3&&r.enginePlan.schema==="bfit-workout-engine-plan-v1"&&r.enginePlan.sessions.length===4;});
 check("recognizes a 12-week horizontal athlete workbook with three exercise groups and three sections",()=>{const multiRows=[],putMulti=(row,column,value)=>{let target=multiRows.find(item=>item.row===row);if(!target)multiRows.push(target={row,hidden:false,cells:[]});target.cells.push({address:letters(column)+row,row,column,value,rawType:typeof value==="number"?"n":"inlineStr",formula:null});};putMulti(1,1,"Athlete 12-Week");putMulti(1,13,"Sprints/Jumps White");const starts=[1,3,5,7,9,13,17,21,25,29,33,37];for(const [sectionIndex,headerRow] of [11,24,37].entries()){const titleRow=headerRow-2,exerciseRow=headerRow+2,dataStart=headerRow+4;putMulti(titleRow,1,"Power / Jump / Mobility section "+(sectionIndex+1));putMulti(titleRow,9,"Strength / Assistance section "+(sectionIndex+1));putMulti(titleRow,25,"Accessory / Core section "+(sectionIndex+1));for(let index=0;index<starts.length;index++)putMulti(headerRow,starts[index],"Week "+(index%4+1));let exerciseIndex=0;for(let index=0;index<starts.length;index++){const start=starts[index],end=index+1<starts.length?starts[index+1]-1:start+3;for(let column=start;column<=end;column+=2){putMulti(exerciseRow,column,"Exercise "+(sectionIndex+1)+"-"+(++exerciseIndex));for(let set=0;set<3;set++){putMulti(dataStart+set,column,100+sectionIndex*100+exerciseIndex*5+set);putMulti(dataStart+set,column+1,"x"+(3+set));}}}}const multi={name:"Fall 2012 representative athlete sheet",hidden:false,rows:multiRows.sort((a,b)=>a.row-b.row)};const r=interpretAthleteHorizontalWorkbookSheet(multi);return r.status==="REVIEW_REQUIRED"&&r.sections.length===3&&r.sections.every(section=>section.movements.length===20&&section.movements.every(movement=>movement.prescription.setDetails.length===3))&&r.summary.movements===60&&r.summary.setRows===180&&r.enginePlan.sessions.length===12;});
 check("recognizes the four-section Fall 2012 variant with 80 movements and 16 weekly sessions",()=>{const multiRows=[],putMulti=(row,column,value)=>{let target=multiRows.find(item=>item.row===row);if(!target)multiRows.push(target={row,hidden:false,cells:[]});target.cells.push({address:letters(column)+row,row,column,value,rawType:typeof value==="number"?"n":"inlineStr",formula:null});};putMulti(1,1,"Athlete Throws");putMulti(1,13,"Throws Red");const starts=[1,3,5,7,9,13,17,21,25,29,33,37];for(const [sectionIndex,headerRow] of [11,24,37,50].entries()){const titleRow=headerRow-2,exerciseRow=headerRow+2,dataStart=headerRow+4;for(const [column,title] of [[1,"Throws / Power section "+(sectionIndex+1)],[9,"Strength / Assistance section "+(sectionIndex+1)],[25,"Accessory / Core section "+(sectionIndex+1)]])putMulti(titleRow,column,title);for(let index=0;index<starts.length;index++)putMulti(headerRow,starts[index],"Week "+(index%4+1));let exerciseIndex=0;for(let index=0;index<starts.length;index++){const start=starts[index],end=index+1<starts.length?starts[index+1]-1:start+3;for(let column=start;column<=end;column+=2){putMulti(exerciseRow,column,"Throws Exercise "+(sectionIndex+1)+"-"+(++exerciseIndex));for(let set=0;set<3;set++){putMulti(dataStart+set,column,150+sectionIndex*100+exerciseIndex*5+set);putMulti(dataStart+set,column+1,"x"+(3+set));}}}}const four={name:"Fall 2012 Throws Red representative",hidden:false,rows:multiRows.sort((a,b)=>a.row-b.row)};const r=interpretAthleteHorizontalWorkbookSheet(four);return r.status==="REVIEW_REQUIRED"&&r.sections.length===4&&r.sections.every(section=>section.movements.length===20&&section.movements.every(movement=>movement.prescription.setDetails.length===3))&&r.summary.movements===80&&r.summary.setRows===240&&r.enginePlan.sessions.length===16;});
 check("preserves Total summary rows separately without counting them as sets",()=>{const total=structuredClone(sheet);let totalRow=total.rows.find(row=>row.row===18);if(!totalRow){totalRow={row:18,hidden:false,cells:[]};total.rows.push(totalRow);}totalRow.cells.push({address:"L18",row:18,column:12,value:"total",rawType:"inlineStr",formula:null});const review=interpretAthleteHorizontalWorkbookSheet(total);const movement=review.sections[0].movements.find(item=>item.name==="KB Swing");const assembled=assembleAthleteHorizontalReviewDraft(review);const saved=assembled.draft?.sessions.flatMap(session=>session.movements).find(item=>item.exercise==="KB Swing");return review.status==="REVIEW_REQUIRED"&&movement?.prescription.setDetails.length===1&&movement?.prescription.summaryDetails.length===1&&movement?.prescription.summaryDetails[0].repsRaw==="total"&&assembled.status==="REVIEW_REQUIRED"&&saved?.sourceDetails.additionalFields.summaryDetails[0].repsRaw==="total";});
 check("assembles horizontal athlete sets into a standard BFIT workout draft",()=>{const review=interpretAthleteHorizontalWorkbookSheet(sheet);const assembled=assembleAthleteHorizontalReviewDraft(review);return assembled.status==="REVIEW_REQUIRED"&&assembled.draft.sessions.length>0&&assembled.draft.sessions[0].movements[0].prescription.setDetails.length>0&&assembled.draft.sessions[0].movements[0].sourceDetails.additionalFields.loadBasisUnspecified===true;});
 check("retains E-suffixed rep shorthand verbatim for human review",()=>{const suffix=structuredClone(sheet);const cell=suffix.rows.find(row=>row.row===15).cells.find(cell=>cell.address==="J15");cell.value="x10E";const review=interpretAthleteHorizontalWorkbookSheet(suffix);const movement=review.sections[0].movements.find(item=>item.name==="Front Squat"&&item.week==="Week 1");return review.status==="REVIEW_REQUIRED"&&movement?.prescription.setDetails[0].repsRaw==="x10E"&&movement?.prescription.setDetails[0].repsValue===null;});
 check("holds instead of silently truncating paired prescriptions beyond the scan window",()=>{const extended=structuredClone(sheet);const row=28;extended.rows.push({row,hidden:false,cells:[{address:"A"+row,row,column:1,value:245,rawType:"n",formula:null},{address:"B"+row,row,column:2,value:"x2",rawType:"inlineStr",formula:null}]});const r=interpretAthleteHorizontalWorkbookSheet(extended);return r.status==="HOLD"&&/beyond the supported scan window/.test(r.reason);});
 check("treats the Name placeholder as a group template, not an athlete",()=>{const template=structuredClone(sheet);template.name="Sprints/Jumps Green template";template.rows.find(row=>row.row===1).cells.find(cell=>cell.address==="A1").value="Name";const r=interpretAthleteHorizontalWorkbookSheet(template);return r.status==="REVIEW_REQUIRED"&&r.athlete===null&&r.group==="Throws Red"&&r.enginePlan.name==="Sprints/Jumps Green template · Throws Red";});
 check("preserves athlete and group context",()=>{const r=interpretAthleteHorizontalWorkbookSheet(sheet);return r.athlete==="Athlete A"&&r.group==="Throws Red";});
 check("does not grant persistence or execution authority",()=>{const r=interpretAthleteHorizontalWorkbookSheet(sheet);return r.authority==="none"&&!r.saveAuthorized&&!r.executionAuthorized;});
 return tests;
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const results=athleteHorizontalInterpreterTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;}
