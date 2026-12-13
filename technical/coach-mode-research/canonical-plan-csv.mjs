// Research-only canonical plan CSV, safe bounded literal cells only. Unsupported formula-like text held, no history or authorization.
function canonicalPlanCSV(mode,value){
 const hold=reason=>({status:"HOLD",reason,writeAuthorized:false});
 const header=["schema","tenant","program","lineage","revision","base_revision","id","state","date","session","exercise","sets","reps","side_basis","notes"];
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const safe=(x,n)=>typeof x==="string"&&x.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x)&&!/^[\s\uFEFF\u200B\u200C\u200D]*[=+\-@\t\r\n]/u.test(x)&&! /^[\t\r\n]/.test(x);
 const stringify=rows=>rows.map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(",")).join("\r\n")+"\r\n";
 function grid(state){
  if(!exact(state,["scope","revision","baseRevision","rows"])||!exact(state.scope,["tenant","program","lineage"])||!Object.values(state.scope).every(id)||!ver(state.revision)||!ver(state.baseRevision)||state.revision<state.baseRevision||!Array.isArray(state.rows)||state.rows.length<1||state.rows.length>5000)throw Error("invalid scope");
  const seen=new Set(),rows=[header];
  for(const r of state.rows){
   if(!exact(r,["id","state","prescription"])||!id(r.id)||seen.has(r.id)||!["active","deleted"].includes(r.state))throw Error("invalid record");
   seen.add(r.id);
   const common=["bfit-plan-v1",state.scope.tenant,state.scope.program,state.scope.lineage,String(state.revision),String(state.baseRevision),r.id,r.state];
   if(r.state==="deleted"){
    if(r.prescription!==null)throw Error("invalid tombstone");
    rows.push([...common,"","","","","","",""]);continue;
   }
   const p=r.prescription;
   if(!exact(p,["date","session","exercise","sets","reps","sideBasis","notes"])||!date(p.date)||!id(p.session)||!safe(p.exercise,500)||!p.exercise.trim()||!safe(p.notes,2000)||![p.sets,p.reps].every(v=>Number.isSafeInteger(v)&&v>=1&&v<=999)||!["total","per-side"].includes(p.sideBasis))throw Error("unsafe or unsupported cell");
   rows.push([...common,p.date,p.session,p.exercise,String(p.sets),String(p.reps),p.sideBasis,p.notes]);
  }
  return rows;
 }
 function parse(csv){
  if(typeof csv!=="string"||csv.length>4000000||!csv.length||csv.includes("\0"))throw Error("file limit");
  if(csv.startsWith("\uFEFF"))csv=csv.slice(1);
  const rows=[];let row=[],cell="",state="start";
  const push=()=>{if(cell.length>2200||row.length>=15)throw Error("cell limit");row.push(cell);cell="";state="start";};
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
  if(state==="quoted")throw Error("unclosed quote");
  if(row.length||cell.length||state!=="start")end();
  return rows;
 }
 try{
 if(mode==="export"){
  const csv=stringify(grid(value));if(csv.length>4000000)return hold("file limit");
  return {status:"REVIEW_REQUIRED",csv,writeAuthorized:false};
 }
 if(mode!=="import")return hold("unsupported mode");
 const rows=parse(value);
 if(JSON.stringify(rows[0])!==JSON.stringify(header)||rows.length<2)return hold("canonical header required");
 const meta=rows[1].slice(0,6);
 if(meta[0]!=="bfit-plan-v1"||!meta.slice(1,4).every(id)||!meta.slice(4).every(x=>/^[1-9]\d{0,9}$/.test(x)&&ver(+x)))return hold("invalid metadata");
 const scope={tenant:meta[1],program:meta[2],lineage:meta[3]};
 const result={scope,revision:+meta[4],baseRevision:+meta[5],rows:[]};
 for(const r of rows.slice(1)){
  if(r.length!==header.length||r.slice(0,6).some((x,i)=>x!==meta[i]))return hold("mixed scope or malformed row");
  let prescription=null;
  if(r[7]==="active"){
   if(!/^[1-9]\d{0,2}$/.test(r[11])||!/^[1-9]\d{0,2}$/.test(r[12]))return hold("invalid numeric cell");
   prescription={date:r[8],session:r[9],exercise:r[10],sets:+r[11],reps:+r[12],sideBasis:r[13],notes:r[14]};
  }else if(r[7]!=="deleted"||r.slice(8).some(x=>x!==""))return hold("invalid deletion record");
  result.rows.push({id:r[6],state:r[7],prescription});
 }
 grid(result);
 return {status:"REVIEW_REQUIRED",state:result,writeAuthorized:false};
 }catch{return hold("invalid or unsafe canonical file")}
}
function csvRoundtripTests(merge){
 const scope={tenant:"fixture-team",program:"fixture-program",lineage:"fixture-export"},p={date:"2027-01-10",session:"fixture-am",exercise:"Jump, with reset",sets:2,reps:5,sideBasis:"per-side",notes:'Coach said "reset".\nKeep quality.'};
 const a={id:"fixture-a",state:"active",prescription:p},b={id:"fixture-b",state:"active",prescription:{...p,exercise:"Squat",sideBasis:"total",notes:""}};
 const state=(rows,revision=1)=>({scope,revision,baseRevision:1,rows}),original=state([a,b]),exported=canonicalPlanCSV("export",original).csv;
 const run=csv=>canonicalPlanCSV("import",csv);
 const change=(r,x)=>({...r,prescription:{...r.prescription,...x}});
 const tests=[
 ["exact text and numeric round trip",()=>JSON.stringify(run(exported).state)===JSON.stringify(original)],
 ["quoted commas, quote and multiline notes preserved",()=>run(exported).state.rows[0].prescription.notes===p.notes],
 ["optional UTF8 BOM accepted",()=>run("\uFEFF"+exported).status==="REVIEW_REQUIRED"],
 ["LF record ending accepted",()=>run(exported.replaceAll("\r\n","\n")).status==="REVIEW_REQUIRED"],
 ["unquoted header accepted",()=>run(exported.replace(exported.split("\r\n")[0],exported.split("\r\n")[0].replaceAll('"',""))).status==="REVIEW_REQUIRED"],
 ["blank notes preserved",()=>run(exported).state.rows[1].prescription.notes===""],
 ["nonconflicting CSV reimport merged",()=>{const sheet=run(canonicalPlanCSV("export",state([a,change(b,{sets:3})])).csv).state;const r=merge({scope,base:original,app:state([change(a,{reps:6}),b],2),sheet,editableFrom:"2027-01-01",locks:[],review:null});return r.draft.rows[0].prescription.reps===6&&r.draft.rows[1].prescription.sets===3}],
 ["unchanged CSV import no-op",()=>merge({scope,base:original,app:state([change(a,{reps:6}),b],2),sheet:run(exported).state,editableFrom:"2027-01-01",locks:[],review:null}).appNoop],
 ["explicit tombstone round trip",()=>{const x=state([a,{id:b.id,state:"deleted",prescription:null}]);return JSON.stringify(run(canonicalPlanCSV("export",x).csv).state)===JSON.stringify(x)}],
 ["formula-like text held on export",()=>canonicalPlanCSV("export",state([change(a,{notes:" =SUM(1,2)"}),b])).status==="HOLD"],
 ["formula-like text held on import",()=>run(exported.replace("Jump, with reset","=1+1")).status==="HOLD"],
 ["leading tab formula held",()=>canonicalPlanCSV("export",state([change(a,{notes:"\t=1+1"}),b])).status==="HOLD"],
 ["duplicate ID held",()=>canonicalPlanCSV("export",state([a,a])).status==="HOLD"],
 ["changed scope within file held",()=>run(exported.replace(/"fixture-team"/g,(x,i)=>i>exported.indexOf("fixture-b")-100?'"fixture-other"':x)).status==="HOLD"],
 ["invalid numeric formula held",()=>run(exported.replace('"2","5","per-side"','"=2","5","per-side"')).status==="HOLD"],
 ["date coercion not silently interpreted",()=>run(exported.replace("2027-01-10","1/10/2027")).status==="HOLD"],
 ["wrong header held",()=>run(exported.replace('"schema"','"other"')).status==="HOLD"],
 ["unclosed quote held",()=>run(exported.slice(0,-3)).status==="HOLD"],
 ["empty export held",()=>canonicalPlanCSV("export",state([])).status==="HOLD"],
 ["no actual history or writes",()=>!run(exported).writeAuthorized&&!Object.hasOwn(run(exported).state.rows[0],"actual")]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {canonicalPlanCSV,csvRoundtripTests};
