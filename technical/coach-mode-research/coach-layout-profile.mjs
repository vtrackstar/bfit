// Research-only layout profile: never stores source rows, source identity, dates, athletes, or actuals.
// Narrow literal tabular training-plan adapter; not a native workbook reader or authenticated permission boundary.
const profileFields=["date","session","exercise","sets","reps","role","sideBasis","load","loadUnit","loadBasis","notes","kind"];
const requiredFields=profileFields.slice(0,5);
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const id=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
const header=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9 _()/.-]{0,79}$/.test(v.trim())?v.trim().toLowerCase():null;
function headerIndex(headers){
 if(!Array.isArray(headers)||!headers.length||headers.length>64)return null;
 const map=new Map();for(let i=0;i<headers.length;i++){const h=header(headers[i]);if(!h||map.has(h))return null;map.set(h,i);}return map;
}
function validateProfile(p){
 if(!exact(p,["version","tenant","coach","profileId","revision","mapping"])||p.version!==1||![p.tenant,p.coach,p.profileId].every(id)||!Number.isSafeInteger(p.revision)||p.revision<1||!p.mapping||typeof p.mapping!=="object"||Array.isArray(p.mapping))return false;
 const keys=Object.keys(p.mapping),values=Object.values(p.mapping);
 return keys.every(k=>profileFields.includes(k))&&requiredFields.every(k=>Object.hasOwn(p.mapping,k))&&values.every(v=>header(v)===v)&&new Set(values).size===values.length;
}
function createProfile(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",profile:null});
 if(!exact(input,["tenant","coach","profileId","revision","headers","mapping","approved"])||input.approved!==true)return hold("explicit layout review required");
 const idx=headerIndex(input.headers);
 if(!idx||!input.mapping||typeof input.mapping!=="object"||Array.isArray(input.mapping)||Object.keys(input.mapping).some(k=>!profileFields.includes(k)))return hold("ambiguous or unsupported header layout");
 const mapping={};for(const k of profileFields)if(Object.hasOwn(input.mapping,k)){const h=header(input.mapping[k]);if(!h||!idx.has(h))return hold("mapped header absent");mapping[k]=h;}
 const p={version:1,tenant:input.tenant,coach:input.coach,profileId:input.profileId,revision:input.revision,mapping};
 return validateProfile(p)?{status:"PROFILE_DRAFT",authority:"none",profile:p}:hold("invalid mapping or scope");
}
function previewProfile(input,typedDose){
 const hold=reason=>({status:"HOLD",reason,authority:"none",candidates:[],exceptions:[],assignmentAuthorized:false,persistenceAuthorized:false});
 if(!exact(input,["tenant","coach","program","lineage","sourceFingerprint","profile","headers","rows","fileContext"])||![input.tenant,input.coach,input.program,input.lineage].every(id)||typeof input.sourceFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.sourceFingerprint)||!validateProfile(input.profile))return hold("invalid input or layout profile");
 const p=input.profile;
 if(p.tenant!==input.tenant||p.coach!==input.coach)return hold("profile owner scope mismatch");
 const ctx=input.fileContext;
 if(!exact(ctx,["role","sideBasis","loadUnit","loadBasis","trainingOnlyReviewed"])||ctx.trainingOnlyReviewed!==true||!["warmup","main","supplemental","cooldown","recovery",null].includes(ctx.role)||!["total","per-side","per-leg","per-arm",null].includes(ctx.sideBasis)||!["kg","lb",null].includes(ctx.loadUnit)||!["combined","per-implement",null].includes(ctx.loadBasis))return hold("explicit current-file context required");
 const idx=headerIndex(input.headers);
 if(!idx||Object.values(p.mapping).some(h=>!idx.has(h)))return hold("layout drift: duplicate or missing mapped headers");
 if(!Array.isArray(input.rows)||input.rows.length>5000)return hold("row limit");
 const used=new Set(Object.values(p.mapping).map(h=>idx.get(h))),unknown=input.headers.map((_,i)=>i).filter(i=>!used.has(i));
 const range=(v,decimal=false)=>{const n=decimal?"(?:[1-9][0-9]{0,4}(?:\\.[0-9]{1,6})?|0\\.[0-9]{1,6})":"[1-9][0-9]{0,5}";const m=new RegExp("^("+n+")(?:[-–]("+n+"))?$").exec(v);return m?[+m[1],+(m[2]??m[1])]:null;};
 const candidates=[],exceptions=[],scaffolds=[],sessions=new Map(),orders=new Map();
 let size=0;
 for(let i=0;i<input.rows.length;i++){
  const row=input.rows[i],sourceRow=i+2;
  if(!Array.isArray(row)||row.length!==input.headers.length||row.some(c=>!exact(c,["text","origin"])||typeof c.text!=="string"||c.text.length>8192||!["literal","formula-cache","formula-missing","unknown"].includes(c.origin)))return hold("malformed source cell or row");
  size+=row.reduce((n,c)=>n+c.text.length,0);if(size>4000000)return hold("aggregate input limit");
  const raw=row.map((c,j)=>({column:j+1,header:input.headers[j],...c}));
  if(row.every(c=>c.origin==="literal"&&!c.text.trim())){scaffolds.push(sourceRow);continue;}
  const v=k=>Object.hasOwn(p.mapping,k)?row[idx.get(p.mapping[k])].text.trim():"";
  const problems=[];
  if(row.some(c=>c.origin!=="literal"))problems.push("NONLITERAL_CELL");
  if(unknown.some(j=>row[j].text.trim()))problems.push("UNMAPPED_POPULATED_COLUMN");
  if(row.some(c=>/^[\s\uFEFF\u200B\u200C\u200D]*[=+@\t\r\n]/u.test(c.text)))problems.push("FORMULA_LIKE_TEXT");
  if(!v("session")||!v("exercise")||!v("date"))problems.push("MISSING_CONTEXT");
  const load=v("load"),unit=v("loadUnit")||ctx.loadUnit,basis=v("loadBasis")||ctx.loadBasis;
  if(!load&&(v("loadUnit")||v("loadBasis")))problems.push("ORPHAN_LOAD_CONTEXT");
  if(v("loadUnit")&&ctx.loadUnit&&v("loadUnit")!==ctx.loadUnit)problems.push("CONFLICTING_FILE_UNIT");
  if(v("loadBasis")&&ctx.loadBasis&&v("loadBasis")!==ctx.loadBasis)problems.push("CONFLICTING_LOAD_BASIS");
  if(v("sideBasis")&&ctx.sideBasis&&v("sideBasis")!==ctx.sideBasis)problems.push("CONFLICTING_SIDE_BASIS");
  if(v("role")&&ctx.role&&v("role")!==ctx.role)problems.push("CONFLICTING_ROLE");
  const sk=JSON.stringify([v("date"),v("session")]);
  if(!sessions.has(sk))sessions.set(sk,"fixture-session-"+(sessions.size+1));
  const order=(orders.get(sk)||0)+1;orders.set(sk,order);
  const kind=Object.hasOwn(p.mapping,"kind")?v("kind"):"sets-reps";
  if(!["sets-reps","sets-hold","sets-distance"].includes(kind))problems.push("UNSUPPORTED_DOSE_KIND");
  const draft=typedDose({date:v("date"),session:sessions.get(sk),order,role:v("role")||ctx.role,exercise:v("exercise"),kind,sets:range(v("sets")),dose:range(v("reps"),kind==="sets-distance"),sideBasis:v("sideBasis")||ctx.sideBasis,load:load?{range:range(load,true),unit,basis}:null,notes:v("notes")});
  if(!draft)problems.push("UNSUPPORTED_OR_AMBIGUOUS_PRESCRIPTION");
  if(problems.length){exceptions.push({sourceRow,problems,raw});continue;}
  candidates.push({candidate:"row-"+sourceRow,sourceRow,sessionLabel:v("session"),prescription:draft,raw,reviewRequired:true});
 }
 return {status:exceptions.length||!candidates.length?"HOLD":"REVIEW_REQUIRED",authority:"none",profileId:p.profileId,profileRevision:p.revision,scope:{tenant:input.tenant,program:input.program,lineage:input.lineage},sourceFingerprint:input.sourceFingerprint,candidates,exceptions,scaffolds,unmappedHeaders:unknown.map(i=>input.headers[i]),counts:{source:input.rows.length,reviewable:candidates.length,held:exceptions.length,blank:scaffolds.length},assignmentAuthorized:false,persistenceAuthorized:false};
}
function profileTests(typedDose){
 const headers=["Date","AM/PM","Movement","Sets","Reps","Weight","Unit","Notes"],mapping={date:"Date",session:"AM/PM",exercise:"Movement",sets:"Sets",reps:"Reps",load:"Weight",loadUnit:"Unit",notes:"Notes"};
 const base=()=>({tenant:"fictional-tenant",coach:"fictional-coach",profileId:"strength-layout",revision:1,headers:[...headers],mapping:{...mapping},approved:true});
 const cell=(text,origin="literal")=>({text,origin});
 const row=(a=["2027-01-04","AM","Squat","3","5","100","lb","Controlled"] )=>a.map(v=>cell(v));
 const f=()=>({tenant:"fictional-tenant",coach:"fictional-coach",program:"new-program",lineage:"new-lineage",sourceFingerprint:"a".repeat(64),profile:createProfile(base()).profile,headers:[...headers],rows:[row()],fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:"combined",trainingOnlyReviewed:true}});
 const run=x=>previewProfile(x,typedDose);
 const cases=[
 ["profile stores only mapping and scope",()=>{const p=createProfile(base()).profile;return Object.keys(p).length===6&&!JSON.stringify(p).includes("Squat")&&!Object.hasOwn(p,"program")}],
 ["profile requires approval",()=>createProfile({...base(),approved:false}).status==="HOLD"],
 ["duplicate normalized header rejected",()=>createProfile({...base(),headers:[...headers," date "]}).status==="HOLD"],
 ["one column cannot mean two things",()=>createProfile({...base(),mapping:{...mapping,notes:"Reps"}}).status==="HOLD"],
 ["unknown mapping field rejected",()=>createProfile({...base(),mapping:{...mapping,athlete:"Notes"}}).status==="HOLD"],
 ["valid current workout typed",()=>run(f()).candidates[0].prescription.load.range[0]===100],
 ["reordered columns reuse mapping",()=>{const x=f();x.headers.reverse();x.rows[0].reverse();return run(x).candidates[0].prescription.exercise==="Squat"}],
 ["header case and whitespace reuse",()=>{const x=f();x.headers[0]=" DATE ";return run(x).status==="REVIEW_REQUIRED"}],
 ["new program and date independent",()=>{const x=f();x.program="different";x.lineage="different";x.rows[0][0]=cell("2027-02-01");return run(x).scope.program==="different"&&run(x).candidates[0].prescription.date==="2027-02-01"}],
 ["other coach held",()=>run({...f(),coach:"other"}).status==="HOLD"],
 ["other tenant held",()=>run({...f(),tenant:"other"}).status==="HOLD"],
 ["missing header held",()=>{const x=f();x.headers[3]="Round count";return run(x).status==="HOLD"}],
 ["populated extra column held",()=>{const x=f();x.headers.push("Actual Reps");x.rows[0].push(cell("7"));return run(x).exceptions[0].problems.includes("UNMAPPED_POPULATED_COLUMN")}],
 ["blank extra column surfaced",()=>{const x=f();x.headers.push("Actual Reps");x.rows[0].push(cell(""));return run(x).unmappedHeaders[0]==="Actual Reps"&&run(x).candidates.length===1}],
 ["formula cache never treated as literal",()=>{const x=f();x.rows[0][3]=cell("3","formula-cache");return run(x).exceptions[0].problems.includes("NONLITERAL_CELL")}],
 ["formula-like text held",()=>{const x=f();x.rows[0][7]=cell("=1+1");return run(x).status==="HOLD"}],
 ["unreviewed current scope held",()=>{const x=f();x.fileContext.trainingOnlyReviewed=false;return run(x).status==="HOLD"}],
 ["no side basis guessed",()=>{const x=f();x.fileContext.sideBasis=null;return run(x).status==="HOLD"}],
 ["missing unit not inferred from prior file",()=>{const x=f();x.rows[0][6]=cell("");return run(x).status==="HOLD"}],
 ["conflicting unit held",()=>{const x=f();x.fileContext.loadUnit="kg";return run(x).exceptions[0].problems.includes("CONFLICTING_FILE_UNIT")}],
 ["blank load preserved",()=>{const x=f();x.rows[0][5]=cell("");x.rows[0][6]=cell("");return run(x).candidates[0].prescription.load===null}],
 ["zero load not guessed",()=>{const x=f();x.rows[0][5]=cell("0");return run(x).status==="HOLD"}],
 ["range values retained",()=>{const x=f();x.rows[0][3]=cell("3-4");x.rows[0][4]=cell("5–8");return JSON.stringify(run(x).candidates[0].prescription.dose)==="[5,8]"}],
 ["invalid date held",()=>{const x=f();x.rows[0][0]=cell("2027-02-30");return run(x).status==="HOLD"}],
 ["empty scaffold omitted with count",()=>{const x=f();x.rows.push(row(Array(8).fill("")));return run(x).counts.blank===1}],
 ["multiple daily sessions remain separate",()=>{const x=f();x.rows.push(row(["2027-01-04","PM","Squat","3","5","100","lb",""]));return run(x).candidates[0].prescription.session!==run(x).candidates[1].prescription.session}],
 ["repeated exercises remain separate",()=>{const x=f();x.rows.push(row());return run(x).candidates[1].prescription.order===2}],
 ["held row remains visible",()=>{const x=f();x.rows[0][4]=cell("AMRAP");return run(x).exceptions[0].raw[4].text==="AMRAP"}],
 ["all rows accounted",()=>{const x=f();x.rows.push(row(Array(8).fill("")),row(["2027-01-04","AM","Press","3","AMRAP","","",""]));const r=run(x);return r.counts.source===r.counts.reviewable+r.counts.held+r.counts.blank}],
 ["no authority",()=>{const x=run(f());return x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized}],
 ["empty import held",()=>run({...f(),rows:[]}).status==="HOLD"],
 ["profile injected data rejected",()=>{const x=f();x.profile.athlete="other";return run(x).status==="HOLD"}],
 ["no source mutation",()=>{const x=f(),before=JSON.stringify(x);run(x);return JSON.stringify(x)===before}]
 ];return cases.map(([name,fn])=>{try{return {name,pass:!!fn()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {createProfile,previewProfile,profileTests};
