// Research-only typed prescription subset and literal CSV interchange. Hold dose in seconds; distance dose in metres; no actual history or write authority.
function typedDose(p){
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const safe=(x,n)=>typeof x==="string"&&x.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x)&&!/^[\s\uFEFF\u200B\u200C\u200D]*[=+\-@\t\r\n]/u.test(x);
 const range=(x,limit,integer=true)=>Array.isArray(x)&&x.length===2&&x.every(v=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=limit&&(!integer||Number.isSafeInteger(v))&&Number(v.toFixed(6))===v)&&x[0]<=x[1];
 if(!exact(p,["date","session","order","role","exercise","kind","sets","dose","sideBasis","load","notes"])||typeof p.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date||!/^fixture-[a-z0-9-]{1,80}$/.test(p.session)||!Number.isSafeInteger(p.order)||p.order<1||p.order>10000||!["warmup","main","supplemental","cooldown","recovery"].includes(p.role)||!safe(p.exercise,500)||!p.exercise.trim()||!safe(p.notes,2000)||!["sets-reps","total-reps","sets-hold","sets-distance"].includes(p.kind)||!["total","per-side","per-leg","per-arm"].includes(p.sideBasis))return null;
 if(p.kind==="total-reps"?(p.sets!==null||p.sideBasis!=="total"):!range(p.sets,999))return null;
 if(!range(p.dose,p.kind==="sets-distance"?100000:p.kind==="sets-hold"?3600:999,p.kind!=="sets-distance"))return null;
 if(p.load!==null&&(!["sets-reps","total-reps","sets-hold"].includes(p.kind)||!exact(p.load,["range","unit","basis"])||!range(p.load.range,10000,false)||!["kg","lb"].includes(p.load.unit)||!["combined","per-implement"].includes(p.load.basis)))return null;
 return {date:p.date,session:p.session,order:p.order,role:p.role,exercise:p.exercise,kind:p.kind,sets:p.sets===null?null:[...p.sets],dose:[...p.dose],sideBasis:p.sideBasis,load:p.load===null?null:{range:[...p.load.range],unit:p.load.unit,basis:p.load.basis},notes:p.notes};
}
function selectedStrengthLine(raw,context){
 if(typeof raw!=="string"||raw.length>2000)return null;
 const m=/^(Hang clean|Barbell split squat|RDL|Incline DB press|Lateral raise|DB power snatch|Back squat|Bench press|Floor barbell glute bridge|Seated leg curl|Chest-supported row|Standing calf raise) ([1-9]\d{0,2})(?:–([1-9]\d{0,2}))?×([1-9]\d{0,2})(?:–([1-9]\d{0,2}))?(?:\/(leg|arm|side))?(?: — (.+))?$/i.exec(raw);
 const t=/^(Strict pull-ups) ([1-9]\d{0,2})(?:–([1-9]\d{0,2}))? clean total$/i.exec(raw);
 if(!m&&!t)return null;
 const side=m?.[6]?"per-"+m[6].toLowerCase():"total";
 if(m&&(/^Barbell split squat$/i.test(m[1])?side!=="per-leg":/^DB power snatch$/i.test(m[1])?side!=="per-arm":side!=="total"))return null;
 return typedDose({...context,exercise:m?m[1]:t[1],kind:m?"sets-reps":"total-reps",sets:m?[+m[2],+(m[3]??m[2])]:null,dose:m?[+m[4],+(m[5]??m[4])]:[+t[2],+(t[3]??t[2])],sideBasis:side,load:null,notes:m?(m[7]??""):"clean total"});
}
function typedPlanTable(mode,value){
 const hold=reason=>({status:"HOLD",reason,writeAuthorized:false});
 const header=["schema","tenant","program","lineage","revision","base_revision","id","state","date","session","order","role","exercise","kind","sets_min","sets_max","dose_min","dose_max","side_basis","load_min","load_max","load_unit","load_basis","notes"];
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const pair=(a,b)=>{if(a===""&&b==="")return null;const n=/^(?:[1-9]\d{0,5}(?:\.\d{1,6})?|0\.\d{1,6})$/;if(!n.test(a)||!n.test(b))throw Error("invalid range");return [+a,+b];};
 function grid(state){
  if(!exact(state,["scope","revision","baseRevision","rows"])||!exact(state.scope,["tenant","program","lineage"])||!Object.values(state.scope).every(id)||!ver(state.revision)||!ver(state.baseRevision)||state.revision<state.baseRevision||!Array.isArray(state.rows)||!state.rows.length||state.rows.length>5000)throw Error("invalid scope");
  const seen=new Set(),orders=new Set(),rows=[header];
  for(const r of state.rows){
   if(!exact(r,["id","state","prescription"])||!id(r.id)||seen.has(r.id)||!["active","deleted"].includes(r.state))throw Error("invalid row");
   seen.add(r.id);const common=["bfit-typed-v2",state.scope.tenant,state.scope.program,state.scope.lineage,String(state.revision),String(state.baseRevision),r.id,r.state];
   if(r.state==="deleted"){if(r.prescription!==null)throw Error("invalid tombstone");rows.push([...common,...Array(16).fill("")]);continue;}
   const p=typedDose(r.prescription);if(!p)throw Error("unsupported dose");
   const k=JSON.stringify([p.date,p.session,p.order]);if(orders.has(k))throw Error("duplicate order");orders.add(k);
   rows.push([...common,p.date,p.session,String(p.order),p.role,p.exercise,p.kind,...(p.sets?.map(String)??["",""]),...p.dose.map(String),p.sideBasis,...(p.load?[...p.load.range.map(String),p.load.unit,p.load.basis]:["","","",""]),p.notes]);
  }
  return rows;
 }
 function parse(csv){
  if(typeof csv!=="string"||csv.length>4000000||!csv.length||csv.includes("\0"))throw Error("file limit");
  if(csv.startsWith("\uFEFF"))csv=csv.slice(1);
  const rows=[];let row=[],cell="",state="start";
  const push=()=>{if(cell.length>2200||row.length>=24)throw Error("cell limit");row.push(cell);cell="";state="start";};
  const end=()=>{push();if(rows.length>=5001)throw Error("row limit");rows.push(row);row=[];};
  for(let i=0;i<csv.length;i++){
   const ch=csv[i];
   if(state==="quoted"){if(ch==='"'){if(csv[i+1]==='"'){cell+='"';i++;}else state="closed";}else cell+=ch;}
   else if(ch===","){push();}
   else if(ch==="\n"||ch==="\r"){if(ch==="\r"){if(csv[i+1]!=="\n")throw Error("invalid line ending");i++;}end();}
   else if(state==="closed")throw Error("trailing quote data");
   else if(ch==='"'){if(state!=="start")throw Error("unexpected quote");state="quoted";}
   else{cell+=ch;state="bare";}
   if(cell.length>2200)throw Error("cell limit");
  }
  if(state==="quoted")throw Error("unclosed quote");if(row.length||cell.length||state!=="start")end();return rows;
 }
 try{
 if(mode==="export"){const csv=grid(value).map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(",")).join("\r\n")+"\r\n";if(csv.length>4000000)return hold("file limit");return {status:"REVIEW_REQUIRED",csv,writeAuthorized:false};}
 if(mode!=="import")return hold("invalid mode");
 const rows=parse(value);if(JSON.stringify(rows[0])!==JSON.stringify(header)||rows.length<2)return hold("typed header required");
 const meta=rows[1].slice(0,6);if(meta[0]!=="bfit-typed-v2"||!meta.slice(1,4).every(id)||!meta.slice(4).every(x=>/^[1-9]\d{0,9}$/.test(x)&&ver(+x)))return hold("invalid metadata");
 const state={scope:{tenant:meta[1],program:meta[2],lineage:meta[3]},revision:+meta[4],baseRevision:+meta[5],rows:[]};
 for(const r of rows.slice(1)){
  if(r.length!==24||r.slice(0,6).some((x,i)=>x!==meta[i]))return hold("mixed metadata");
  let prescription=null;
  if(r[7]==="active"){
   if(!/^[1-9]\d{0,4}$/.test(r[10]))return hold("invalid order");
   const range=pair(r[19],r[20]);if(range===null&&(r[21]||r[22]))return hold("orphan load metadata");
   prescription=typedDose({date:r[8],session:r[9],order:+r[10],role:r[11],exercise:r[12],kind:r[13],sets:pair(r[14],r[15]),dose:pair(r[16],r[17]),sideBasis:r[18],load:range===null?null:{range,unit:r[21],basis:r[22]},notes:r[23]});if(!prescription)return hold("unsupported typed dose");
  }else if(r[7]!=="deleted"||r.slice(8).some(x=>x!==""))return hold("invalid tombstone");
  state.rows.push({id:r[6],state:r[7],prescription});
 }
 grid(state);return {status:"REVIEW_REQUIRED",state,writeAuthorized:false};
 }catch{return hold("invalid or unsafe typed file")}
}
function typedPlanMerge(input,merge){
 const hold=reason=>({status:"HOLD",reason,writeAuthorized:false});
 try{
 for(const s of [input.base,input.app,input.sheet])if(typedPlanTable("export",s).status!=="REVIEW_REQUIRED")return hold("invalid typed input");
 const r=merge(input,typedDose);
 if(r.status==="REVIEW_REQUIRED"&&r.draft&&typedPlanTable("export",r.draft).status!=="REVIEW_REQUIRED")return hold("merged order collision or invalid draft; review full placement");
 return r;
 }catch{return hold("invalid typed merge")}
}
function typedDoseTests(merge){
 const ctx={date:"2027-01-10",session:"fixture-am",order:1,role:"main"},scope={tenant:"fixture-team",program:"fixture-program",lineage:"fixture-export"};
 const a={id:"fixture-a",state:"active",prescription:selectedStrengthLine("Barbell split squat 2×4/leg",ctx)},b={id:"fixture-b",state:"active",prescription:selectedStrengthLine("Strict pull-ups 4–6 clean total",{...ctx,order:2})};
 const state=(rows,revision=1)=>({scope,revision,baseRevision:1,rows}),base=state([a,b]);
 const change=(r,v)=>({...r,prescription:{...r.prescription,...v}});
 const roundtrip=s=>typedPlanTable("import",typedPlanTable("export",s).csv);
 const run=(extra={})=>typedPlanMerge({scope,base,app:state([a,b],2),sheet:base,editableFrom:"2027-01-01",locks:[],review:null,...extra},merge);
 const tests=[
 ["range sets and repetitions",()=>{const x=selectedStrengthLine("Seated leg curl 1–2×8–12 — controlled",ctx);return x.sets.join()==="1,2"&&x.dose.join()==="8,12"&&x.notes==="controlled"}],
 ["per leg preserved",()=>a.prescription.sideBasis==="per-leg"],
 ["per arm preserved",()=>selectedStrengthLine("DB power snatch 1–2×2/arm — crisp",ctx).sideBasis==="per-arm"],
 ["total target no invented sets",()=>b.prescription.sets===null&&b.prescription.dose.join()==="4,6"],
 ["unknown load retained",()=>a.prescription.load===null],
 ["missing side held",()=>selectedStrengthLine("Barbell split squat 2×4",ctx)===null],
 ["reversed range held",()=>selectedStrengthLine("RDL 2×8–6",ctx)===null],
 ["unsupported extra qualifier held",()=>selectedStrengthLine("RDL 2×6 @ 80%",ctx)===null],
 ["typed CSV round-trip",()=>JSON.stringify(roundtrip(base).state)===JSON.stringify(base)],
 ["explicit kg range preserved",()=>roundtrip(state([change(a,{load:{range:[20,22.5],unit:"kg",basis:"per-implement"}}),b])).state.rows[0].prescription.load.range[1]===22.5],
 ["hold prescription distinct from repetitions",()=>roundtrip(state([change(a,{kind:"sets-hold",dose:[20,30]}),b])).state.rows[0].prescription.kind==="sets-hold"],
 ["distance prescription distinct",()=>roundtrip(state([change(a,{kind:"sets-distance",dose:[10,15]}),b])).state.rows[0].prescription.kind==="sets-distance"],
 ["distance load unsupported",()=>typedDose({...a.prescription,kind:"sets-distance",load:{range:[10,10],unit:"kg",basis:"combined"}})===null],
 ["zero not fabricated from blank",()=>typedDose({...a.prescription,load:{range:[0,0],unit:"kg",basis:"combined"}})===null],
 ["nonconflicting reimport",()=>{const r=run({app:state([change(a,{dose:[5,5]}),b],2),sheet:roundtrip(state([a,change(b,{dose:[6,8]})])).state});return r.draft.rows[0].prescription.dose[0]===5&&r.draft.rows[1].prescription.dose[1]===8}],
 ["same prescription competing ranges held",()=>run({app:state([change(a,{dose:[5,5]}),b],2),sheet:state([change(a,{sets:[3,3]}),b],2)}).draft===null],
 ["completed typed prescription protected",()=>run({sheet:state([change(a,{dose:[6,6]}),b],2),locks:[{id:a.id,reason:"completed"}]}).draft===null],
 ["explicit order survives CSV",()=>roundtrip(base).state.rows[1].prescription.order===2],
 ["physical row order is not training order",()=>run({sheet:state([b,a])}).appNoop],
 ["order collision in independently added rows held",()=>{const c={...a,id:"fixture-c",prescription:{...a.prescription,order:3}},d={...b,id:"fixture-d",prescription:{...b.prescription,order:3}};return run({app:state([a,b,c],2),sheet:state([a,b,d],2)}).status==="HOLD"}],
 ["formula-like text held",()=>typedPlanTable("export",state([change(a,{notes:"=1+1"}),b])).status==="HOLD"],
 ["no invented actual or write",()=>run().status==="REVIEW_REQUIRED"&&!run().writeAuthorized&&!run().actualHistoryChanged]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {typedDose,selectedStrengthLine,typedPlanTable,typedPlanMerge,typedDoseTests};
