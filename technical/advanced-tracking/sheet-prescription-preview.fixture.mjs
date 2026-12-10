// Fictional sheet-row interpretation candidate; no write or assignment path.
import {parse} from "./prescription-interpreter.fixture.mjs";
function sheetInterpretation(parse){
 const empty=v=>v===null||v===undefined||v==="";
 function inspect(row){
  const result={status:"review",exerciseId:null,rawFields:null,interpretation:null,warnings:[],assignmentAuthorized:false};
  if(!row||row.kind!=="exercise"||!Array.isArray(row.fields)||row.fields.length!==20||row.fields[3]!==row.id){result.warnings.push("invalid plan row");return result;}
  const f=row.fields;result.exerciseId=row.id;result.rawFields=f.slice();
  const name=f[6],variant=f[7],count=f[10],min=f[11],max=f[12],unit=f[13],basis=f[14],load=f[15],intensity=f[16],pace=f[17],rest=f[18],cue=f[19];
  // Preserve separate sheet fields. Only construct a narrow candidate when semantics are explicit.
  if(typeof name!=="string"||!name.trim()||!Number.isSafeInteger(count)||count<=0||typeof min!=="number"||min!==max||min<=0||!Number.isFinite(min)||basis!=="total"){result.warnings.push("review structured dose and basis");return result;}
  if([load,pace,cue].some(x=>!empty(x))){result.warnings.push("review additional load, pace or coaching instruction");return result;}
  const label=[name,variant].filter(x=>!empty(x)).join(" ").trim().toLowerCase();
  let notation;
  if(["hill sprint","sled sprint","flat sprint","band sprint"].includes(label)&&["m","yd"].includes(unit)&&empty(intensity))notation=`${count} x ${min}${unit} ${label}`;
  else if(["iso","isometric hold"].includes(label)&&["s","min"].includes(unit)&&(empty(intensity)||typeof intensity==="string"&&/^\d+(?:\.\d+)?%(?: (?:MVC|1RM|perceived effort))?$/i.test(intensity)))notation=`${count} x ${min}${unit} ISO total${empty(intensity)?"":" @"+intensity}`;
  else if(["flying sprint","fly sprint"].includes(label)&&["m","yd"].includes(unit)&&empty(intensity))notation=`${count} x flying ${min}${unit}`;
  else {result.warnings.push("unmapped structured exercise or intensity; retain source");return result;}
  const p=parse(notation);result.interpretation=p;result.warnings.push(...p.warnings);
  if(!empty(rest)){if(typeof rest==="number"&&Number.isFinite(rest)&&rest>=0){result.rest={seconds:rest,basis:null};result.warnings.push("confirm recovery interval basis");}else result.warnings.push("review recovery value");}
  result.declaredQuality=f[8];result.declaredIntent=f[9];
  result.status=p.status==="candidate"&&result.warnings.length===0?"candidate":"review";return result;
 }
 return {inspect};
}
export const {inspect}=sheetInterpretation(parse);
function check(s){
 let n=0;const ok=x=>{if(!x)throw Error("sheet assertion "+n);n++;};
 const r={kind:"exercise",id:"E1",fields:["2027-02-01",1,"S1","E1",1,null,"Hill sprint",null,"acceleration","develop",6,10,10,"m","total",null,null,null,null,null]};
 const edit=(i,v)=>({...r,fields:r.fields.map((x,j)=>i===j?v:x)});
 const p=s.inspect(r);ok(p.status==="candidate"&&p.interpretation.planned.distanceM===60);ok(p.declaredQuality==="acceleration"&&p.interpretation.context.quality===null);ok(!p.assignmentAuthorized);
 ok(s.inspect(edit(12,20)).status==="review");ok(s.inspect(edit(14,"per side")).status==="review");ok(s.inspect(edit(18,90)).rest.basis===null);ok(s.inspect(edit(15,"10kg")).interpretation===null);
 const iso={...r,fields:r.fields.map((x,j)=>({6:"ISO",13:"s",16:"95%"})[j]??x)};
 const i=s.inspect(iso);ok(i.interpretation.context.intensity.percent===95&&i.status==="review");
 ok(s.inspect({...r,id:"OTHER"}).status==="review");ok(s.inspect(edit(19,"if ready")).rawFields[19]==="if ready");ok(s.inspect(edit(6,"Sled push")).interpretation===null);ok(s.inspect(edit(6,"Sled sprint")).interpretation.context.resistance==="sled");return n;
}
export const runSyntheticTests=()=>check({inspect});
