// Research-only relative-load projection. Immutable benchmark references, explicit rounding,
// no automatic selection of maxima, training-max derivation, actuals or history writes.
function relativeLoadPreview(input,approval=null){
 const hold=reason=>({status:"HOLD",reason,authority:"none",rows:[],writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const scaled=(x,max)=>typeof x==="number"&&Number.isFinite(x)&&x>0&&x<=max&&Math.abs(x*1000-Math.round(x*1000))<1e-7;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sort=(a,b)=>a.id.localeCompare(b.id);
 try{
 if(!exact(input,["tenant","subject","program","editableFrom","benchmarks","acceptedBenchmarks","prior","next","locks"])||![input.tenant,input.subject,input.program].every(id)||!date(input.editableFrom)||!["benchmarks","acceptedBenchmarks","prior","next","locks"].every(k=>Array.isArray(input[k])&&input[k].length<=5000))return hold("invalid scope");
 const bench=new Map(),byId=new Map();
 for(const b of input.benchmarks){
  if(!exact(b,["tenant","subject","id","version","exercise","kind","value","unit","basis","effectiveFrom","validThrough","recordedOn"])||b.tenant!==input.tenant||b.subject!==input.subject||!id(b.id)||!int(b.version,1,1000000)||!["one-rep-max","training-max","bodyweight"].includes(b.kind)||!(b.kind==="bodyweight"?b.exercise===null&&b.basis==="body-mass":id(b.exercise)&&["combined","per-implement"].includes(b.basis))||!scaled(b.value,10000)||!["kg","lb"].includes(b.unit)||!date(b.effectiveFrom)||!date(b.recordedOn)||b.recordedOn>b.effectiveFrom||!(b.validThrough===null||date(b.validThrough)&&b.validThrough>=b.effectiveFrom))return hold("invalid or foreign benchmark");
  const k=JSON.stringify([b.id,b.version]);
  if(bench.has(k))return hold("duplicate benchmark version");
  if(byId.has(b.id)){const p=byId.get(b.id);if(p.kind!==b.kind||p.exercise!==b.exercise||p.basis!==b.basis||p.unit!==b.unit)return hold("benchmark family changed");}
  byId.set(b.id,b);bench.set(k,b);
 }
 // Accepted registry is separately retrieved in a future service. Never permit edits or
 // removal of previously accepted versions, nor backfill versions under an existing ID.
 const accepted=new Map(),maxAccepted=new Map();
 for(const b of input.acceptedBenchmarks){
  const k=JSON.stringify([b.id,b.version]),current=bench.get(k);
  if(accepted.has(k)||!current||!eq(b,current))return hold("accepted benchmark version missing or changed");
  accepted.set(k,b);maxAccepted.set(b.id,Math.max(maxAccepted.get(b.id)??0,b.version));
 }
 for(const [k,b] of bench)if(!accepted.has(k)&&b.version<=(maxAccepted.get(b.id)??0))return hold("benchmark version backfill held");
 const normalize=(rows)=>{
  const out=new Map();
  for(const r of rows){
   if(!exact(r,["id","date","exercise","relative","benchmark","rounding"])||!id(r.id)||out.has(r.id)||!date(r.date)||!id(r.exercise)||!exact(r.relative,["kind","value","basis"])||!["percent","bodyweight-multiple"].includes(r.relative.kind)||!scaled(r.relative.value,r.relative.kind==="percent"?200:10)||!(r.relative.kind==="percent"?["one-rep-max","training-max","bodyweight"].includes(r.relative.basis):["external-load","total-system-load"].includes(r.relative.basis))||!exact(r.benchmark,["id","version"])||!id(r.benchmark.id)||!int(r.benchmark.version,1,1000000)||!exact(r.rounding,["mode","increment","unit"])||!["none","down","nearest","up"].includes(r.rounding.mode)||!(r.rounding.mode==="none"?r.rounding.increment===null:scaled(r.rounding.increment,1000))||!["kg","lb"].includes(r.rounding.unit))throw Error("invalid row");
   out.set(r.id,r);
  }
  return out;
 };
 const prior=normalize(input.prior),next=normalize(input.next),locks=new Map();
 for(const p of prior.values())if(!accepted.has(JSON.stringify([p.benchmark.id,p.benchmark.version])))return hold("prior benchmark not accepted");
 for(const l of input.locks){if(!exact(l,["id","reason"])||!prior.has(l.id)||locks.has(l.id)||!["started","completed","pending-offline","individual-override"].includes(l.reason))return hold("invalid protection");locks.set(l.id,l.reason);}
 // Benchmark scope and unit must match exactly; no cross-exercise or implicit kg/lb conversion.
 function project(r){
  const b=bench.get(JSON.stringify([r.benchmark.id,r.benchmark.version]));
  if(!b)return {status:"UNRESOLVED",reason:"benchmark missing"};
  const expected=r.relative.kind==="percent"?r.relative.basis:"bodyweight";
  if(r.relative.kind==="percent"&&expected==="bodyweight")return {status:"UNRESOLVED",reason:"bodyweight percentage needs external or total-system meaning"};
  if(b.kind!==expected||b.exercise!==null&&b.exercise!==r.exercise||b.unit!==r.rounding.unit||b.effectiveFrom>r.date||b.validThrough!==null&&b.validThrough<r.date)return {status:"UNRESOLVED",reason:"benchmark scope, unit or date mismatch"};
  // Integer arithmetic in thousandths; raw ratio is retained without premature rounding.
  const numerator=Math.round(b.value*1000)*Math.round(r.relative.value*1000),denominator=r.relative.kind==="percent"?100000000:1000000;
  const raw=numerator/denominator;
  let projected=raw;
  if(r.rounding.mode!=="none"){
   const inc=Math.round(r.rounding.increment*1000);
   const n=numerator*1000,d=denominator*inc;
   if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d))return {status:"UNRESOLVED",reason:"rounding bound"};
   let q=Math.floor(n/d),rem=n-q*d;
   if(r.rounding.mode==="up"&&rem>0||r.rounding.mode==="nearest"&&rem*2>=d)q++;
   projected=q*inc/1000;
  }
  if(projected<=0||projected>20000)return {status:"UNRESOLVED",reason:"projected mass out of bound"};
  return {status:"PROJECTED",raw,projected,unit:b.unit,loadMeaning:b.kind==="bodyweight"?(r.relative.kind==="bodyweight-multiple"?r.relative.basis:"bodyweight-relative-unspecified"):b.basis,benchmark:{...b},relative:{...r.relative},rounding:{...r.rounding}};
 }
 const rows=[],conflicts=[];
 for(const r of prior.values())if(!next.has(r.id))return hold("missing prior occurrence cannot delete");
 for(const n of next.values()){
  const p=prior.get(n.id),protectedReason=locks.get(n.id)??(n.date<input.editableFrom||p&&p.date<input.editableFrom?"past":null);
  if(!p&&protectedReason)return hold("new past occurrence held");
  if(p&&protectedReason&&!eq(p,n)){
   conflicts.push({id:n.id,reason:protectedReason,allowed:["keep-prior"]});
   rows.push({id:n.id,proposal:p,projection:project(p),retained:true});continue;
  }
  rows.push({id:n.id,proposal:n,projection:project(n),retained:false});
 }
 const challenge=JSON.stringify(["bfit-relative-load-v1",input.tenant,input.subject,input.program,input.editableFrom,[...bench.values()].sort((a,b)=>sort(a,b)||a.version-b.version),[...accepted.values()].sort((a,b)=>sort(a,b)||a.version-b.version),[...prior.values()].sort(sort),[...next.values()].sort(sort),[...locks].sort(),rows.sort(sort)]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,rows,conflicts,unresolved:rows.filter(r=>r.projection.status!=="PROJECTED").map(r=>r.id),draft:null,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm","keepPrior"])||approval.challenge!==challenge||approval.confirm!==true||!Array.isArray(approval.keepPrior)||!eq([...approval.keepPrior].sort(),conflicts.map(c=>c.id).sort()))return hold("stale or incomplete review");
 if(common.unresolved.length)return common;
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:rows};
 }catch{return hold("invalid relative load review");}
}
function relativeLoadTests(){
 const tenant="fixture-org",subject="fixture-athlete",program="fixture-plan",exercise="fixture-squat";
 const b=(version,value,kind="one-rep-max")=>({tenant,subject,id:"fixture-max",version,exercise:kind==="bodyweight"?null:exercise,kind,value,unit:"kg",basis:kind==="bodyweight"?"body-mass":"combined",recordedOn:"2027-01-01",effectiveFrom:"2027-01-01",validThrough:null});
 const r=(version=1)=>({id:"fixture-row",date:"2027-01-10",exercise,relative:{kind:"percent",value:80,basis:"one-rep-max"},benchmark:{id:"fixture-max",version},rounding:{mode:"none",increment:null,unit:"kg"}});
 const f=()=>({tenant,subject,program,editableFrom:"2027-01-01",benchmarks:[b(1,100),b(2,120)],acceptedBenchmarks:[b(1,100)],prior:[r()],next:[r(2)],locks:[]});
 const run=(x,a=null)=>relativeLoadPreview(x,a);
 const confirm=(x,keepPrior=[])=>run(x,{challenge:run(x).challenge,confirm:true,keepPrior});
 const proj=x=>run(x).rows[0].projection;
 const cases=[
 ["80 percent of 120 kg",()=>proj(f()).projected===96],
 ["explicit old version remains pinned",()=>{const x=f();x.next=[r()];return proj(x).projected===80}],
 ["new benchmark version does not change prior",()=>{const x=f();confirm(x);return x.prior[0].benchmark.version===1}],
 ["completed prior preserved",()=>{const x=f();x.locks=[{id:"fixture-row",reason:"completed"}];const a=confirm(x,["fixture-row"]);return a.draft[0].projection.projected===80&&a.draft[0].retained}],
 ["pending offline protected",()=>{const x=f();x.locks=[{id:"fixture-row",reason:"pending-offline"}];return run(x).conflicts[0].reason==="pending-offline"}],
 ["past dates protected",()=>{const x=f();x.editableFrom="2027-01-11";return confirm(x,["fixture-row"]).draft[0].projection.projected===80}],
 ["cannot silently confirm protected change",()=>{const x=f();x.locks=[{id:"fixture-row",reason:"started"}];return confirm(x).status==="HOLD"}],
 ["foreign athlete held",()=>{const x=f();x.benchmarks[1].subject="fixture-other";return run(x).status==="HOLD"}],
 ["wrong exercise held",()=>{const x=f();x.next[0].exercise="fixture-press";return proj(x).status==="UNRESOLVED"}],
 ["expired benchmark held",()=>{const x=f();x.benchmarks[1].validThrough="2027-01-09";return proj(x).status==="UNRESOLVED"}],
 ["future benchmark held",()=>{const x=f();x.benchmarks[1].effectiveFrom="2027-02-01";return proj(x).status==="UNRESOLVED"}],
 ["unit mismatch held",()=>{const x=f();x.next[0].rounding.unit="lb";return proj(x).status==="UNRESOLVED"}],
 ["missing benchmark no draft",()=>{const x=f();x.next[0].benchmark.version=3;return confirm(x).draft===null}],
 ["training max distinct from one rep max",()=>{const x=f();x.benchmarks=[b(1,90,"training-max"),b(2,100,"training-max")];x.acceptedBenchmarks=[b(1,90,"training-max")];x.prior[0].relative.basis="training-max";x.next[0].relative.basis="training-max";return proj(x).projected===80}],
 ["bodyweight multiple meaning preserved",()=>{const x=f();x.benchmarks=[b(1,70,"bodyweight"),b(2,75,"bodyweight")];x.acceptedBenchmarks=[b(1,70,"bodyweight")];x.prior[0].relative={kind:"bodyweight-multiple",value:2,basis:"total-system-load"};x.next[0].relative={kind:"bodyweight-multiple",value:2,basis:"total-system-load"};return proj(x).projected===150&&proj(x).loadMeaning==="total-system-load"}],
 ["nearest increment ties up",()=>{const x=f();x.benchmarks[1].value=115.625;x.next[0].rounding={mode:"nearest",increment:5,unit:"kg"};return proj(x).raw===92.5&&proj(x).projected===95}],
 ["round down and up explicit",()=>{const x=f();x.next[0].rounding={mode:"down",increment:2.5,unit:"kg"};const down=proj(x).projected;x.next[0].rounding.mode="up";return down===95&&proj(x).projected===97.5}],
 ["no missing-row deletion",()=>{const x=f();x.next=[];return run(x).status==="HOLD"}],
 ["duplicate version held",()=>{const x=f();x.benchmarks.push(x.benchmarks[0]);return run(x).status==="HOLD"}],
 ["stale benchmark snapshot invalidates review",()=>{const x=f(),c=run(x).challenge;x.benchmarks[1].value=125;return run(x,{challenge:c,confirm:true,keepPrior:[]}).status==="HOLD"}],
 ["accepted value cannot be overwritten",()=>{const x=f();x.benchmarks[0].value=110;return run(x).status==="HOLD"}],
 ["accepted benchmark cannot disappear",()=>{const x=f();x.benchmarks.shift();return run(x).status==="HOLD"}],
 ["prior must reference accepted benchmark",()=>{const x=f();x.acceptedBenchmarks=[];return run(x).status==="HOLD"}],
 ["cannot backfill lower version",()=>{const x=f();x.benchmarks=[b(2,120),b(3,130),b(1,100)];x.acceptedBenchmarks=[b(2,120)];x.prior=[r(2)];return run(x).status==="HOLD"}],
 ["bodyweight percentage meaning unresolved",()=>{const x=f();x.benchmarks=[b(1,70,"bodyweight"),b(2,75,"bodyweight")];x.acceptedBenchmarks=[b(1,70,"bodyweight")];x.prior[0].relative.basis="bodyweight";x.next[0].relative.basis="bodyweight";return confirm(x).draft===null}],
 ["no writes or assignment",()=>{const a=confirm(f());return a.status==="REVIEWED_DRAFT_ONLY"&&!a.actualHistoryChanged&&!a.writeAuthorized&&!a.assignmentAuthorized}],
 ["input unchanged",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {relativeLoadPreview,relativeLoadTests};
