// Shared BFit workout-import preview core. Read-only: no persistence, credentials, or production authority.
// Run: node technical/coach-mode-research/import-preview.mjs
function previewImport(input, options={}) {
  const mode=options.mode??"prescription", delimiter=options.delimiter??",";
  if(!["prescription","history","combined"].includes(mode)||![",","\t"].includes(delimiter))throw Error("unsupported mode or delimiter");
  if(typeof input!=="string"||input.length>500000)throw Error("input size/type limit");
  if(input.charCodeAt(0)===0xfeff)input=input.slice(1);
  const table=[];let row=[],cell="",quoted=false,closed=false,started=false;
  function field(){if(cell.length>8192)throw Error("cell limit");row.push(cell);if(row.length>64)throw Error("column limit");cell="";closed=false;started=false;}
  function line(){field();table.push(row);if(table.length>5001)throw Error("row limit");row=[];}
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(c==="\0")throw Error("NUL not permitted");
    if(quoted){if(c==='"'){if(input[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
    if(c===delimiter){field();continue;}
    if(c==="\r"||c==="\n"){if(c==="\r"&&input[i+1]==="\n")i++;line();continue;}
    if(closed)throw Error("characters after quoted field");
    if(c==='"'){if(started)throw Error("quote in unquoted field");quoted=true;started=true;continue;}
    cell+=c;started=true;
  }
  if(quoted)throw Error("unterminated quoted field");
  if(row.length||cell.length||started||closed)line();
  if(!table.length)throw Error("missing header");
  const aliases={id:"id","row id":"id","source id":"id",date:"date",day:"day",week:"week",phase:"phase",session:"session","session name":"session",exercise:"exercise","exercise name":"exercise",movement:"exercise","movement name":"exercise",activity:"exercise",prescription:"protocol",protocol:"protocol",cue:"cues","key cue":"cues",cues:"cues",purpose:"purpose",surface:"surface",equipment:"equipment",group:"group","superset":"group","superset group":"group",pairing:"group","exercise group":"group",tempo:"tempo",sets:"sets","sets min":"setsMin","sets max":"setsMax",reps:"reps","reps total":"reps","repetitions total":"reps","reps min":"repsMin","reps max":"repsMax",distance:"distance", "distance unit":"distanceUnit",height:"height","jump height":"height","height unit":"heightUnit","jump height unit":"heightUnit",duration:"time","duration unit":"timeUnit",load:"load",weight:"load","load unit":"loadUnit","weight unit":"loadUnit","load basis":"loadBasis","weight basis":"loadBasis","load min":"loadMin","load max":"loadMax","weight min":"loadMin","weight max":"loadMax","side basis":"sideBasis",contacts:"contacts","jump contacts":"contacts",intervals:"intervals",rounds:"rounds",work:"work","work unit":"workUnit",recovery:"recovery","recovery time":"recovery","recovery unit":"recoveryUnit",stations:"stations",implement:"implement","landing notes":"landingNotes",time:"time","time unit":"timeUnit",role:"role","training role":"role",kind:"kind","movement kind":"kind","exercise kind":"kind","day type":"dayType",rest:"rest","rest unit":"restUnit","hold":"hold","hold unit":"holdUnit",effort:"effort","effort unit":"effortUnit","target":"target","target unit":"targetUnit","actual":"actual","actual unit":"actualUnit",metric:"metric",status:"status",notes:"notes"};
  const head=table[0].map(h=>h.trim().toLowerCase().replace(/[_-]+/g," ").replace(/\s+/g," "));
  const mapped=head.map(h=>Object.hasOwn(aliases,h)?aliases[h]:null);
  if(!mapped.includes("exercise")&&!mapped.includes("dayType"))throw Error("exercise or explicit day-type header required");
  if(new Set(mapped.filter(Boolean)).size!==mapped.filter(Boolean).length)throw Error("duplicate canonical header");
  const issues=[],records=[],blankRows=[],seen=new Set();
  const issue=(row,column,code)=>issues.push({row,column,code,severity:"hold"});
  const str=s=>s.trim();
  const units=new Set(["m","km","yd","ft","in","mi","s","sec","min","kg","lb","%","reps","count","cm","mm","h","rpe"]);
  const dateOK=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s;};
  for(let i=1;i<table.length;i++){
    const row=table[i];if(row.every(x=>!str(x))){blankRows.push({sourceRow:i+1,source:row.map((raw,j)=>({column:j+1,header:table[0][j]??null,raw}))});continue;}
    const n=i+1,v=Object.create(null),source=[],issueStart=issues.length;
    if(row.length!==head.length)issue(n,null,"ROW_WIDTH");
    for(let j=0;j<Math.max(row.length,head.length);j++){
      const raw=row[j]??"",key=mapped[j]??null;source.push({column:j+1,header:table[0][j]??null,raw,key});
      if(!str(raw))continue;
      if(/^[\s\u0000-\u001f]*[=+@-]/.test(raw)&&!/^-\d+(?:\.\d+)?$/.test(str(raw)))issue(n,j+1,"FORMULA_LIKE_OR_AMBIGUOUS_TEXT");
      if(!key){issue(n,j+1,"UNMAPPED_VALUE");continue;}v[key]=str(raw);
    }
    const check=(k,code)=>issue(n,mapped.indexOf(k)+1||null,code);
    const num=(key,integer=false)=>{if(v[key]===undefined)return null;if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v[key])){check(key,"AMBIGUOUS_NUMBER");return null;}const x=Number(v[key]);if(!Number.isFinite(x)||(integer&&!Number.isInteger(x))){check(key,"INVALID_NUMBER");return null;}return x;};
    const quantity=(key,unitKey)=>{const value=num(key);const unit=v[unitKey]??null;if(value===null&&unit===null)return null;if(value===null||!units.has(unit)){check(key,"VALUE_OR_UNIT_UNRESOLVED");}return {value,unit};};
    const numericRange=(single,min,max,integer=false)=>{const hasSingle=v[single]!==undefined,hasMin=v[min]!==undefined,hasMax=v[max]!==undefined;if(hasSingle&&(hasMin||hasMax)){check(single,"CONFLICTING_SCALAR_AND_RANGE");return null;}if(!hasSingle&&!hasMin&&!hasMax)return null;if(!hasSingle&&hasMin!==hasMax){check(min,"INCOMPLETE_RANGE");return null;}const low=num(hasSingle?single:min,integer),high=num(hasSingle?single:max,integer);if(low===null||high===null)return null;if(low>high){check(max,"REVERSED_RANGE");return null;}return [low,high];};
    const dayType=v.dayType?.toLowerCase()??null;
    if(dayType&&!["training","rest","blank","incomplete"].includes(dayType))check("dayType","UNKNOWN_DAY_TYPE");
    if(!v.exercise&&!["rest","blank","incomplete"].includes(dayType))check("exercise","MISSING_EXERCISE");
    if(v.date&&!dateOK(v.date))check("date","INVALID_OR_AMBIGUOUS_DATE");
    if(v.id){if(seen.has(v.id))check("id","DUPLICATE_SOURCE_ID");seen.add(v.id);}
    // Missing source IDs are normal for personal spreadsheets. The native save adapter
    // allocates BFit IDs only after explicit review; sourceRow remains the provenance locator.
    const target=quantity("target","targetUnit"),actual=quantity("actual","actualUnit");
    const dimensions={time:["s","sec","min","h"],distance:["m","km","yd","ft","in","mi","cm","mm"],height:["m","cm","mm","ft","in"],load:["kg","lb"],reps:["reps","count"],count:["reps","count"],effort:["%","rpe"],rpe:["rpe"],speed:[]};
    const metricKey=v.metric?.toLowerCase();
    if((target||actual)&&metricKey){
      if(!Object.hasOwn(dimensions,metricKey)||dimensions[metricKey].length===0)check("metric","METRIC_REQUIRES_REVIEW");
      else for(const [name,q] of [["target",target],["actual",actual]])if(q&&!dimensions[metricKey].includes(q.unit))check(name,"METRIC_UNIT_MISMATCH");
    }
    const canonicalUnit=u=>u==="sec"?"s":u;
    const status=v.status?.toLowerCase()??null;
    if(status&&!["completed","partial","skipped","not-started","unknown"].includes(status))check("status","UNKNOWN_STATUS");
    if(actual&&!v.metric)check("metric","MISSING_ACTUAL_METRIC");
    if(target&&!v.metric)check("metric","MISSING_TARGET_METRIC");
    if(actual&&target&&canonicalUnit(actual.unit)!==canonicalUnit(target.unit))check("actualUnit","TARGET_ACTUAL_UNIT_DIFFER");
    if(status==="completed"&&!v.date)check("date","COMPLETION_DATE_REQUIRED");
    if((mode==="history"||mode==="combined")&&actual&&!v.date)check("date","ACTUAL_DATE_REQUIRED");
    if(mode==="prescription"&&(actual||status))check("actual","HISTORY_OUTSIDE_SELECTED_MODE");
    if(mode==="history"&&(!actual&&!status))check("actual","NO_EXPLICIT_HISTORY");
    const setsRange=numericRange("sets","setsMin","setsMax",true),repsRange=numericRange("reps","repsMin","repsMax",true),loadRange=(v.loadMin!==undefined||v.loadMax!==undefined)?numericRange("load","loadMin","loadMax"):null;
    const load=loadRange&&((v.loadMin!==undefined)||(v.loadMax!==undefined))?null:quantity("load","loadUnit");
    if(loadRange&&(!load?.unit||!units.has(load.unit)))check("loadUnit","VALUE_OR_UNIT_UNRESOLVED");
    const prescription={sets:num("sets",true),setsRange,reps:num("reps",true),repsRange,contacts:num("contacts",true),intervals:num("intervals",true),rounds:num("rounds",true),load,loadRange,loadUnit:loadRange?v.loadUnit??null:null,loadBasis:v.loadBasis?.toLowerCase()??null,sideBasis:v.sideBasis?.toLowerCase()??null,role:v.role?.toLowerCase()??null,kind:v.kind?.toLowerCase()??null,distance:quantity("distance","distanceUnit"),height:quantity("height","heightUnit"),time:quantity("time","timeUnit"),rest:quantity("rest","restUnit"),hold:quantity("hold","holdUnit"),work:quantity("work","workUnit"),recovery:quantity("recovery","recoveryUnit"),effort:quantity("effort","effortUnit"),target,protocol:v.protocol??null,surface:v.surface??null,equipment:v.equipment??null,implement:v.implement??null,stations:v.stations??null,landingNotes:v.landingNotes??null,group:v.group??null,tempo:v.tempo??null,cues:v.cues??null,purpose:v.purpose??null,notes:v.notes??null};
    for(const [name,allowed] of [["distance",dimensions.distance],["height",dimensions.height],["time",dimensions.time],["load",dimensions.load],["rest",dimensions.time],["hold",dimensions.time],["work",dimensions.time],["recovery",dimensions.time],["effort",dimensions.effort]]){
      const q=prescription[name];if(q&&!allowed.includes(q.unit))check(name,"FIELD_UNIT_MISMATCH");
      if(q&&q.value===0&&(name==="distance"||name==="hold"))check(name,"ZERO_PRESCRIPTION_REQUIRES_REVIEW");
    }
    if(prescription.effort&&((prescription.effort.unit==="%"&&prescription.effort.value>100)||(prescription.effort.unit==="rpe"&&prescription.effort.value>10)))check("effort","EFFORT_OUT_OF_RANGE");
    for(const k of ["sets","reps"])if(prescription[k]===0||prescription[k+"Range"]?.some(x=>x===0))check(k,"ZERO_PRESCRIPTION_REQUIRES_REVIEW");
    if((prescription.loadRange!==null||prescription.load!==null)&&!prescription.loadBasis)check("loadBasis","LOAD_BASIS_REQUIRES_REVIEW");
    if(prescription.loadBasis&&!["combined","per-implement"].includes(prescription.loadBasis))check("loadBasis","UNSUPPORTED_LOAD_BASIS");
    if(prescription.sideBasis&&!["total","left","right","per-side","per-leg","per-arm"].includes(prescription.sideBasis))check("sideBasis","UNSUPPORTED_SIDE_BASIS");
    if(prescription.role&&!["warmup","main","supplemental","accessory","cooldown","recovery"].includes(prescription.role))check("role","UNSUPPORTED_EXERCISE_ROLE");
    if(prescription.kind&&!["strength","sprint","endurance","jump","plyometric","mobility","isometric","throw","skill","circuit","agility","other"].includes(prescription.kind))check("kind","UNSUPPORTED_MOVEMENT_KIND");
    if(metricKey==="time"&&actual?.value===0)check("actual","ZERO_TIME_REQUIRES_REVIEW");
    records.push({sourceRow:n,sourceId:v.id??null,source,issues:issues.slice(issueStart),phase:v.phase??null,week:v.week??null,day:v.day??null,date:v.date??null,session:v.session??null,dayType,exercise:v.exercise??null,metric:v.metric??null,prescription:mode==="history"?null:prescription,observation:mode==="prescription"?null:((actual||status)?{actual,status,provenance:"imported-unverified"}:null)});
  }
  if(!records.length)issue(null,null,"NO_DATA_ROWS");
  return {version:"bfit-import-preview-v1",mode,records,blankRows,issues,disposition:issues.some(item=>item.row===null)?"HOLD":"REVIEW_REQUIRED",authority:"none"};
}

function runTests(previewImport){
  const tests=[];const test=(name,f)=>{try{if(!f())throw Error("assertion");tests.push({name,pass:true});}catch(e){tests.push({name,pass:false,error:String(e)});}};
  const h="id,date,session,exercise,metric,target,target unit,actual,actual unit,status,notes";
  const sample=h+'\na,2026-12-01,A,30m sled sprint,time,4.5,s,4.7,s,partial,"hill, light sled"\nb,2026-12-01,B,jump,distance,3,m,0,m,completed,';
  const p=(s,o={})=>previewImport(s,{mode:"combined",...o});const codes=r=>r.issues.map(i=>i.code);
  test("combined multi-session and notes",()=>{const r=p(sample);return r.records.length===2&&r.records[0].session==="A"&&r.records[1].session==="B"&&r.records[0].prescription.notes==="hill, light sled"&&r.disposition==="REVIEW_REQUIRED";});
  test("zero vs blank",()=>{const r=p(sample);return r.records[1].observation.actual.value===0&&r.records[1].prescription.notes===null;});
  test("prescription never infers completion",()=>{const r=p("id,day,exercise,sets,reps\na,Monday,squat,3,5",{mode:"prescription"});return r.records[0].observation===null&&r.records[0].prescription.reps===5;});
  test("history only not prescription",()=>{const r=p(sample,{mode:"history"});return r.records[0].prescription===null&&r.records[0].observation.status==="partial";});
  test("blank status not inferred",()=>p(h+"\na,2026-12-01,A,sprint,time,4,s,4.2,s,,").records[0].observation.status===null);
  test("unknown column preserved and held",()=>{const r=p("id,day,exercise,custom\na,Mon,sprint,x");return codes(r).includes("UNMAPPED_VALUE")&&r.records[0].source[3].raw==="x";});
  test("one imperfect row remains reviewable beside a clean row",()=>{const r=p("day,session,exercise,sets,reps\nMonday,AM,Squat,three,5\nMonday,AM,Push-up,2,8");return r.disposition==="REVIEW_REQUIRED"&&r.records.length===2&&r.records[0].issues.some(x=>x.code==="AMBIGUOUS_NUMBER")&&r.records[1].issues.length===0;});
  test("duplicate ids held",()=>codes(p(sample+"\na,2026-12-01,A,sprint,time,4,s,4,s,completed,")).includes("DUPLICATE_SOURCE_ID"));
  test("missing source ID remains reviewable with row provenance",()=>{const r=p("day,exercise\nMon,squat");return !codes(r).includes("STABLE_SOURCE_ID_REQUIRED_FOR_MIGRATION")&&r.records[0].sourceId===null&&r.records[0].sourceRow===2;});
  test("ambiguous date held",()=>codes(p(h+"\na,12/1/26,A,sprint,time,4,s,4,s,completed,")).includes("INVALID_OR_AMBIGUOUS_DATE"));
  test("invalid calendar date held",()=>codes(p(h+"\na,2026-02-30,A,sprint,time,4,s,4,s,completed,")).includes("INVALID_OR_AMBIGUOUS_DATE"));
  test("unit mismatch held",()=>codes(p(h+"\na,2026-12-01,A,sprint,time,4,s,4,min,partial,")).includes("TARGET_ACTUAL_UNIT_DIFFER"));
  test("missing unit held",()=>codes(p(h+"\na,2026-12-01,A,sprint,time,4,,4,s,partial,")).includes("VALUE_OR_UNIT_UNRESOLVED"));
  test("formula-like text held",()=>codes(p("id,day,exercise,notes\na,Mon,squat,=SUM(A1)")).includes("FORMULA_LIKE_OR_AMBIGUOUS_TEXT"));
  test("quoted newlines and escaped quotes",()=>p('id,day,exercise,notes\r\na,Mon,squat,"cue ""brace""\nthen lift"').records[0].prescription.notes==='cue "brace"\nthen lift');
  test("tab-separated input",()=>p("id\tday\texercise\na\tMon\tsquat",{delimiter:"\t"}).records[0].exercise==="squat");
  test("malformed quote rejected",()=>{try{p('id,day,exercise\na,Mon,"squat');return false;}catch{return true;}});
  test("duplicate aliases rejected",()=>{try{p("id,row id,exercise\na,b,squat");return false;}catch{return true;}});
  test("oversize rejected",()=>{try{p("x".repeat(500001));return false;}catch{return true;}});
  test("selected mode cannot silently discard actual",()=>codes(p(sample,{mode:"prescription"})).includes("HISTORY_OUTSIDE_SELECTED_MODE"));
  test("no records held",()=>p("id,day,exercise\n").disposition==="HOLD");
  test("missing day and session are preserved for manual session review",()=>{const r=p("exercise,sets,reps\nSquat,3,5");return r.disposition==="REVIEW_REQUIRED"&&r.issues.length===0&&r.records[0].day===null&&r.records[0].session===null&&r.records[0].exercise==="Squat";});
  test("no authority even when no issues",()=>p(sample).authority==="none");
  test("input unchanged and deterministic",()=>JSON.stringify(p(sample))===JSON.stringify(p(sample)));
  test("effort, hold, rest, terrain, equipment",()=>{const r=p("id,day,exercise,protocol,surface,equipment,hold,hold unit,effort,effort unit,rest,rest unit\na,Mon,isometric,overcoming,flat,bar,6,s,95,%,3,min");return r.records[0].prescription.effort.value===95&&r.records[0].prescription.hold.unit==="s"&&r.records[0].prescription.rest.value===3;});
  test("jump height and duration are imported as distinct typed quantities",()=>{const r=p("day,session,exercise,movement kind,height,height unit,duration,duration unit,hold,hold unit\nMonday,AM,Box jump,plyometric,24,in,5,s,10,s");const q=r.records[0].prescription;return q.height.value===24&&q.height.unit==="in"&&q.time.value===5&&q.hold.value===10&&!codes(r).includes("FIELD_UNIT_MISMATCH");});
  test("typed load, unit and basis preserved",()=>{const r=p("day,session,exercise,sets,reps,load,load unit,load basis,side basis\nMonday,AM,squat,3,5,100,lb,combined,per-side");const q=r.records[0].prescription;return q.load.value===100&&q.load.unit==="lb"&&q.loadBasis==="combined"&&q.sideBasis==="per-side";});
  test("scalar sets and reps become exact ranges",()=>{const q=p("day,session,exercise,sets,reps\nMonday,AM,squat,3,8").records[0].prescription;return q.setsRange.join(",")==="3,3"&&q.repsRange.join(",")==="8,8";});
  test("sets and reps ranges preserved",()=>{const q=p("day,session,exercise,sets min,sets max,reps min,reps max\nMonday,AM,squat,3,4,8,12").records[0].prescription;return q.sets===null&&q.reps===null&&q.setsRange.join(",")==="3,4"&&q.repsRange.join(",")==="8,12";});
  test("incomplete rep range held",()=>codes(p("day,session,exercise,reps min\nMonday,AM,squat,8")).includes("INCOMPLETE_RANGE"));
  test("reversed set range held",()=>codes(p("day,session,exercise,sets min,sets max\nMonday,AM,squat,4,2")).includes("REVERSED_RANGE"));
  test("scalar and range collision held",()=>codes(p("day,session,exercise,reps,reps min,reps max\nMonday,AM,squat,8,8,12")).includes("CONFLICTING_SCALAR_AND_RANGE"));
  test("scalar load remains a scalar target rather than becoming an exact load range",()=>{const q=p("day,session,exercise,load,load unit\\nMonday,AM,squat,100,lb").records[0].prescription;return q.load.value===100&&q.load.unit==="lb"&&q.loadRange===null&&q.loadUnit===null;});
  test("load range preserved as a range plus explicit unit",()=>{const q=p("day,session,exercise,load min,load max,load unit,load basis\\nMonday,AM,squat,100,110,lb,per-implement").records[0].prescription;return q.loadRange.join(",")==="100,110"&&q.load===null&&q.loadUnit==="lb"&&q.loadBasis==="per-implement";});
  test("load without unit held",()=>codes(p("day,session,exercise,load\nMonday,AM,squat,100")).includes("VALUE_OR_UNIT_UNRESOLVED"));
  test("load without basis held for review",()=>{const r=p("day,session,exercise,load,load unit\nMonday,AM,squat,100,lb");return r.records[0].prescription.load.value===100&&r.issues.some(x=>x.code==="LOAD_BASIS_REQUIRES_REVIEW");});
  test("unsupported load basis held",()=>codes(p("day,session,exercise,load,load unit,load basis\nMonday,AM,squat,100,lb,estimated")).includes("UNSUPPORTED_LOAD_BASIS"));
  test("unsupported side basis held",()=>codes(p("day,session,exercise,side basis\nMonday,AM,squat,each")).includes("UNSUPPORTED_SIDE_BASIS"));
  test("explicit exercise role and kind preserved",()=>{const r=p("day,session,exercise,training role,movement kind\nMonday,AM,squat,main,strength");return r.records[0].prescription.role==="main"&&r.records[0].prescription.kind==="strength";});
  test("accessory remains a distinct supported role",()=>{const r=p("day,session,exercise,role\nMonday,AM,DB row,accessory");return r.disposition==="REVIEW_REQUIRED"&&r.records[0].prescription.role==="accessory";});
  test("common movement and superset headers preserve pairing and tempo",()=>{const r=p("day,session name,movement,superset group,tempo\nMonday,AM,Back squat,A1,3-1-X-0");const q=r.records[0].prescription;return r.records[0].session==="AM"&&r.records[0].exercise==="Back squat"&&q.group==="A1"&&q.tempo==="3-1-X-0";});
  test("blank source rows retained with row coordinates",()=>{const r=p("day,session,exercise\nMonday,AM,squat\n\nTuesday,PM,run");return r.blankRows.length===1&&r.blankRows[0].sourceRow===3&&r.records.length===2;});
  test("explicit rest day retained without exercise",()=>{const r=p("day,session,day type,notes\nMonday,AM,rest,recovery");return r.records[0].dayType==="rest"&&r.records[0].exercise===null&&!codes(r).includes("MISSING_EXERCISE");});
  test("explicit incomplete slot retained",()=>{const r=p("day,session,day type,notes\nTuesday,PM,incomplete,coach to confirm");return r.records[0].dayType==="incomplete"&&r.records[0].prescription!==null&&r.disposition==="REVIEW_REQUIRED";});
  test("unsupported movement kind held",()=>codes(p("day,session,exercise,movement kind\nMonday,AM,squat,superhuman")).includes("UNSUPPORTED_MOVEMENT_KIND"));
  test("prescription is the safe default and does not import actuals",()=>{const r=previewImport(h+"\na,2026-12-01,A,sprint,time,4,s,4.2,s,completed,");return r.mode==="prescription"&&r.disposition==="REVIEW_REQUIRED"&&r.records[0].observation===null;});
  test("rest weight unit rejected",()=>codes(p("id,day,exercise,rest,rest unit\na,Mon,sprint,3,kg")).includes("FIELD_UNIT_MISMATCH"));
  test("metric dimension mismatch held",()=>codes(p(h+"\na,2026-12-01,A,sprint,time,4,kg,4,kg,partial,")).includes("METRIC_UNIT_MISMATCH"));
  test("unknown metrics not guessed",()=>codes(p(h+"\na,2026-12-01,A,sprint,custom,4,s,4,s,partial,")).includes("METRIC_REQUIRES_REVIEW"));
  test("seconds aliases compatible",()=>!codes(p(h+"\na,2026-12-01,A,sprint,time,4,sec,4,s,partial,")).includes("TARGET_ACTUAL_UNIT_DIFFER"));
  test("zero time preserved but held",()=>{const r=p(h+"\na,2026-12-01,A,sprint,time,4,s,0,s,partial,");return r.records[0].observation.actual.value===0&&codes(r).includes("ZERO_TIME_REQUIRES_REVIEW");});
  test("effort above supported range held",()=>codes(p("id,day,exercise,effort,effort unit\na,Mon,isometric,120,%")).includes("EFFORT_OUT_OF_RANGE"));
  test("zero prescribed sets held",()=>codes(p("id,day,exercise,sets\na,Mon,squat,0")).includes("ZERO_PRESCRIPTION_REQUIRES_REVIEW"));
  test("row count bound",()=>{try{p("id,day,exercise\n"+"a,Mon,squat\n".repeat(5001));return false;}catch{return true;}});
  test("source row width mismatch preserved",()=>{const r=p("id,day,exercise\na,Mon,squat,extra");return codes(r).includes("ROW_WIDTH")&&r.records[0].source[3].raw==="extra";});
  return tests;
}

export { previewImport, runTests };
if (typeof process !== 'undefined' && process.argv[1] && new URL(import.meta.url).pathname.endsWith('/'+process.argv[1].split('/').pop())) {
  const results=runTests(previewImport); console.log(JSON.stringify(results,null,2)); if(results.some(t=>!t.pass)) process.exitCode=1;
}
