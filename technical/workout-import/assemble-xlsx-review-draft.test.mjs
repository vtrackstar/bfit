import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";

const tests=[];
const test=(name,fn)=>{try{if(!fn())throw Error("assertion");tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:String(error)});}};
const source=(row,values)=>({sourceRow:row,disposition:"REVIEW_REQUIRED",fields:values,sourceCells:Object.entries(values).map(([key,raw],i)=>({address:String.fromCharCode(65+i)+row,header:key,raw,kind:"literal"}))});
const normalized=(rows,extra={})=>({disposition:"REVIEW_REQUIRED",authority:"none",rows,...extra});

test("XLSX rows flow into shared native session draft",()=>{
 const r=assembleXlsxReviewDraft(normalized([
  source(2,{phase:"Prep",week:"1",day:"Monday",session:"AM",exercise:"Back squat",sets:"3",reps:"5",role:"main",kind:"strength"}),
  source(3,{phase:"Prep",week:"1",day:"Monday",session:"AM",exercise:"DB row",sets:"3",reps:"8",group:"A1"})
 ]));
 return r.status==="REVIEW_REQUIRED"&&r.draft.sourceKind==="xlsx"&&r.draft.sessions.length===1&&r.draft.sessions[0].movements.length===2&&r.draft.sessions[0].movements[0].exercise==="Back squat";
});
test("original XLSX cell coordinates survive shared parser and assembler",()=>{
 const r=assembleXlsxReviewDraft(normalized([source(7,{day:"Tuesday",session:"PM",exercise:"Split squat",reps:"8"})]));
 const cells=r.draft.sessions[0].movements[0].source;
 return cells.some(c=>c.address==="C7"&&c.raw==="Split squat");
});
test("blank source rows remain in draft",()=>{
 const blank={sourceRow:3,disposition:"BLANK_SOURCE_ROW",fields:{},sourceCells:[{address:"A3",raw:null,kind:"literal"}]};
 const r=assembleXlsxReviewDraft(normalized([source(2,{day:"Monday",session:"AM",exercise:"Squat"}),blank,source(4,{day:"Tuesday",session:"AM",exercise:"Run"})]));
 return r.status==="REVIEW_REQUIRED"&&r.draft.blankRows[0].sourceRow===3&&r.draft.sourceRowCount===3;
});
test("hidden rows require an explicit include or exclude decision",()=>{
 const r=assembleXlsxReviewDraft(normalized([{sourceRow:3,disposition:"HIDDEN_SOURCE_ROW",fields:{},sourceCells:[]}]));
 return r.status==="HOLD"&&r.reason.includes("hidden");
});
test("unmapped or ambiguous XLSX rows cannot reach session assembly",()=>{
 const r=assembleXlsxReviewDraft({disposition:"HOLD",authority:"none",rows:[{sourceRow:2,disposition:"HOLD",fields:{},sourceCells:[]}]});
 return r.status==="HOLD";
});
test("no write or execution authority is granted",()=>{
 const r=assembleXlsxReviewDraft(normalized([source(2,{day:"Monday",session:"AM",exercise:"Squat"})]));
 return r.authority==="none"&&r.saveAuthorized===false&&r.executionAuthorized===false;
});
test("explicit rest day rows use the same shared session assembler",()=>{
 const r=assembleXlsxReviewDraft(normalized([source(2,{day:"Sunday",session:"Recovery",dayType:"rest",notes:"Easy walk"})]));
 return r.status==="REVIEW_REQUIRED"&&r.draft.sessions[0].dayType==="rest"&&r.draft.sessions[0].movements.length===0;
});
console.log(JSON.stringify(tests,null,2));
if(tests.some(x=>!x.pass))process.exitCode=1;
