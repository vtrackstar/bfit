// Research-only bounded CSV/TSV -> reviewed manifest -> pinned compiler bridge. Dependency injection for exact pinned source rehearsal; no writer or identity authority. Source fingerprint and counting basis are review metadata, not verified consent. Narrow supported schema intentionally holds all other columns/roles.
function structuredDraft(input,{previewImport,reviewManifest,compile}){
 const hold=(reason,issues=[])=>({status:"HOLD",reason,issues,days:[],authority:"none",assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
 try{
  if(!exact(input,["text","sourceFingerprint","delimiter","basis","basisReviewed"])||typeof input.text!=="string"||typeof input.sourceFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.sourceFingerprint)||![",","\t"].includes(input.delimiter)||!["total","per side"].includes(input.basis)||input.basisReviewed!==true)return hold("explicit reviewed counting basis and source fingerprint required");
  const p=previewImport(input.text,{mode:"prescription",delimiter:input.delimiter});
  if(p.authority!=="none"||p.disposition!=="REVIEW_REQUIRED"||!p.records.length)return hold("source parser review required",(p.issues??[]).map(({row,column,code})=>({row,column,code})));
  const expected=["id","date","session","exercise","sets","reps","metric","target","target unit"];
  const regions=[],candidates=[],byDay=new Map(),provenance=new Map(),issues=[];
  for(const r of p.records){
   const {sourceRow,sourceId,source,date,session,exercise,prescription:q,metric,observation}=r;
   const headers=source.map(s=>s.header?.trim().toLowerCase());
   if(headers.length!==expected.length||new Set(headers).size!==expected.length||expected.some(h=>!headers.includes(h))){issues.push({row:sourceRow,code:"UNSUPPORTED_SCHEMA"});continue;}
   // Exact, intentionally narrow grammar; never manufacture missing bodyweight/effort/load basis or infer observations.
   const match=/^Session ([1-9]\d{0,2})$/i.exec(session??"");
   if(!date||!sourceId||!match||typeof exercise!=="string"||!/^[A-Za-z][A-Za-z0-9 ()'-]{0,79}$/.test(exercise)||!Number.isSafeInteger(q.sets)||q.sets<1||q.sets>1000||!Number.isSafeInteger(q.reps)||q.reps<1||q.reps>1000||metric?.toLowerCase()!=="load"||!q.target||typeof q.target.value!=="number"||q.target.value<=0||q.target.value>10000||!["lb","kg"].includes(q.target.unit)||observation!==null){issues.push({row:sourceRow,code:"UNSUPPORTED_OR_AMBIGUOUS_PRESCRIPTION"});continue;}
   const line=exercise+" "+q.sets+"x"+q.reps+" @"+q.target.value+" "+q.target.unit+" "+input.basis;
   const id="row-"+sourceRow, col=source.find(s=>s.key==="exercise").column;
   regions.push({id,part:"flat-source",range:[sourceRow,1,sourceRow,headers.length],visibility:"visible",role:"program",roleReviewed:true});
   candidates.push({id,region:id,position:[sourceRow,col],kind:"prescription",raw:line,valueOrigin:"literal",criticalIssues:[]});
   provenance.set(id,{sourceRow,sourceId,source,generatedLine:line,basis:input.basis,basisOrigin:"explicit mapping choice"});
   if(!byDay.has(date))byDay.set(date,new Map());
   const number=Number(match[1]),sessions=byDay.get(date);
   if(!sessions.has(number))sessions.set(number,[]);
   sessions.get(number).push(id);
  }
  if(issues.length)return hold("unsupported rows retained in original file; no partial draft",issues);
  // v1 manifest has 512-region bound. Do not chunk around limits or silently omit rows.
  const m=reviewManifest({version:1,source:{fingerprint:input.sourceFingerprint,format:input.delimiter===","?"csv":"tsv",parserVersion:"structured-draft-v1"},requestedDomains:["training"],regions,candidates});
  if(m.status!=="REVIEW_REQUIRED"||m.authority!=="none"||m.candidates.length!==p.records.length)return hold("manifest did not account for every row");
  const selected=new Map(m.candidates.map(c=>[c.id,c.raw])),days=[];
  let ordinal=0;
  for(const [date,sessions] of [...byDay].sort(([a],[b])=>a.localeCompare(b))){
   const lines=[],map=[];
   for(const [n,ids] of [...sessions].sort(([a],[b])=>a-b)){
    lines.push("Session "+n);
    for(const id of ids){lines.push(selected.get(id));map.push({compiledSourceLine:lines.length,...provenance.get(id)});}
   }
   const raw=lines.join("\n"),result=compile({dayId:"fixture-import-day-"+(++ordinal),localDate:date,raw});
   if(result.status!=="candidate"||result.assignmentAuthorized!==false||result.warnings.length||result.sessions.length!==sessions.size)return hold("existing compiler requires further review",[{date,code:"COMPILER_HOLD"}]);
   const actualLines=result.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
   if(actualLines.length!==map.length||actualLines.some((l,i)=>l.sourceLine!==map[i].compiledSourceLine||l.raw!==map[i].generatedLine||l.interpretation.kind!=="loaded-repetitions"||l.interpretation.actual!==null))return hold("compiler provenance or semantics mismatch");
   days.push({date,raw,compiled:result,provenance:map});
  }
  return {status:"REVIEW_REQUIRED",authority:"none",assignmentAuthorized:false,persistenceAuthorized:false,sourceFingerprint:input.sourceFingerprint,counts:{sourceRows:p.records.length,reviewableRows:m.candidates.length,days:days.length},days};
 }catch{return hold("bounded extraction or compiler failed");}
}
function pipelineTests(deps){
 const h="id,date,session,exercise,sets,reps,metric,target,target unit";
 const a="a,2027-01-04,Session 1,Squat,4,5,load,225,lb";
 const b="b,2027-01-04,Session 2,Bench press,3,8,load,50,kg";
 const run=(text,extra={})=>structuredDraft({text,sourceFingerprint:"a".repeat(64),delimiter:",",basis:"total",basisReviewed:true,...extra},deps);
 const cases=[
 ["exact compiler two sessions",()=>{const x=run(h+"\n"+a+"\n"+b);return x.status==="REVIEW_REQUIRED"&&x.days[0].compiled.sessions.length===2&&x.counts.sourceRows===2}],
 ["loaded reps preserved",()=>{const x=run(h+"\n"+a).days[0].compiled.sessions[0].blocks[0].lines[0].interpretation;return x.segments[0].count===4&&x.segments[0].reps===5&&x.context.load.value===225&&x.context.load.unit==="lb"&&x.context.basis==="total"}],
 ["per side mapping",()=>run(h+"\n"+a,{basis:"per side"}).days[0].compiled.sessions[0].blocks[0].lines[0].interpretation.context.basis==="per side"],
 ["missing review held",()=>run(h+"\n"+a,{basisReviewed:false}).status==="HOLD"],
 ["same exercise multiple distinct rows",()=>run(h+"\n"+a+"\n"+a.replace(/^a,/,"b,")).counts.reviewableRows===2],
 ["duplicate source id held",()=>run(h+"\n"+a+"\n"+a).status==="HOLD"],
 ["bad date held",()=>run(h+"\n"+a.replace("2027-01-04","1/4/27")).status==="HOLD"],
 ["unsupported metric held",()=>run(h+"\n"+a.replace("load,225,lb","distance,225,m")).status==="HOLD"],
 ["unknown load unit held",()=>run(h+"\n"+a.replace(",lb",",")).status==="HOLD"],
 ["missing session held",()=>run(h+"\n"+a.replace("Session 1","AM")).status==="HOLD"],
 ["no silent notes loss",()=>run(h+",notes\n"+a+",important note").status==="HOLD"],
 ["no actual import",()=>run(h+",actual,actual unit\n"+a+",225,lb").status==="HOLD"],
 ["source rows and cells retained",()=>{const x=run(h+"\n"+a+"\n"+b);return x.days[0].provenance[1].sourceRow===3&&x.days[0].provenance[1].source.length===9&&x.days[0].provenance[1].compiledSourceLine===4}],
 ["no partial draft",()=>{const x=run(h+"\n"+a+"\n"+b.replace("50,kg","50,%"));return x.status==="HOLD"&&x.days.length===0}],
 ["two dates sorted",()=>run(h+"\n"+b.replace("2027-01-04","2027-01-05")+"\n"+a).days.map(x=>x.date).join(",")==="2027-01-04,2027-01-05"],
 ["numeric session order",()=>run(h+"\n"+b+"\n"+a).days[0].compiled.sessions[0].label==="session 1"],
 ["no persistence or assignment",()=>{const x=run(h+"\n"+a);return x.authority==="none"&&!x.persistenceAuthorized&&!x.assignmentAuthorized}],
 ["TSV input",()=>run((h+"\n"+a).replace(/,/g,"\t"),{delimiter:"\t"}).status==="REVIEW_REQUIRED"],
 ["no raw sensitive token in held result",()=>!JSON.stringify(run(h+",notes\n"+a+",fictional-private-note")).includes("fictional-private-note")],
 ["empty source held",()=>run(h).status==="HOLD"],
 ["invalid fingerprint",()=>run(h+"\n"+a,{sourceFingerprint:"unknown"}).status==="HOLD"]
 ];return cases.map(([name,f])=>{try{return {name,pass:!!f()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {structuredDraft,pipelineTests};
