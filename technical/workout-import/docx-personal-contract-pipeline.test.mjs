import { assembleDocxReviewDraft } from "./assemble-docx-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalProgramRecord } from "./personal-records-candidate.mjs";
import { createPersonalLocalStore } from "./personal-store-adapter-candidate.mjs";
import { assembleDocxReviewFromDocument } from "./browser-docx-review-bridge.mjs";

const check=(name,fn)=>{try{if(!fn())throw new Error("assertion");return {name,pass:true};}catch(error){return {name,pass:false,error:String(error)};}};
const mkCell=(column,header,raw,row=1)=>({sourceBlock:1,sourceTableRow:row,row,column,header,raw,text:raw,paragraphs:raw?[{index:0,text:raw,style:"Normal",numbering:null,breaks:[]}]:[],span:"1",vertical_merge:null,nested_table:false});
const normalized={
 disposition:"REVIEW_REQUIRED",authority:"none",
 blocks:[
  {kind:"paragraph-note",sourceBlock:0,style:"Normal",text:"Complete the warm-up before lifting."},
  {kind:"table-review",sourceBlock:1,disposition:"REVIEW_REQUIRED",headerRow:0,rows:[
   {sourceRow:1,disposition:"REVIEW_REQUIRED",fields:{day:"Monday",session:"AM",exercise:"Back squat",sets:"3",reps:"5",role:"main",kind:"strength"},sourceCells:[
    mkCell(1,"day","Monday"),mkCell(2,"session","AM"),mkCell(3,"exercise","Back squat"),mkCell(4,"sets","3"),mkCell(5,"reps","5"),mkCell(6,"role","main"),mkCell(7,"kind","strength")
   ]},
   {sourceRow:2,disposition:"BLANK_SOURCE_ROW",fields:{},sourceCells:[mkCell(1,"day","",2),mkCell(2,"session","",2)]}
  ]}
 ]
};
const docxCell=value=>{const paragraphs=(Array.isArray(value)?value:[value]).filter(Boolean);return {text:paragraphs.join("\n"),gridSpan:1,verticalMerge:null,hasNestedTable:false,paragraphs:paragraphs.map((text,index)=>({index,text,style:"Normal",numbering:null,breaks:[]}))};};
const docxTable=(order,rows)=>({order,kind:"table",table:{rows:rows.map((cells,index)=>({row:index+1,cells:cells.map(docxCell)}))}});
const lpDocument={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[
 {order:0,kind:"paragraph",paragraph:{index:0,text:"Sample workout for college freshman female former athlete",style:"Normal",numbering:null,breaks:[]}},
 docxTable(1,[
  ["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
  ["","AM: Full Body / PM: Running","AM: Running / PM: Upper Body","AM: Running / PM: Active Recovery","AM: Cardio / PM: Active Recovery","AM: Legs / PM: Active Recovery","AM: Full Body / PM: Running","AM: Long Run / PM: Active Recovery"],
  ["Week 1","AM: Landmine Squat to Press (4x8) / Dumbbell Bent Over Row (3x8 per arm) / PM: Running","AM(1): Fartlek 20 minutes / - / AM(2): Tempo running 15 minutes / PM: Upper Body","AM: Easy Run / - / PM: Yoga, Pilates, Swimming","35 seconds of work per set / 15 seconds of rest / 3 sets of work per station / 2 laps around room / 45 second rest between laps / 1. 10x high knees / 2. Plank / PM: Yoga","AM: Heavy Sumo Squats (5x5) / Single Leg RDL (3x8 per leg) / PM: Active Recovery","AM: Dumbbell Clean (6x3 per arm) / Dumbbell Split Squat (3x5 per leg) / PM: Running","AM: Long Run / - / PM: Active Recovery"]
 ])
]};
const mcDocument={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[
 {order:0,kind:"paragraph",paragraph:{index:0,text:"GPP - Phase I",style:"Normal",numbering:null,breaks:[]}},
 docxTable(1,[
  ["D","Monday","Tuesday","Thursday","Friday","Wednesday/Saturday"],
  ["W",
   ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Explosive)"],
   ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Strength"],
   ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Jumps (Reactive)"],
   ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Strength"],
   ["Warm up","(static / dynamic mobility)","Isometrics","Core","Jump Rope","Jump drills","Hip Mobility"]
  ],
  ["",
   ["Explosive Plyo Circuit -","2x Ascending Plyo Ladder (10x Jump Squat, JS+Alternating Lunge Jump, JS+ALJ+Tuck Jump, JS+ALJ+TJ+Alternating Split Jump) w/ 30 second break bw reps, 9 minute break bw sets"],
   ["Barbell Deadlift from Elevated Platform (bar at upper shin) 3x6 @ 80%","Barbell Split Squat 3x6 per leg @ 115?(I use 135lb adjust accordingly)","Weight Room Circuit - 3 rounds of every station","Assisted Pistol Squat (elevated or band/TRX assisted) x8 per leg / Dumbbell Pushup+Row x8 per arm @ 10lb","Nordic Curls x6 / Pullups x6","Isometric RFD Circuit","Single Leg Wall Sit RFD (5 second contractions) / Seated RFD Hamstring Curls (5 second contractions) / Single Leg Achilles RFD Wall Push (5 second contractions per leg)"],
   ["Multi-directional Single Leg (hold free leg in front) Pogos (forward, backward, lateral left, lateral right) @ 10 meters","5-5-5 Elastic Plyo Circuit (5 Pogo Jumps, 5 Tuck Jumps, 5 Alternating Split Jumps) - 3 sets w/ 2 minute rest bw sets","Jump Rope - 3x1 minute freestyle"],
   ["Single arm Dumbbell power snatch - 6x2 per arm @ 60lb","Barbell Quarter Squat 6x2 @ 2xBodyweight","Circuit (3 rounds at every station)","Heavy Dumbbell Goblet Squat x8 @70% / Bench Press x6 @ 80% / Lat Pulldown x12 @ 70%","Isometric RFD Circuit","Single Leg Wall Sit RFD (5 second contractions) / Seated RFD Hamstring Curls (5 second contractions) / Single Leg Achilles RFD Wall Push (5 second contractions per leg)"],
   ["Hip Mobility-","Fire Hydrant Lifts @ 3x10 per leg / Fire Hydrant Kickbacks @ 3x10 per leg / Lateral Lunges 3x10 per leg","Glute Bridge March 3x20 / Clamshells 3x15 / Lying Side Adductions 3x10 per leg","RDL Airplanes 3x10 per leg / Reverse Crunches 3x15 / Downward Dog to Pike Yoga Flow 3x10","Jump Rope - 5 minute freestyle"]
  ]
 ])
]};
mcDocument.blocks.push(
 {order:2,kind:"paragraph",paragraph:{index:1,text:"3. (Weekend Warrior) Adult Functional Fitness",style:"Normal",numbering:null,breaks:[]}},
 {order:3,kind:"paragraph",paragraph:{index:2,text:"Monday",style:"Normal",numbering:null,breaks:[]}},
 {order:4,kind:"paragraph",paragraph:{index:3,text:"Hill sprints",style:"Normal",numbering:null,breaks:[]}},
 {order:5,kind:"paragraph",paragraph:{index:4,text:"1. Short hill sprints (5x10m, 4x20m)",style:"Normal",numbering:null,breaks:[]}}
);
const lpMatrix=assembleDocxReviewFromDocument(lpDocument);
const mcMatrix=assembleDocxReviewFromDocument(mcDocument);
const lpCandidate=lpMatrix?.status==="REVIEW_REQUIRED"?createProgramContractCandidate(lpMatrix.draft,{name:"L.P. Weekly Workout"}):lpMatrix;
const mcCandidate=mcMatrix?.status==="REVIEW_REQUIRED"?createProgramContractCandidate(mcMatrix.draft,{name:"M.C. Phase I"}):mcMatrix;
const draftResult=assembleDocxReviewDraft(normalized);
const candidate=draftResult.status==="REVIEW_REQUIRED"?createProgramContractCandidate(draftResult.draft,{name:"Imported DOCX Plan"}):draftResult;
let next=0;
const program=candidate.status==="REVIEW_REQUIRED"?createPersonalProgramRecord(candidate,{
 name:"Imported DOCX Plan",createdAt:"2026-12-15T17:10:00.000Z",
 idFactory:()=>"bfit-docx-"+String(++next).padStart(8,"0"),
 executionMetricBySourceRow:{"2":"repetitions"}
}):null;

async function main(){
 const results=[
  check("DOCX table becomes the shared BFit session draft",()=>draftResult.status==="REVIEW_REQUIRED"&&draftResult.draft.sourceKind==="docx"&&draftResult.draft.sessions[0].movements[0].exercise==="Back squat"),
  check("table boundaries require explicit session labels when no session column exists",()=>{const table=JSON.parse(JSON.stringify(normalized.blocks[1]));for(const row of table.rows){delete row.fields.session;row.sourceCells=row.sourceCells.filter(cell=>cell.header!=="session");}const unassigned=assembleDocxReviewDraft({...normalized,blocks:[table]});return unassigned.status==="REVIEW_REQUIRED"&&unassigned.draft.unassignedRows.length===1&&unassigned.draft.requiresSessionBoundaryReview;}),
  check("user-selected DOCX table session labels are recorded as provenance",()=>{const table=JSON.parse(JSON.stringify(normalized.blocks[1]));for(const row of table.rows){delete row.fields.session;row.sourceCells=row.sourceCells.filter(cell=>cell.header!=="session");}const mapped=assembleDocxReviewDraft({...normalized,blocks:[table]},{sessionLabelByBlock:{"1":"AM"}});return mapped.status==="REVIEW_REQUIRED"&&mapped.draft.sourceNotes.some(note=>note.style==="User mapping"&&note.text==="User-selected session label for source row 2: AM");}),
  check("unassigned DOCX rows can be assigned individually during review",()=>{const table=JSON.parse(JSON.stringify(normalized.blocks[1]));for(const row of table.rows){delete row.fields.session;row.sourceCells=row.sourceCells.filter(cell=>cell.header!=="session");}const mapped=assembleDocxReviewDraft({...normalized,blocks:[table]},{sessionBySourceRow:{"2":"Monday AM"}});return mapped.status==="REVIEW_REQUIRED"&&mapped.draft.sessions[0].sourceSessionLabel==="Monday AM"&&mapped.draft.unassignedRows.length===0;}),
  check("original DOCX table and cell coordinates survive",()=>program?.sessions[0].sourceRows[0].cells.some(c=>c.sourceBlock===1&&c.sourceTableRow===1&&c.column===3&&c.raw==="Back squat")),
  check("paragraph instructions are preserved as source notes",()=>program?.source.notes.length===1&&program.source.notes[0].text==="Complete the warm-up before lifting."),
  check("blank DOCX table rows remain in source provenance",()=>program?.source.blankRows.length===1&&program.source.blankRows[0].sourceRow===3),
  check("Personal record validator accepts DOCX provenance",()=>program?.source.kind==="docx"&&validatePersonalProgramRecord(program)===program),
  check("DOCX import remains review-only until explicit save",()=>draftResult.authority==="none"&&draftResult.saveAuthorized===false&&candidate.authority==="none"),
  check("L.P. weekday DOCX grid becomes exercise-level AM and PM workout sessions",()=>{const ok=lpMatrix?.status==="REVIEW_REQUIRED"&&lpMatrix.draft.sourceKind==="docx"&&lpMatrix.sourceLayout==="docx-day-overview-weekly-table"&&lpMatrix.draft.sessions.length===15&&lpMatrix.draft.sessions.reduce((total,session)=>total+session.movements.length,0)>=15&&lpMatrix.draft.sessions.some(session=>session.movements.length>1);if(!ok)throw new Error(JSON.stringify({status:lpMatrix?.status,sourceLayout:lpMatrix?.sourceLayout,profile:lpMatrix?.workoutProfileReview?.profile,sessions:lpMatrix?.draft?.sessions?.map(session=>({label:session.sourceSessionLabel,week:session.sourceContext.week,day:session.sourceContext.day,movements:session.movements.map(movement=>movement.exercise)}))}));return true;}),
  check("L.P. and M.C. paragraph workouts survive Personal record construction with all source cells",()=>{
    for(const candidate of [lpCandidate,mcCandidate]){
      let serial=0;const metrics=Object.fromEntries(candidate.candidate.sessions.flatMap(session=>session.movements).map(m=>[m.sourceRow,"repetitions"]));
      const saved=createPersonalProgramRecord(candidate,{name:"Paragraph workout",createdAt:"2026-12-21T12:00:00.000Z",idFactory:()=>"bfit-paragraph-"+String(++serial).padStart(8,"0"),executionMetricBySourceRow:metrics});
      if(validatePersonalProgramRecord(saved)!==saved||saved.sessions.length!==candidate.candidate.sessions.length||
        saved.sessions.some((session,index)=>JSON.stringify(session.sourceRows.map(r=>r.cells))!==JSON.stringify(candidate.candidate.sessions[index].sourceRows.map(r=>r.cells))))return false;
    }
    return true;
  }),
  check("L.P. AM and PM workout blocks become separate sessions without merging day labels",()=>{const ok=lpMatrix.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Monday AM")&&lpMatrix.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Monday PM")&&lpMatrix.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Tuesday AM 1")&&lpMatrix.draft.sessions.some(session=>session.sourceSessionLabel==="Week 1 / Tuesday AM 2");if(!ok)throw new Error(JSON.stringify(lpMatrix.draft.sessions.map(session=>session.sourceSessionLabel)));return true;}),
  check("L.P. weekday DOCX grid preserves overview notes and parses explicit exercise prescriptions",()=>{const first=lpMatrix.draft.sessions[0];const ok=lpMatrix.draft.sourceNotes.some(note=>note.text.includes("AM: Full Body / PM: Running"))&&first.sourceSessionLabel==="Week 1 / Monday AM"&&first.movements[0].prescription.protocol.includes("Landmine Squat to Press (4x8)")&&first.movements[0].prescription.sets===4&&first.movements[0].prescription.reps===8;if(!ok)throw new Error(JSON.stringify({notes:lpMatrix.draft.sourceNotes,sessions:lpMatrix.draft.sessions.map(session=>({label:session.sourceSessionLabel,movements:session.movements.map(m=>({exercise:m.exercise,prescription:m.prescription}))}))}));return true;}),
  check("M.C. GPP DOCX table routes through the existing paragraph-and-weekly-table adapter",()=>mcMatrix?.status==="REVIEW_REQUIRED"&&mcMatrix.workoutProfileReview?.profile==="paragraph-and-weekly-table-workout"&&mcMatrix.draft.sourceKind==="docx"&&mcMatrix.draft.sessions.some(session=>session.sourceContext.phase==="GPP - Phase I"&&session.sourceContext.day==="Wednesday/Saturday")),
  check("M.C. DOCX keeps warm-up sections as source notes, splits main exercises, and preserves later paragraph programs",()=>mcMatrix.draft.sourceNotes.some(note=>note.text==="Isometrics")&&mcMatrix.draft.sessions.some(session=>session.sourceContext.phase==="GPP - Phase I"&&session.movements.some(movement=>movement.exercise==="Ascending Plyo Ladder"))&&mcMatrix.draft.sessions.some(session=>session.sourceContext.phase==="GPP - Phase I"&&session.movements.some(movement=>movement.group==="Weight Room Circuit"))&&mcMatrix.draft.sessions.some(session=>session.sourceContext.phase.startsWith("3. (Weekend Warrior)")&&session.sourceContext.day==="Monday")),
  check("M.C. DOCX table preserves unparsed circuit text and does not invent dates",()=>{const gpp=mcMatrix.draft.sessions.filter(session=>session.sourceContext.phase==="GPP - Phase I");const plyo=gpp.flatMap(session=>session.movements).find(m=>m.prescription.protocol.includes("Ascending Plyo Ladder"));return gpp.length===5&&gpp.every(session=>(session.date??null)===null)&&plyo?.prescription.sets===2&&(plyo?.prescription.reps??null)===null;}),
  check("M.C. full DOCX keeps pre-table warm-up and both later program sections",()=>{const sourceTable=mcDocument.blocks.find(block=>block.kind==="table");const paragraph=(order,index,text)=>({order,kind:"paragraph",paragraph:{index,text,style:"Normal",numbering:null,breaks:[]}});const full={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[
   paragraph(0,0,"GPP - Phase I"),paragraph(1,2,"WARMUP"),paragraph(2,3,"Static Mobility - ankle and hip circles"),
   paragraph(3,4,"Dynamic Mobility - walking lunges"),paragraph(4,5,"Isometrics - 5 sets of 45 second holds"),
   paragraph(5,6,"Core - 3 sets of plank work"),paragraph(6,7,"Jump Rope - 100 contacts"),paragraph(7,8,"Jump Drills - skips and bounds"),
   {...sourceTable,order:8},paragraph(9,12,"3. (Weekend Warrior) Adult Functional Fitness"),paragraph(10,13,"Monday"),
   paragraph(11,14,"Hill sprints"),paragraph(12,15,"1. Short hill sprints (5x10m, 4x20m, 3x30m)"),
   paragraph(13,76,"Combo Linebacker (Micah Parsons)"),paragraph(14,77,"Monday"),paragraph(15,78,"Pool jumps"),
   paragraph(16,79,"1. Double leg chest deep 3x10"),paragraph(17,81,"Weight room"),paragraph(18,82,"1. Power clean 5x3")
  ]};const result=assembleDocxReviewFromDocument(full);const warmup=result.draft?.sessions.find(session=>session.sourceContext.phase==="GPP - Phase I"&&session.sourceContext.day==="General warm-up");const combo=result.draft?.sessions.find(session=>session.sourceContext.phase.startsWith("Combo Linebacker")&&session.sourceContext.day==="Monday");const names=result.draft?.sessions.flatMap(session=>session.movements.map(movement=>movement.exercise))??[];return result.status==="REVIEW_REQUIRED"&&warmup?.movements.some(movement=>movement.exercise.startsWith("Static Mobility"))&&warmup?.movements.some(movement=>movement.exercise.startsWith("Jump Rope"))&&result.draft.sessions.some(session=>session.sourceContext.phase.startsWith("3. (Weekend Warrior)")&&session.movements.some(movement=>movement.exercise.includes("Short hill sprints")))&&combo?.movements.some(movement=>movement.exercise.includes("Double leg chest deep"))&&combo?.movements.some(movement=>movement.exercise.includes("Power clean"))&&!names.includes("Pool jumps")&&!names.includes("Weight room");}),
  check("weekly DOCX candidates remain review-only and enter the shared Personal contract",()=>lpMatrix.authority==="none"&&lpMatrix.saveAuthorized===false&&lpMatrix.executionAuthorized===false&&lpCandidate.status==="REVIEW_REQUIRED"&&mcCandidate.status==="REVIEW_REQUIRED")
 ];
 let snapshot={schema:1,revision:0,quarantined:false,rows:[]};
 const authority={
  inspectAuthority:async()=>({status:"ready",snapshot:JSON.parse(JSON.stringify(snapshot))}),
  mutateAuthority:async(_idb,{expectedRevision,decide})=>{
   if(expectedRevision!==snapshot.revision)return {ok:false,revision:snapshot.revision,error:"stale"};
   const map=new Map(snapshot.rows);
   const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(String(key),String(value)),removeItem:key=>map.delete(key)};
   const decision=decide(storage);
   if(!decision?.ok)return {...decision,revision:snapshot.revision};
   snapshot={schema:1,revision:snapshot.revision+1,quarantined:false,rows:[...map]};
   return {...decision,revision:snapshot.revision};
  }
 };
 const store=createPersonalLocalStore(authority);
 const initial=await store.read(null);
 const saved=await store.saveProgram(null,program,{expectedRevision:initial.revision});
 const loaded=await store.read(null);
 results.push(check("DOCX program saves and reloads through Personal local-store adapter",()=>saved.ok&&saved.revision===1&&loaded.status==="ready"&&loaded.programs[0].source.kind==="docx"));
 results.push(check("reloaded DOCX program retains notes and blank rows",()=>loaded.programs[0].source.notes[0].text==="Complete the warm-up before lifting."&&loaded.programs[0].source.blankRows[0].sourceRow===3));
 results.push(check("Personal record validator rejects malformed DOCX table provenance",()=>{const bad=JSON.parse(JSON.stringify(program));bad.sessions[0].sourceRows[0].cells[0].sourceBlock=-1;try{validatePersonalProgramRecord(bad);return false;}catch{return true;}}));
 console.log(JSON.stringify({results,stages:{draft:draftResult.status,candidate:candidate.status,sourceKind:program?.source.kind,store:loaded.status,lpWeeklyDocx:lpMatrix?.status,mcWeeklyDocx:mcMatrix?.status,mcProfile:mcMatrix?.workoutProfileReview?.profile}},null,2));
 if(results.some(x=>!x.pass))process.exitCode=1;
}
await main();
