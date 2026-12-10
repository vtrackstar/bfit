// Synthetic read-only bridge. No authentication, live connector, persistence or write path.
function buildBridge(){
 const cal=["Date","Week","Session ID","Session name (planned)","Primary quality","Intent","Target minutes","Actual status","Actual minutes","Sleep hours","Body weight (lb)","Readiness / notes","Session feedback"];
 const plan=["Date","Week","Session ID","Exercise ID","Order","Superset / group (optional)","Exercise / activity","Variation / equipment","Quality","Intent","Sets / bouts","Dose min","Dose max","Dose unit","Side / total","Load target","Intensity target","Tempo / pace","Rest sec","Cue / progression","Actual sets / bouts","Actual dose / set details","Actual load","Actual RPE","Actual notes"];
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,90}$/.test(x);
 const blank=x=>x===null||x===undefined||x==="";
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const pos=x=>Number.isSafeInteger(x)&&x>0;
 const num=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const fail=(reason)=>({status:"review",reason,writeAuthorized:false});
 const validScope=s=>s&&Object.keys(s).length===2&&/^fixture-[a-z0-9-]{1,80}$/.test(s.subject)&&/^fixture-[a-z0-9-]{1,80}$/.test(s.workbook);
 function readTable(rows,headers){
  if(!Array.isArray(rows)||rows.length<1||rows.length>10001||JSON.stringify(rows[0])!==JSON.stringify(headers))throw Error("schema or row bounds");
  return rows.slice(1).map(r=>{if(!Array.isArray(r)||r.length>headers.length||r.some(x=>!blank(x)&&!(typeof x==="string"&&x.length<=4096&&!/^#(REF!|VALUE!|N\/A|ERROR!|DIV\/0!|NAME\?|NUM!|NULL!)$/.test(x))&&!num(x)))throw Error("invalid source cell");return headers.map((_,i)=>blank(r[i])?null:r[i]);});
 }
 function preview(input,scope){
  try{
   if(!validScope(scope)||!input||input.subject!==scope.subject||input.workbook!==scope.workbook||input.complete!==true)throw Error("scope or snapshot incomplete");
   const sessions=new Map(),rows=new Map(),warnings=[],orders=new Set();
   for(const r of readTable(input.calendar,cal)){
    if(r.every(blank))continue;
    if(!date(r[0])||!pos(r[1])||!id(r[2])||sessions.has(r[2]))throw Error("invalid or duplicate session ID/date");
    const named=!blank(r[3]);if(named&&typeof r[3]!=="string")throw Error("invalid session name");
    if(!named&&r.slice(4,7).some(x=>!blank(x)))warnings.push({id:r[2],reason:"unnamed session has planned fields"});
    if(r.slice(7).some(x=>!blank(x)))warnings.push({id:r[2],reason:"actual/recovery data requires separate import"});
    sessions.set(r[2],{id:r[2],named,date:r[0],week:r[1]});
    if(named)rows.set("S:"+r[2],{kind:"session",id:r[2],parent:null,fields:r.slice(0,7)});
   }
   const seen=new Set();
   for(const r of readTable(input.training,plan)){
    if(r.every(blank))continue;
    if(!id(r[3])||seen.has(r[3])||!pos(r[4]))throw Error("invalid or duplicate exercise ID/order");seen.add(r[3]);
    const s=sessions.get(r[2]);if(!s||s.date!==r[0]||s.week!==r[1])throw Error("orphan or mismatched exercise");
    const order=JSON.stringify([r[2],r[4]]);if(orders.has(order))throw Error("duplicate exercise order");orders.add(order);
    if(r.slice(20).some(x=>!blank(x)))warnings.push({id:r[3],reason:"actuals require separate import"});
    if(blank(r[6])){if(r.slice(5,20).some(x=>!blank(x)))warnings.push({id:r[3],reason:"unnamed exercise has planned fields"});continue;}
    if(typeof r[6]!=="string"||!s.named)throw Error("exercise without named session");
    if(!pos(r[10])||!num(r[11])||!num(r[12])||r[11]>r[12]||blank(r[13])||blank(r[14]))warnings.push({id:r[3],reason:"dose or count basis requires review"});
    if(!blank(r[16])&&typeof r[16]==="string"&&r[16].includes("%"))warnings.push({id:r[3],reason:"percentage reference requires review"});
    rows.set("E:"+r[3],{kind:"exercise",id:r[3],parent:"S:"+r[2],fields:r.slice(0,20)});
   }
   return {status:"candidate",rows:[...rows.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>({key,...value})),warnings,writeAuthorized:false};
  }catch(e){return fail(e.message);}
 }
 function reconcile({base,sheet,app,locked=[]},scope){
  try{
   if(!validScope(scope))throw Error("scope");
   const read=s=>{if(s.subject!==scope.subject||s.workbook!==scope.workbook||s.complete!==true||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("incomplete or mismatched snapshot");const map=new Map();for(const r of s.rows){if(!r||!id(r.id)||!["session","exercise"].includes(r.kind)||r.key!==(r.kind==="session"?"S:":"E:")+r.id||map.has(r.key)||!Array.isArray(r.fields)||r.fields.length!==(r.kind==="session"?7:20)||r.parent!==(r.kind==="session"?null:"S:"+r.fields[2]))throw Error("invalid canonical row");map.set(r.key,r);}for(const r of map.values())if(r.parent&&!map.has(r.parent))throw Error("orphan canonical row");return map;};
   const b=read(base),s=read(sheet),a=read(app);if(!Array.isArray(locked)||locked.some(k=>!b.has(k)&&!a.has(k)))throw Error("invalid locks");
   const protectedKeys=new Set(locked);for(const k of locked){for(const m of [b,a,s]){const parent=m.get(k)?.parent;if(parent)protectedKeys.add(parent);}}
   const same=(x,y)=>JSON.stringify(x??null)===JSON.stringify(y??null);const changes=[];
   for(const key of [...new Set([...b.keys(),...s.keys(),...a.keys()])].sort()){
    const old=b.get(key),x=s.get(key),y=a.get(key);
    if(same(x,y)&&same(old,x))continue;
    let status;if(protectedKeys.has(key))status="locked-history-review";else if(old&&(!x||!y))status="missing-row-review";else if(same(x,y))status="matching-change-review";else if(same(old,y))status="sheet-change-preview";else if(same(old,x))status="app-change-preview";else status="conflict-review";
    changes.push({key,status});
   }
   return {status:"candidate",changes,writeAuthorized:false};
  }catch(e){return fail(e.message);}
 }
 return {cal,plan,preview,reconcile};
}
export const {cal,plan,preview,reconcile}=buildBridge();
