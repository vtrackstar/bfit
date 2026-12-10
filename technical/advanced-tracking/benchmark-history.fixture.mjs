// Synthetic benchmark projections; versioned explicit protocols, no production PR claim.
function buildBenchmarks(){
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
 const units={jump_mark:"m",elapsed:"s",load:"kg",reps:"repetitions",distance:"m",hold:"s"};
 const deny=reason=>({status:"review",reason,writeAuthorized:false});
 function report({scope,protocols,records}={}){
  try{
   if(!exact(scope,["tenant","subject"])||![scope.tenant,scope.subject].every(id)||!Array.isArray(protocols)||protocols.length>1000||!Array.isArray(records)||records.length>10000)return deny("scope or bounds");
   const defs=new Map(),history=new Map(),heads=new Map(),used=new Set(),roots=new Set();
   for(const p of protocols){
    if(!exact(p,["id","version","metric","unit","direction","context"])||![p.id,p.context].every(id)||!Number.isSafeInteger(p.version)||p.version<1||!Object.hasOwn(units,p.metric)||p.unit!==units[p.metric]||!["higher","lower"].includes(p.direction)||(p.metric==="elapsed"?p.direction!=="lower":p.direction!=="higher"))return deny("protocol invalid");
    const k=JSON.stringify([p.id,p.version]);if(defs.has(k))return deny("duplicate protocol");defs.set(k,p);
   }
   for(const r of records){
    if(!exact(r,["id","tenant","subject","occurrence","protocol","protocolVersion","date","value","unit","validity","supersedes"])||![r.id,r.occurrence,r.protocol].every(id)||r.tenant!==scope.tenant||r.subject!==scope.subject||!date(r.date)||!["valid","invalid","pending"].includes(r.validity)||!(r.supersedes===null||id(r.supersedes))||history.has(r.id))return deny("invalid record");
    const p=defs.get(JSON.stringify([r.protocol,r.protocolVersion]));if(!p||r.unit!==p.unit||!(r.value===null||typeof r.value==="number"&&Number.isFinite(r.value)&&r.value>=0&&r.value<=1e9&&(p.metric!=="reps"||Number.isSafeInteger(r.value)))||r.validity==="valid"&&(r.value===null||r.value<=0))return deny("measurement invalid");
    history.set(r.id,r);
   }
   const physical=r=>JSON.stringify([r.occurrence,r.protocol,r.protocolVersion]);
   for(const r of records){const k=physical(r);if(r.supersedes===null){if(roots.has(k))return deny("duplicate physical test");roots.add(k);}else{const old=history.get(r.supersedes);if(!old||used.has(old.id)||physical(old)!==k||old.date!==r.date)return deny("correction conflict");used.add(old.id);}}
   for(const r of records){const seen=new Set();let cur=r;while(cur.supersedes!==null){if(seen.has(cur.id))return deny("cyclic correction");seen.add(cur.id);cur=history.get(cur.supersedes);}if(!used.has(r.id))heads.set(physical(r),r);}
   const bins=[];
   for(const [k,p] of defs){const all=[...heads.values()].filter(r=>JSON.stringify([r.protocol,r.protocolVersion])===k),valid=all.filter(r=>r.validity==="valid").sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));const best=valid.length?(p.direction==="higher"?Math.max(...valid.map(x=>x.value)):Math.min(...valid.map(x=>x.value))):null;bins.push({protocol:p.id,version:p.version,metric:p.metric,unit:p.unit,context:p.context,best,validCount:valid.length,invalidCount:all.filter(x=>x.validity==="invalid").length,pendingCount:all.filter(x=>x.validity==="pending").length,history:valid.map(x=>({date:x.date,value:x.value,occurrence:x.occurrence}))});}
   return {status:"fixture-report",series:bins,writeAuthorized:false,trainingAuthorized:false};
  }catch{return deny("invalid benchmark history");}
 }
 return {report};
}
export const {report}=buildBenchmarks();
function tests(b){
 const scope={tenant:"fixture-team",subject:"fixture-athlete"};
 const p={id:"fixture-jump-test",version:1,metric:"jump_mark",unit:"m",direction:"higher",context:"fixture-eight-step"};
 const t={id:"fixture-sprint-test",version:1,metric:"elapsed",unit:"s",direction:"lower",context:"fixture-gates"};
 const a={...scope,id:"fixture-a",occurrence:"fixture-occur-a",protocol:p.id,protocolVersion:1,date:"2027-01-01",value:5.4,unit:"m",validity:"valid",supersedes:null};
 const second={...a,id:"fixture-b",occurrence:"fixture-occur-b",date:"2027-01-02",value:5.5};
 const foul={...a,id:"fixture-foul",occurrence:"fixture-occur-c",value:5.9,validity:"invalid"};
 const run=(records=[a,second,foul],protocols=[p,t])=>b.report({scope,records,protocols});
 let n=0;const ok=x=>{if(!x)throw Error("benchmark "+n);n++;};
 ok(run().series[0].best===5.5);ok(run().series[0].invalidCount===1);ok(run().series[1].best===null);
 const fix={...second,id:"fixture-correct",supersedes:second.id,value:5.3};ok(run([a,second,fix,foul]).series[0].best===5.4);
 ok(run([fix]).status==="review");ok(run([a,{...a,id:"fixture-duplicate"}]).status==="review");
 ok(run([{...a,subject:"fixture-other"}]).status==="review");ok(run([{...a,unit:"yd"}]).status==="review");
 const newer={...p,version:2,context:"fixture-full-approach"};ok(run([a,{...second,protocolVersion:2}],[p,newer]).series.every(x=>x.validCount===1));
 const timed={...a,protocol:t.id,unit:"s",value:3.2};const timed2={...second,protocol:t.id,unit:"s",value:3.1};ok(run([timed,timed2]).series[1].best===3.1);
 ok(run([{...a,validity:"pending",value:null}]).series[0].best===null);ok(run([{...a,value:null}]).status==="review");ok(!run().trainingAuthorized);return n;
}
export const runSyntheticTests=()=>tests({report});
