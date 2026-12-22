import { interpretLegacyMergedTrainingGrid } from "./interpret-legacy-merged-training-grid.mjs";
import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";

export function legacyMergedGridTests(){
const tests=[];
const test=(name,fn)=>{try{if(!fn())throw Error("assertion");tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:String(error)});}};
const col=n=>{let s="";while(n){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;};
const makeSheet=(weekRows=[11,24,37])=>{
 const rows=new Map(),merges=[];
 const put=(row,column,value,rawType=typeof value==="number"?"n":"inlineStr")=>{
  if(!rows.has(row))rows.set(row,{row,hidden:false,cells:[]});
  rows.get(row).cells.push({address:col(column)+row,row,column,value,rawType,formula:null});
 };
 for(let block=0;block<weekRows.length;block++){
  const wr=weekRows[block],titleRow=wr-2,exerciseRow=wr+2,dataRow=wr+4;
  put(titleRow,1,"Explosive / power block "+(block+1));
  put(titleRow,9,"Strength block "+(block+1));
  put(titleRow,25,"Accessory block "+(block+1));
  const starts=[1,3,5,7,9,13,17,21,25,29,33,37];
  for(let index=0;index<starts.length;index++){
   const start=starts[index],width=index<4?2:4;
   const week=index%4+1;
   put(wr,start,"Week "+week);
   merges.push(col(start)+wr+":"+col(start+width-1)+(wr+1));
   if(width===2){
    put(exerciseRow,start,"Hang Clean");
    merges.push(col(start)+exerciseRow+":"+col(start+1)+(exerciseRow+1));
    put(dataRow,start,100+block*10+week);
    put(dataRow,start+1,"x3");
   } else {
    put(exerciseRow,start,index<8?"Front Squat":"Back Lunge");
    put(exerciseRow,start+2,index<8?"KB Swing":"Med Ball Throw");
    merges.push(col(start)+exerciseRow+":"+col(start+1)+(exerciseRow+1));
    merges.push(col(start+2)+exerciseRow+":"+col(start+3)+(exerciseRow+1));
    put(dataRow,start,185);
    put(dataRow,start+1,"x5");
    put(dataRow,start+3,"x8E");
   }
  }
 }
 // Add additional merged title and athlete metadata cells so this fixture matches the workbook family.
 put(1,1,"Athlete: Test Athlete");
 put(3,26,"Back Squat 1RM");
 put(3,29,315);
 merges.push("A1:H2","Z3:AB4");
 return {name:"Test Athlete",hidden:false,hiddenColumns:[],mergedRanges:merges,rows:[...rows.values()].sort((a,b)=>a.row-b.row)};
};

test("recognizes a multi-block merged athlete training grid",()=>{
 const result=interpretLegacyMergedTrainingGrid(makeSheet());
 return result?.disposition==="REVIEW_REQUIRED"&&result.layout==="legacy-merged-athlete-grid"&&
  result.summary.weekBlocks===3&&result.rows.length>=24;
});

test("recognizes the four-section merged-grid variant with 80 movement rows and 16 sessions",()=>{
 const result=interpretLegacyMergedTrainingGrid(makeSheet([11,24,37,50]));
 const assembled=assembleXlsxReviewDraft(result);
 return result?.disposition==="REVIEW_REQUIRED"&&result.summary.weekBlocks===4&&result.rows.length===80&&
  assembled.status==="REVIEW_REQUIRED"&&assembled.draft.sessions.length===16&&
  assembled.draft.sessions.every(session=>session.movements.length===5);
});
test("preserves per-set load and reps without guessing load units",()=>{
  const result=interpretLegacyMergedTrainingGrid(makeSheet());
  const matches=result.rows.filter(row=>row.fields.exercise==="Hang Clean");
  const clean=matches.find(row=>row.fields.week==="1"&&row.sourceDetails.workoutBlock===2);
  const detail=clean?.setDetails?.[0];
  const pass=clean?.setDetails?.length===1&&detail?.loadValue===111&&detail.reps===3&&detail.loadUnit===null&&clean.sourceDetails.loadUnitRequired===true&&clean.fields.notes.includes("does not state a load unit");
  if(!pass)throw Error(JSON.stringify({matches:matches.map(row=>({week:row.fields.week,block:row.sourceDetails.workoutBlock,details:row.setDetails,notes:row.fields.notes})),target:clean}));
  return true;
});

test("keeps Total summary rows as source evidence instead of counting them as sets",()=>{
 const sheet=makeSheet();let row=sheet.rows.find(item=>item.row===16);if(!row)sheet.rows.push(row={row:16,hidden:false,cells:[]});
 row.cells.push({address:"L16",row:16,column:12,value:"total",rawType:"inlineStr",formula:null});sheet.rows.sort((a,b)=>a.row-b.row);
 const result=interpretLegacyMergedTrainingGrid(sheet);
 const source=result.rows.find(item=>item.fields.exercise==="KB Swing"&&item.fields.week==="1"&&item.sourceDetails.workoutBlock===1);
 const assembled=assembleXlsxReviewDraft(result);
 const saved=assembled.draft?.sessions.flatMap(session=>session.movements).find(movement=>movement.exercise==="KB Swing"&&movement.sourceDetails?.additionalFields?.summaryDetails?.length);
 return source?.setDetails.length===1&&source.sourceDetails.summaryDetails.length===1&&source.sourceDetails.summaryDetails[0].repsRaw==="total"&&source.sourceCells.some(cell=>cell.address==="L16"&&cell.raw==="total")&&source.fields.sets==="1"&&source.fields.notes.includes("Total summary row")&&assembled.status==="REVIEW_REQUIRED"&&saved?.prescription.sets===1&&saved.sourceDetails.additionalFields.summaryDetails[0].repsRaw==="total"&&saved.source.some(cell=>cell.address==="L16"&&cell.raw==="total");
});
test("preserves each-side notation as a review issue",()=>{
 const result=interpretLegacyMergedTrainingGrid(makeSheet());
 const movement=result.rows.find(row=>row.fields.exercise==="Med Ball Throw");
 return movement?.setDetails?.[0]?.reps===8&&movement.setDetails[0].each===true&&
  movement.sourceDetails.eachNotationNeedsReview===true&&movement.fields.notes.includes("confirm whether this means per side");
});

test("legacy athlete rows become normal shared workout sessions with set details",()=>{
 const result=interpretLegacyMergedTrainingGrid(makeSheet());
 const assembled=assembleXlsxReviewDraft(result);
 return assembled.status==="REVIEW_REQUIRED"&&assembled.draft.sessions.length===12&&
  assembled.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Workout 2"&&session.movements.some(movement=>
   movement.exercise==="Hang Clean"&&movement.prescription.setDetails?.[0]?.loadValue===111
  ));
});

test("worksheet metadata remains visible as source notes",()=>{
 const result=interpretLegacyMergedTrainingGrid(makeSheet());
 return result.sourceNotes.some(note=>note.text.includes("Athlete: Test Athlete"))&&
  result.sourceNotes.some(note=>note.text.includes("Back Squat 1RM"));
});

return tests;
}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){
 const results=legacyMergedGridTests();console.log(JSON.stringify(results,null,2));if(results.some(result=>!result.pass))process.exitCode=1;
}
