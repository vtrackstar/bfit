// Research read model: declared observation provenance, not device verification.
// A planned protocol never establishes how a result was actually measured.
function observationPreview(input){
 const hold=()=>({status:"HOLD",authority:"none",rows:[],writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const rev=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const num=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const methods=["manual","electronic","video","unknown"],sources=["athlete-reported","coach-reported","file-import","unknown"];
 const unit={reps:"count",hold:"s",distance:"m","sprint-time":"ms"};
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["scope","plannedProtocol","manifest","effective","protocols","observations"])||!Array.isArray(input.protocols)||input.protocols.length>100||!Array.isArray(input.observations)||input.observations.length>2000||!Array.isArray(input.effective)||input.effective.length>1999)return hold();
 const {scope,manifest}=input;
 if(!exact(scope,["tenant","subject","program","assignment","block","revision","attempt"])||![scope.tenant,scope.subject,scope.program,scope.assignment,scope.block,scope.attempt].every(id)||!rev(scope.revision)||!eq(scope,manifest?.scope)||manifest.status!=="REVIEW_REQUIRED"||!Array.isArray(manifest.steps)||!manifest.steps.length||manifest.steps.length>1999)return hold();
 const registry=new Map(),key=(a,b)=>JSON.stringify([a,b]);
 for(const p of input.protocols){
  if(!exact(p,["tenant","id","version","method","metric","unit","setup"])||p.tenant!==scope.tenant||!id(p.id)||!rev(p.version)||!methods.slice(0,3).includes(p.method)||unit[p.metric]!==p.unit||!id(p.setup)||registry.has(key(p.id,p.version)))return hold();
  registry.set(key(p.id,p.version),p);
 }
 const planned=input.plannedProtocol;
 if(!exact(planned,["id","version","method","metric","unit"])||!id(planned.id)||!rev(planned.version)||!methods.slice(0,3).includes(planned.method)||unit[planned.metric]!==planned.unit)return hold();
 const steps=new Map(),results=new Map(),heads=new Set(),observations=new Map();
 for(const s of manifest.steps){if(typeof s.key!=="string"||s.key.length>1200||steps.has(s.key)||!["work","rest"].includes(s.kind))return hold();steps.set(s.key,s);}
 for(const r of input.effective){
  if(!exact(r,["step","status","originalEvent","head","originalResult","effectiveResult","correctionCount"])||!steps.has(r.step)||results.has(r.step)||!id(r.originalEvent)||!id(r.head)||heads.has(r.head)||!["recorded","skipped"].includes(r.status)||!Number.isSafeInteger(r.correctionCount)||r.correctionCount<0)return hold();
  heads.add(r.head);results.set(r.step,r);
 }
 // Each observation is scoped to the precise effective result head. Older
 // observations cannot label a corrected result without explicit re-attestation.
 for(const o of input.observations){
  if(!exact(o,["attempt","step","head","method","source","protocol","quality"])||o.attempt!==scope.attempt||!steps.has(o.step)||!id(o.head)||!methods.includes(o.method)||!sources.includes(o.source)||!["measured","estimated","unknown"].includes(o.quality)||!(o.protocol===null||exact(o.protocol,["id","version"])&&id(o.protocol.id)&&rev(o.protocol.version))||observations.has(o.step))return hold();
  const r=results.get(o.step);if(!r||r.status!=="recorded"||steps.get(o.step).kind!=="work")return hold();
  // Historical-head claims are retained elsewhere, not accepted as current here.
  if(o.head!==r.head)return hold();
  const p=o.protocol===null?null:registry.get(key(o.protocol.id,o.protocol.version));
  if(o.protocol!==null&&(!p||p.method!==o.method))return hold();
  if(o.method==="unknown"&&o.protocol!==null)return hold();
  observations.set(o.step,{...o,definition:p});
 }
 const rows=[],counts={planned:0,recorded:0,skipped:0,unrecorded:0,comparable:0,unclassified:0,estimated:0,methodChanged:0};
 for(const s of steps.values()){
  if(s.kind!=="work")continue;
  counts.planned++;
  const r=results.get(s.key);
  if(!r){counts.unrecorded++;continue;}
  if(r.status==="skipped"){counts.skipped++;continue;}
  counts.recorded++;
  const v=r.effectiveResult,metric=v?.kind==="sprint"?"sprint-time":v?.kind;
  if(!Object.hasOwn(unit,metric)||planned.metric!==metric||!s.dose||!["total","per-side","per-leg","per-arm"].includes(v.sideBasis??s.dose.sideBasis))return hold();
  const value=metric==="sprint-time"?v.elapsedMilliseconds:v.amount;
  if(!(metric==="sprint-time"&&value===null)&&!num(value))return hold();
  if(metric==="sprint-time"&&(!num(v.segmentMetres)||v.segmentMetres<=0||!["timed-zone-only","prescribed-segment"].includes(v.measurementScope)||![v.runInMetres,v.runOutMetres].every(x=>x===null||num(x))))return hold();
  const o=observations.get(s.key),definition=o?.definition??null;
  if(definition&&definition.metric!==metric)return hold();
  const method=o?.method??"unknown",quality=o?.quality??"unknown",source=o?.source??"unknown";
  if(method!=="unknown"&&method!==planned.method)counts.methodChanged++;
  if(quality==="estimated")counts.estimated++;
  // No grouping when actual protocol, result, or observation quality is absent.
  // Sprint geometry and resistance/terrain are explicit; unknowns stay distinct.
  let comparisonKey=null;
  const geometry=metric==="sprint-time"?{segmentMetres:v.segmentMetres,measurementScope:v.measurementScope,runInMetres:v.runInMetres,runOutMetres:v.runOutMetres}:null;
  const exercise=s.exercise??manifest.prescription?.exercise??(metric==="sprint-time"?manifest.geometry?.kind:null);
  if(definition&&quality==="measured"&&source!=="unknown"&&value!==null&&exercise&&
    (metric!=="sprint-time"||(geometry.measurementScope==="prescribed-segment"?geometry.runInMetres===null&&geometry.runOutMetres===null:num(geometry.runInMetres)&&num(geometry.runOutMetres)))){
   comparisonKey=JSON.stringify([scope.tenant,definition.id,definition.version,definition.method,definition.setup,metric,unit[metric],exercise,v.sideBasis??s.dose.sideBasis,s.side??null,geometry,manifest.geometry??null,v.load??null]);
  }
  counts[comparisonKey?"comparable":"unclassified"]++;
  rows.push({step:s.key,head:r.head,metric,unit:unit[metric],value,geometry,exercise,side:s.side??null,plannedMethod:planned.method,actualMethod:method,source,quality,protocol:definition?{...definition}:null,comparisonKey,corrected:r.correctionCount>0});
 }
 return {status:"REVIEW_REQUIRED",authority:"none",scope,counts,rows,writeAuthorized:false,deviceVerified:false};
 }catch{return hold();}
}
function observationTests(){
 const scope={tenant:"fixture-org",subject:"fixture-a",program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-speed",revision:1,attempt:"fixture-attempt"};
 const f=()=>{
 const result={kind:"sprint",segmentMetres:20,elapsedMilliseconds:2100,measurementScope:"timed-zone-only",runInMetres:30,runOutMetres:10};
 const manifest={scope,status:"REVIEW_REQUIRED",geometry:{kind:"fly",measurementScope:"timed-zone-only"},steps:[{key:"step-1",kind:"work",dose:{kind:"sprint",sideBasis:"total"}},{key:"rest-1",kind:"rest"},{key:"step-2",kind:"work",dose:{kind:"sprint",sideBasis:"total"}}]};
 const p={tenant:scope.tenant,id:"fixture-gates",version:1,method:"electronic",metric:"sprint-time",unit:"ms",setup:"fixture-setup"};
 const manual={...p,id:"fixture-hand",method:"manual"};
 return {scope:{...scope},manifest,plannedProtocol:{id:p.id,version:p.version,method:p.method,metric:p.metric,unit:p.unit},effective:[{step:"step-1",status:"recorded",originalEvent:"fixture-done",head:"fixture-done",originalResult:result,effectiveResult:{...result},correctionCount:0}],protocols:[p,manual],observations:[{attempt:scope.attempt,step:"step-1",head:"fixture-done",method:"electronic",source:"athlete-reported",protocol:{id:p.id,version:1},quality:"measured"}]};
 };
 const run=observationPreview;
 const cases=[
 ["planned and actual protocol retained",()=>{const r=run(f());return r.rows[0].actualMethod==="electronic"&&r.counts.comparable===1&&!r.deviceVerified}],
 ["missing actual method never inferred",()=>{const x=f();x.observations=[];return run(x).rows[0].actualMethod==="unknown"&&run(x).counts.unclassified===1}],
 ["manual timing separate from electronic",()=>{const x=f(),a=run(x);x.observations[0].method="manual";x.observations[0].protocol.id="fixture-hand";const b=run(x);return b.counts.methodChanged===1&&a.rows[0].comparisonKey!==b.rows[0].comparisonKey}],
 ["missing protocol held out of comparison",()=>{const x=f();x.observations[0].protocol=null;return run(x).counts.unclassified===1}],
 ["estimated value not comparable",()=>{const x=f();x.observations[0].quality="estimated";const r=run(x);return r.counts.estimated===1&&r.rows[0].comparisonKey===null}],
 ["missing time remains null",()=>{const x=f();x.effective[0].effectiveResult.elapsedMilliseconds=null;return run(x).rows[0].value===null&&run(x).counts.unclassified===1}],
 ["unknown actual run-in held out of comparison",()=>{const x=f();x.effective[0].effectiveResult.runInMetres=null;return run(x).counts.unclassified===1}],
 ["acceleration segment has no inferred fly geometry",()=>{const x=f();Object.assign(x.effective[0].effectiveResult,{measurementScope:"prescribed-segment",runInMetres:null,runOutMetres:null});x.manifest.geometry={kind:"acceleration",measurementScope:"prescribed-segment",terrain:null,resistance:null};return run(x).counts.comparable===1}],
 ["different geometry separates comparison",()=>{const x=f(),a=run(x);x.effective[0].effectiveResult.runInMetres=40;return run(x).rows[0].comparisonKey!==a.rows[0].comparisonKey}],
 ["different setup separates comparison",()=>{const x=f(),a=run(x);x.protocols[0].setup="fixture-new-setup";return run(x).rows[0].comparisonKey!==a.rows[0].comparisonKey}],
 ["old observation after correction held",()=>{const x=f();x.effective[0].head="fixture-corrected";x.effective[0].correctionCount=1;return run(x).status==="HOLD"}],
 ["corrected result without reattestation unclassified",()=>{const x=f();x.effective[0].head="fixture-corrected";x.effective[0].correctionCount=1;x.observations=[];return run(x).counts.unclassified===1&&run(x).rows[0].corrected}],
 ["explicit corrected head accepted",()=>{const x=f();x.effective[0].head="fixture-corrected";x.effective[0].correctionCount=1;x.observations[0].head="fixture-corrected";return run(x).counts.comparable===1}],
 ["other attempt observation held",()=>{const x=f();x.observations[0].attempt="fixture-other";return run(x).status==="HOLD"}],
 ["foreign protocol tenant held",()=>{const x=f();x.protocols[0].tenant="fixture-other";return run(x).status==="HOLD"}],
 ["method mismatch held",()=>{const x=f();x.observations[0].method="manual";return run(x).status==="HOLD"}],
 ["duplicate observation held",()=>{const x=f();x.observations.push({...x.observations[0]});return run(x).status==="HOLD"}],
 ["rest observation rejected",()=>{const x=f();x.observations[0].step="rest-1";return run(x).status==="HOLD"}],
 ["unrecorded and skipped not fabricated",()=>{const x=f();x.effective.push({step:"step-2",status:"skipped",originalEvent:"fixture-skip",head:"fixture-skip",originalResult:null,effectiveResult:null,correctionCount:0});const r=run(x);return r.counts.planned===2&&r.counts.skipped===1&&r.rows.length===1}],
 ["input immutable",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {observationPreview,observationTests};
