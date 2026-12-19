import { previewImport } from "./preview-delimited.mjs";
// Review-only assembly of parsed rows into source sessions.
// It allocates no BFit IDs and has no persistence, publish, assignment or execution authority.
const validLabel=x=>typeof x==="string"&&x.trim().length>0&&x.length<=120&&!/[\u0000-\u001f\u007f]/.test(x);
const validDate=x=>x===null||typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const clone=x=>JSON.parse(JSON.stringify(x));
const contextKey=r=>JSON.stringify([r.phase??null,r.week??null,r.day??null,r.date??null,r.session??null]);

export function assembleReviewDraft(preview,options={}){
 const hold=(reason,issues=[])=>({status:"HOLD",reason,issues:clone(issues),draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
 try{
  if(!preview||preview.version!=="bfit-import-preview-v1"||preview.authority!=="none"||preview.mode!=="prescription"||preview.disposition!=="REVIEW_REQUIRED"||!Array.isArray(preview.records)||!Array.isArray(preview.blankRows)||!Array.isArray(preview.issues))return hold("unsupported or unsafe preview",preview?.issues??[]);
  if(preview.issues.some(issue=>!Number.isSafeInteger(issue.row)||!preview.records.some(record=>record.sourceRow===issue.row)))return hold("file-level or unlocatable source issue",preview.issues);
  if(preview.records.length>5000||preview.blankRows.length>5000)return hold("source row limit");
  if(options.defaultSessionLabel!==undefined&&!validLabel(options.defaultSessionLabel))return hold("invalid default session label");
  if(options.sessionBySourceRow!==undefined&&(!options.sessionBySourceRow||typeof options.sessionBySourceRow!=="object"||Array.isArray(options.sessionBySourceRow)))return hold("invalid session mapping");
  const grouped=new Map(),unassigned=[],seenRows=new Set();
  for(const r of preview.records){
   if(!r||!Number.isSafeInteger(r.sourceRow)||r.sourceRow<2||seenRows.has(r.sourceRow)||!validDate(r.date??null)||!Array.isArray(r.source)||!r.source.length)return hold("invalid source provenance");
   seenRows.add(r.sourceRow);
   if(r.observation!=null)return hold("prescription import cannot include historical actuals");
   let label=options.sessionBySourceRow?.[String(r.sourceRow)]??r.session??options.defaultSessionLabel??null;
   if(label!==null&&!validLabel(label))return hold("invalid session label");
   if(!r.prescription||typeof r.prescription!=="object"||Array.isArray(r.prescription))return hold("invalid prescription shape");
   const rawExerciseOverride=options.exerciseBySourceRow?.[String(r.sourceRow)];
   if(rawExerciseOverride!==undefined&&rawExerciseOverride!==null&&(!validLabel(String(rawExerciseOverride).trim())||String(rawExerciseOverride).trim().length>120))return hold("invalid exercise label override");
   const exerciseOverride=rawExerciseOverride===undefined||rawExerciseOverride===null?null:String(rawExerciseOverride).trim();
   const exercise=exerciseOverride??r.exercise??null;
   const rowIssues=Array.isArray(r.issues)?clone(r.issues):[];
   const parserIssues=preview.issues.filter(issue=>issue.row===r.sourceRow&&!rowIssues.some(existing=>existing.code===issue.code&&existing.column===issue.column));
   const sourceIssues=[...rowIssues,...clone(parserIssues)];
   const hasCoachNote=[r.notes,r.fields?.notes,r.fields?.note,r.fields?.comment,r.fields?.coachNote,r.prescription?.notes].some(value=>typeof value==="string"&&value.trim()!=="");
   const commentOnly=hasCoachNote&&!exercise;
   const reviewIssues=exerciseOverride?sourceIssues.filter(issue=>!["MISSING_EXERCISE","MISSING_EXERCISE_OR_EXPLICIT_DAY_TYPE"].includes(issue.code)):sourceIssues;
   if(commentOnly&&!reviewIssues.some(issue=>issue.code==="COMMENT_ONLY_SOURCE_ROW_REQUIRES_REVIEW"))reviewIssues.push({code:"COMMENT_ONLY_SOURCE_ROW_REQUIRES_REVIEW",row:r.sourceRow});
   const sourceOnlyRow=!exercise&&(
    r.dayType==="incomplete" ||
    reviewIssues.length>0 ||
    sourceIssues.some(issue=>issue.code==="COMMENT_ONLY_SOURCE_ROW_REQUIRES_REVIEW")
   );
   const explicitDayType=["training","rest","blank","incomplete"].includes(r.dayType)?r.dayType:null;
   const dayType=exerciseOverride&&explicitDayType==="incomplete"?"training":
    !exercise&&!commentOnly&&explicitDayType!=="rest"&&explicitDayType!=="blank"?"incomplete":
    commentOnly?"training":explicitDayType??"training";
   if(!["training","rest","blank","incomplete"].includes(dayType))return hold("invalid day type");
   if(dayType==="training"&&!sourceOnlyRow&&(!validLabel(exercise)||exercise.length>120))return hold("invalid movement label");
   const item={sourceRow:r.sourceRow,sourceId:r.sourceId??null,source:clone(r.source),exercise,metric:r.metric??null,role:r.prescription.role??null,kind:r.prescription.kind??null,group:r.prescription.group??null,prescription:clone(r.prescription),sourceDetails:clone(r.sourceDetails??null),dayType,rowKind:sourceOnlyRow?"coach-note":null,sourceOnly:sourceOnlyRow,reviewIssues};
   if(!label){unassigned.push({sourceContext:{phase:r.phase??null,week:r.week??null,day:r.day??null,date:r.date??null},item,requiresSessionBoundaryReview:true});continue;}
   const key=JSON.stringify([r.phase??null,r.week??null,r.day??null,r.date??null,label]);
   if(!grouped.has(key))grouped.set(key,{sourceContext:{phase:r.phase??null,week:r.week??null,day:r.day??null,date:r.date??null},sourceSessionLabel:label,firstSourceRow:r.sourceRow,dayType,sourceRows:[],movements:[]});
   const group=grouped.get(key);
   if(group.dayType!==dayType)return hold("conflicting day types in one source session");
   group.sourceRows.push(item);
   if(dayType==="training"&&!sourceOnlyRow)group.movements.push(item);
  }
  const sessions=[...grouped.values()].sort((a,b)=>a.firstSourceRow-b.firstSourceRow);
  for(const session of sessions){session.sourceRows.sort((a,b)=>a.sourceRow-b.sourceRow);session.movements.sort((a,b)=>a.sourceRow-b.sourceRow);}
  unassigned.sort((a,b)=>a.item.sourceRow-b.item.sourceRow);
  const gaps=[...preview.blankRows].map(x=>clone(x)).sort((a,b)=>a.sourceRow-b.sourceRow);
  const draft={version:"bfit-import-draft-v1",sourceKind:"delimited-text",sessions,unassignedRows:unassigned,blankRows:gaps,sourceRowCount:preview.records.length+gaps.length,requiresReview:true,requiresSessionBoundaryReview:unassigned.length>0};
  return {status:"REVIEW_REQUIRED",draft,authority:"none",saveAuthorized:false,executionAuthorized:false};
 }catch{return hold("invalid review draft input");}
}

function tests(){
 const results=[],test=(name,fn)=>{try{if(!fn())throw Error("assertion");results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e)});}};
 const base={version:"bfit-import-preview-v1",mode:"prescription",authority:"none",disposition:"REVIEW_REQUIRED",issues:[],blankRows:[{sourceRow:5,source:[{column:1,header:"day",raw:""}]}],records:[
  {sourceRow:2,sourceId:null,source:[{column:1,header:"date",raw:"2027-01-04"}],phase:"Prep",week:"1",day:"Monday",date:"2027-01-04",session:"AM",dayType:null,exercise:"Squat",prescription:{sets:3,reps:5,load:{value:100,unit:"lb"},loadBasis:"combined",sideBasis:"total",role:"main",kind:"strength"},observation:null},
  {sourceRow:3,sourceId:null,source:[{column:1,header:"date",raw:"2027-01-04"}],phase:"Prep",week:"1",day:"Monday",date:"2027-01-04",session:"AM",dayType:null,exercise:"RDL",prescription:{sets:3,reps:8,load:null,loadBasis:null,sideBasis:"total",role:"supplemental",kind:"strength"},observation:null},
  {sourceRow:4,sourceId:null,source:[{column:1,header:"date",raw:"2027-01-04"}],phase:"Prep",week:"1",day:"Monday",date:"2027-01-04",session:"PM",dayType:null,exercise:"Sprint",prescription:{distance:{value:20,unit:"m"},role:"main",kind:"sprint"},observation:null}
 ]};
 const run=(p=base,o={})=>assembleReviewDraft(p,o);
 test("invalid prescription shape is held",()=>{const p=clone(base);p.records[0].prescription="3x5";return run(p).status==="HOLD";});
 test("source metric is retained in the assembled draft",()=>{const p=clone(base);p.records[0].metric="reps";const r=run(p);return r.draft.sessions[0].movements[0].metric==="reps";});
 test("actual CSV parser output assembles into ordered AM and PM sessions",()=>{const csv="id,phase,week,day,date,session,exercise,sets,reps,load,load unit,load basis,side basis,role,kind,distance,distance unit\n,Prep,1,Monday,2027-01-04,AM,Squat,3,5,100,lb,combined,total,main,strength,,\n,Prep,1,Monday,2027-01-04,PM,Sprint,,,,,,,main,sprint,20,m";const parsed=previewImport(csv);const r=run(parsed);const ok=parsed.mode==="prescription"&&parsed.issues.length===0&&r.status==="REVIEW_REQUIRED"&&r.draft.sessions.length===2&&r.draft.sessions[0].movements[0].exercise==="Squat"&&r.draft.sessions[1].movements[0].prescription.distance.value===20;if(!ok)throw Error(JSON.stringify({issues:parsed.issues,rows:parsed.records.map(x=>({row:x.sourceRow,session:x.session,exercise:x.exercise,kind:x.prescription?.kind,load:x.prescription?.load,distance:x.prescription?.distance})),status:r.status,reason:r.reason,sessions:r.draft?.sessions?.map(x=>({label:x.sourceSessionLabel,movements:x.movements.length}))}));return true;});
 test("superset group survives parser and ordered session assembly",()=>{const csv="day,session,movement,superset group,tempo\nMonday,AM,Back squat,A1,3-1-X-0\nMonday,AM,DB row,A1,2-0-2-0";const p=previewImport(csv),r=run(p);return r.status==="REVIEW_REQUIRED"&&r.draft.sessions[0].movements.map(x=>x.group).join(",")==="A1,A1"&&r.draft.sessions[0].movements[0].prescription.tempo==="3-1-X-0";});
 test("real parser row issues remain reviewable and attached to their source movement",()=>{const parsed=previewImport("day,session,exercise,load\nMonday,AM,Squat,100");const result=run(parsed);return parsed.issues.length>0&&parsed.disposition==="REVIEW_REQUIRED"&&result.status==="REVIEW_REQUIRED"&&result.draft.sessions[0].movements[0].reviewIssues.some(x=>x.code==="VALUE_OR_UNIT_UNRESOLVED");});
 test("real parser keeps blank row provenance through assembly",()=>{const parsed=previewImport("day,session,exercise\nMonday,AM,Squat\n\nTuesday,PM,Sprint");const r=run(parsed);return r.status==="REVIEW_REQUIRED"&&r.draft.blankRows.some(x=>x.sourceRow===3)&&r.draft.sourceRowCount===3;});
 test("same-day AM and PM remain separate sessions",()=>{const r=run();return r.status==="REVIEW_REQUIRED"&&r.draft.sessions.length===2&&r.draft.sessions[0].sourceSessionLabel==="AM"&&r.draft.sessions[1].sourceSessionLabel==="PM";});
 test("exercise order and source rows preserved",()=>{const r=run();return r.draft.sessions[0].movements.map(x=>x.exercise).join(",")==="Squat,RDL"&&r.draft.sessions[0].movements.map(x=>x.sourceRow).join(",")==="2,3";});
 test("phase week day date and load provenance retained",()=>{const r=run(),s=r.draft.sessions[0];return s.sourceContext.phase==="Prep"&&s.sourceContext.week==="1"&&s.sourceContext.day==="Monday"&&s.sourceContext.date==="2027-01-04"&&s.movements[0].prescription.load.unit==="lb"&&s.movements[0].prescription.loadBasis==="combined";});
 test("blank rows remain visible",()=>run().draft.blankRows[0].sourceRow===5);
 test("missing session labels are not guessed or merged",()=>{const p=clone(base);p.records[0].session=null;p.records[1].session=null;const r=run(p);return r.draft.sessions.length===1&&r.draft.unassignedRows.length===2&&r.draft.requiresSessionBoundaryReview;});
 test("flat exercise-only rows stay reviewable without inventing day or session",()=>{const parsed=previewImport("exercise,sets,reps\nSquat,3,5\nRDL,3,8");const r=run(parsed);return parsed.disposition==="REVIEW_REQUIRED"&&r.status==="REVIEW_REQUIRED"&&r.draft.sessions.length===0&&r.draft.unassignedRows.length===2&&r.draft.unassignedRows.every(x=>x.requiresSessionBoundaryReview);});
 test("explicit default session label groups missing labels",()=>{const p=clone(base);p.records[0].session=null;p.records[1].session=null;const r=run(p,{defaultSessionLabel:"Workout 1"});return r.draft.sessions.some(s=>s.sourceSessionLabel==="Workout 1"&&s.movements.length===2)&&r.draft.unassignedRows.length===0;});
 test("per-row session mapping retained",()=>{const p=clone(base);p.records[0].session=null;p.records[1].session=null;const r=run(p,{sessionBySourceRow:{"2":"AM","3":"PM"}});return r.draft.sessions.length===2&&r.draft.sessions.find(x=>x.sourceSessionLabel==="PM").movements.length===2;});
 test("rest day kept without a movement",()=>{const p=clone(base);p.records=[{...p.records[0],day:"Tuesday",date:"2027-01-05",session:"Rest",dayType:"rest",exercise:null,prescription:{}}];const r=run(p);return r.draft.sessions[0].dayType==="rest"&&r.draft.sessions[0].movements.length===0&&r.draft.sessions[0].sourceRows.length===1;});
 test("incomplete slot retained for review",()=>{const p=clone(base);p.records=[{...p.records[0],dayType:"incomplete",exercise:null}];return run(p).draft.sessions[0].sourceRows[0].dayType==="incomplete"&&run(p).draft.sessions[0].movements.length===0;});
 test("row-located issues remain reviewable while file-level issues still hold",()=>{const p=clone(base);p.issues=[{row:2,code:"AMBIGUOUS_NUMBER",severity:"hold"}];const review=run(p);const bad=clone(base);bad.issues=[{row:null,code:"FILE_STRUCTURE_INVALID",severity:"hold"}];return review.status==="REVIEW_REQUIRED"&&review.draft.sessions[0].movements[0].reviewIssues.some(x=>x.code==="AMBIGUOUS_NUMBER")&&run(bad).status==="HOLD"&&run(bad).draft===null;});
 test("history mode never enters prescription assembler",()=>{const p=clone(base);p.mode="combined";return run(p).status==="HOLD";});
 test("actual history never silently becomes prescription",()=>{const p=clone(base);p.records[0].observation={actual:{value:0,unit:"reps"}};return run(p).status==="HOLD";});
 test("duplicate source row held",()=>{const p=clone(base);p.records[1].sourceRow=2;return run(p).status==="HOLD";});
 test("invalid dates held",()=>{const p=clone(base);p.records[0].date="2027-02-30";return run(p).status==="HOLD";});
 test("no native IDs or write authority allocated",()=>{const r=run();return r.authority==="none"&&!r.saveAuthorized&&!r.executionAuthorized&&!r.draft.sessions.some(s=>Object.hasOwn(s,"id"));});
 test("input remains unchanged",()=>{const p=clone(base),before=JSON.stringify(p);run(p);return JSON.stringify(p)===before;});
 test("deterministic output",()=>JSON.stringify(run())===JSON.stringify(run()));
 return results;
}
export function runTests(){return tests();}
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){
 const result=runTests();console.log(JSON.stringify(result,null,2));if(result.some(x=>!x.pass))process.exitCode=1;
}
