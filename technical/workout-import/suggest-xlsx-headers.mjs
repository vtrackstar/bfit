// Personal XLSX header discovery. Suggestions only: no inferred table end, schedule, IDs or writes.
function suggestPersonalWorkbookHeaders(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",suggestions:[],writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 const fields=["date","day","phase","week","session","exercise","sets","reps","load","loadUnit","loadBasis","sideBasis","role","kind","group","tempo","distance","distanceUnit","rest","restUnit","hold","holdUnit","effort","effortUnit","notes"];
 const header=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9 _()/.-]{0,79}$/.test(v.trim())?v.trim().toLowerCase():null;
 const point=s=>{const m=typeof s==="string"&&/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(s);if(!m)return null;let c=0;for(const ch of m[1])c=c*26+ch.charCodeAt(0)-64;return +m[2]<=1048576&&c<=16384?[+m[2],c]:null;};
 const ranges=(a,max)=>Array.isArray(a)&&a.length<=5000&&a.every((x,i)=>Array.isArray(x)&&x.length===2&&x.every(Number.isSafeInteger)&&x[0]>=1&&x[0]<=x[1]&&x[1]<=max&&(i===0||a[i-1][1]<x[0]));
 const hidden=(a,n)=>a.some(([x,y])=>x<=n&&n<=y);
 const intersectsHidden=(a,min,max)=>a.some(([x,y])=>x<=max&&y>=min);
 if(!exact(input,["inventory","profiles"])||!Array.isArray(input.profiles)||!input.profiles.length||input.profiles.length>20)return hold("bounded mapping profiles required");
 const inv=input.inventory;
 if(!exact(inv,["kind","sheets","authority","external_parts"])||inv.kind!=="xlsx"||inv.authority!=="none"||inv.external_parts!==0||!Array.isArray(inv.sheets)||!inv.sheets.length||inv.sheets.length>200)return hold("unsupported workbook inventory");
 const profiles=new Set();
 for(const p of input.profiles){
  if(!exact(p,["version","profileId","revision","mapping"])||p.version!==1||!id(p.profileId)||profiles.has(p.profileId)||!Number.isSafeInteger(p.revision)||p.revision<1||!p.mapping||typeof p.mapping!=="object"||Array.isArray(p.mapping)||Object.keys(p.mapping).some(k=>!fields.includes(k))||!["exercise","sets","reps"].every(k=>Object.hasOwn(p.mapping,k))||!Object.hasOwn(p.mapping,"date")&&!Object.hasOwn(p.mapping,"day")||Object.values(p.mapping).some(v=>header(v)!==v)||new Set(Object.values(p.mapping)).size!==Object.keys(p.mapping).length)return hold("invalid mapping profile");
  profiles.add(p.profileId);
 }
 const suggestions=[],excluded=[];let total=0,checks=0;
 for(let si=0;si<inv.sheets.length;si++){
  const sheet=inv.sheets[si];
  if(sheet?.state!=="visible"||sheet.visibility?.complete!==true||!ranges(sheet.visibility.rows,1048576)||!ranges(sheet.visibility.columns,16384)){excluded.push({sheet:si,reason:"hidden or uncertain visibility"});continue;}
  if(!Array.isArray(sheet.cells)||sheet.cells.length>200000||!Array.isArray(sheet.merges)||sheet.merges.length>5000)return hold("sheet bounds");
  total+=sheet.cells.length;if(total>400000)return hold("inventory bounds");
  const rows=new Map(),seen=new Set(),merges=[];
  for(const merge of sheet.merges){
   const a=typeof merge==="string"?merge.split(":"):[],p=point(a[0]),q=point(a[1]);if(a.length!==2||!p||!q||p[0]>q[0]||p[1]>q[1])return hold("invalid merge");
   merges.push([...p,...q]);
  }
  for(const cell of sheet.cells){
   if(!exact(cell,["address","kind","type","value","formula"])||!point(cell.address)||seen.has(cell.address)||!["literal","formula","error"].includes(cell.kind))return hold("invalid cell");
   seen.add(cell.address);const [row,column]=point(cell.address);
   if(cell.kind!=="literal"||!["inlineStr","s","str"].includes(cell.type)||!header(cell.value)||hidden(sheet.visibility.rows,row)||hidden(sheet.visibility.columns,column))continue;
   if(!rows.has(row))rows.set(row,[]);rows.get(row).push({column,key:header(cell.value)});
  }
  for(const [row,entries] of rows){
   if(entries.length<3)continue;
   entries.sort((a,b)=>a.column-b.column);
   const byHeader=new Map();for(const e of entries){if(!byHeader.has(e.key))byHeader.set(e.key,[]);byHeader.get(e.key).push(e.column);}
   for(const profile of input.profiles){
    if(++checks>1000000)return hold("discovery work limit");
    const columns=Object.values(profile.mapping).map(h=>byHeader.get(h)||[]);
    if(columns.some(c=>c.length!==1))continue;
    const left=Math.min(...columns.flat()),right=Math.max(...columns.flat());
    if(right-left>=64||intersectsHidden(sheet.visibility.columns,left,right)||merges.some(m=>m[0]<=row&&m[2]>=row&&m[1]<=right&&m[3]>=left))continue;
    const found=entries.filter(e=>e.column>=left&&e.column<=right);
    if(found.length!==right-left+1||new Set(found.map(e=>e.key)).size!==found.length)continue;
    suggestions.push({sheet:si,headerRow:row,minimumColumn:left,maximumColumn:right,profileId:profile.profileId,profileRevision:profile.revision,unmappedWithinSpan:found.length-columns.length,requiresBoundaryReview:true,requiresSessionReview:true});
    if(suggestions.length>1000)return hold("suggestion limit");
   }
  }
 }
 const groups=new Map();for(const s of suggestions){const k=s.sheet+":"+s.headerRow;groups.set(k,(groups.get(k)||0)+1);}
 return {status:suggestions.length?"REVIEW_REQUIRED":"HOLD",authority:"none",suggestions:suggestions.map(s=>({...s,competingProfiles:groups.get(s.sheet+":"+s.headerRow)>1})),excluded,writeAuthorized:false};
}
function discoveryTests(){
 const headers=["Date","Session","Movement","Sets","Reps"],mapping={date:"date",session:"session",exercise:"movement",sets:"sets",reps:"reps"};
 const profile={version:1,profileId:"basic-plan",revision:1,mapping};
 const cell=(address,value,kind="literal")=>({address,value,kind,type:"inlineStr",formula:null});
 const row=(n,h=headers,letters="ABCDE")=>h.map((v,i)=>cell(letters[i]+n,v));
 const f=()=>({profiles:[profile],inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[{state:"visible",visibility:{complete:true,rows:[],columns:[]},cells:[...row(3),...row(12),cell("A4","private-value")],merges:[]}] }});
 const run=x=>suggestPersonalWorkbookHeaders(x);
 const cases=[
  ["repeated header rows suggested independently",()=>run(f()).suggestions.map(x=>x.headerRow).join(",")==="3,12"],
  ["private cell values never returned",()=>!JSON.stringify(run(f())).includes("private-value")],
  ["reordered headers match",()=>{const x=f();x.inventory.sheets[0].cells=row(5,[...headers].reverse());return run(x).suggestions.length===1}],
  ["extra column surfaced for review",()=>{const x=f();x.inventory.sheets[0].cells=row(5,["Date","Session","Actual","Movement","Sets","Reps"],"ABCDEF");return run(x).suggestions[0].unmappedWithinSpan===1}],
  ["duplicate mapped labels excluded",()=>{const x=f();x.inventory.sheets[0].cells=row(5,[...headers,"Reps"],"ABCDEF");return run(x).suggestions.length===0}],
  ["incomplete header not guessed",()=>{const x=f();x.inventory.sheets[0].cells=row(5,headers.slice(0,4));return run(x).suggestions.length===0}],
  ["hidden header row excluded",()=>{const x=f();x.inventory.sheets[0].visibility.rows=[[3,3]];return run(x).suggestions.length===1}],
  ["hidden mapped column excluded",()=>{const x=f();x.inventory.sheets[0].visibility.columns=[[2,2]];return run(x).suggestions.length===0}],
  ["hidden interior column excludes whole span",()=>{const x=f();x.inventory.sheets[0].cells=row(5,["Date","Session","Actual","Movement","Sets","Reps"],"ABCDEF");x.inventory.sheets[0].visibility.columns=[[3,3]];return run(x).suggestions.length===0}],
  ["merged header excluded",()=>{const x=f();x.inventory.sheets[0].merges=["A3:B3"];return run(x).suggestions.length===1}],
  ["formula header excluded",()=>{const x=f();x.inventory.sheets[0].cells[0].kind="formula";return run(x).suggestions.length===1}],
  ["competing profiles require explicit choice",()=>{const x=f();x.profiles=[profile,{...profile,profileId:"another"}];return run(x).suggestions.every(s=>s.competingProfiles)}],
  ["no end row or session is inferred",()=>run(f()).suggestions.every(s=>s.requiresBoundaryReview&&s.requiresSessionReview&&!Object.hasOwn(s,"lastRow")&&!Object.hasOwn(s,"session"))],
  ["external package held",()=>{const x=f();x.inventory.external_parts=1;return run(x).status==="HOLD"}],
  ["hidden sheet excluded",()=>{const x=f();x.inventory.sheets[0].state="hidden";return run(x).status==="HOLD"&&run(x).excluded.length===1}],
  ["foreign extra profile keys held",()=>{const x=f();x.profiles[0].tenant="org";return run(x).status==="HOLD"}],
  ["invalid merge held",()=>{const x=f();x.inventory.sheets[0].merges=["A0:B2"];return run(x).status==="HOLD"}],
  ["duplicate cell address held",()=>{const x=f();x.inventory.sheets[0].cells.push(x.inventory.sheets[0].cells[0]);return run(x).status==="HOLD"}],
  ["no write authority",()=>{const r=run(f());return r.authority==="none"&&!r.writeAuthorized}],
  ["input remains unchanged",()=>{const x=f(),before=JSON.stringify(x);run(x);return JSON.stringify(x)===before}]
 ];
 return cases.map(([name,test])=>{try{return {name,pass:!!test()}}catch(e){return {name,pass:false,error:String(e)}}});
}
if(import.meta.url===`file://${process.argv[1]}`){
 const results=discoveryTests(),failed=results.filter(x=>!x.pass);console.log(JSON.stringify(results,null,2));if(failed.length)process.exitCode=1;
}
export {suggestPersonalWorkbookHeaders,discoveryTests};
