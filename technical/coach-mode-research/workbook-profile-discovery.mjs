// Research-only profile discovery. Suggest header rows; never infer table boundaries, audience, or identities.
function suggestWorkbookProfiles(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",suggestions:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 const fields=["date","session","exercise","sets","reps","role","sideBasis","load","loadUnit","loadBasis","notes"];
 const header=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9 _()/.-]{0,79}$/.test(v.trim())?v.trim().toLowerCase():null;
 const point=s=>{const m=typeof s==="string"&&/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(s);if(!m)return null;let c=0;for(const ch of m[1])c=c*26+ch.charCodeAt(0)-64;return +m[2]<=1048576&&c<=16384?[+m[2],c]:null;};
 const ranges=(a,max)=>Array.isArray(a)&&a.length<=5000&&a.every((x,i)=>Array.isArray(x)&&x.length===2&&x.every(Number.isSafeInteger)&&x[0]>=1&&x[0]<=x[1]&&x[1]<=max&&(i===0||a[i-1][1]<x[0]));
 const hidden=(ranges,n)=>ranges.some(([a,b])=>a<=n&&n<=b);
 if(!exact(input,["tenant","coach","inventory","profiles"])||![input.tenant,input.coach].every(id)||!Array.isArray(input.profiles)||!input.profiles.length||input.profiles.length>20)return hold("bounded scoped profiles required");
 const inv=input.inventory;
 if(!exact(inv,["kind","sheets","authority","external_parts"])||inv.kind!=="xlsx"||inv.authority!=="none"||inv.external_parts!==0||!Array.isArray(inv.sheets)||!inv.sheets.length||inv.sheets.length>200)return hold("unsupported inventory");
 const profiles=new Set();
 for(const p of input.profiles){
  if(!exact(p,["version","tenant","coach","profileId","revision","mapping"])||p.version!==1||p.tenant!==input.tenant||p.coach!==input.coach||!id(p.profileId)||profiles.has(p.profileId)||!Number.isSafeInteger(p.revision)||p.revision<1||!p.mapping||typeof p.mapping!=="object"||Array.isArray(p.mapping)||Object.keys(p.mapping).some(k=>!fields.includes(k))||fields.slice(0,5).some(k=>!Object.hasOwn(p.mapping,k))||Object.values(p.mapping).some(v=>header(v)!==v)||new Set(Object.values(p.mapping)).size!==Object.keys(p.mapping).length)return hold("invalid or foreign profile");
  profiles.add(p.profileId);
 }
 const suggestions=[],excluded=[];let total=0,checks=0;
 for(let si=0;si<inv.sheets.length;si++){
  const s=inv.sheets[si];
  if(s?.state!=="visible"||s.visibility?.complete!==true||!ranges(s.visibility.rows,1048576)||!ranges(s.visibility.columns,16384)){excluded.push({sheet:si,reason:"hidden or uncertain visibility"});continue;}
  if(!Array.isArray(s.cells)||s.cells.length>200000||!Array.isArray(s.merges)||s.merges.length>5000)return hold("sheet bounds");
  total+=s.cells.length;if(total>400000)return hold("inventory bounds");
  const rows=new Map(),seen=new Set(),merges=[];
  for(const m of s.merges){
   const a=typeof m==="string"?m.split(":"):[],p=point(a[0]),q=point(a[1]);if(a.length!==2||!p||!q||p[0]>q[0]||p[1]>q[1])return hold("invalid merge");
   merges.push([...p,...q]);
  }
  for(const c of s.cells){
   if(!exact(c,["address","kind","type","value","formula"])||!point(c.address)||seen.has(c.address)||!["literal","formula","error"].includes(c.kind))return hold("invalid cell");
   seen.add(c.address);const [r,col]=point(c.address);
   if(c.kind!=="literal"||!["inlineStr","s","str"].includes(c.type)||!header(c.value)||hidden(s.visibility.rows,r)||hidden(s.visibility.columns,col))continue;
   if(!rows.has(r))rows.set(r,[]);rows.get(r).push({col,key:header(c.value)});
  }
  for(const [r,entries] of rows){
   if(entries.length<5)continue;
   entries.sort((a,b)=>a.col-b.col);
   const byHeader=new Map();for(const e of entries){if(!byHeader.has(e.key))byHeader.set(e.key,[]);byHeader.get(e.key).push(e.col);}
   for(const p of input.profiles){
    if(++checks>1000000)return hold("discovery work limit");
    const cols=Object.values(p.mapping).map(h=>byHeader.get(h)||[]);
    if(cols.some(c=>c.length!==1))continue;
    const left=Math.min(...cols.flat()),right=Math.max(...cols.flat());
    if(right-left>=64||intersectsHidden(s.visibility.columns,left,right)||merges.some(m=>m[0]<=r&&m[2]>=r&&m[1]<=right&&m[3]>=left))continue;
    const found=entries.filter(e=>e.col>=left&&e.col<=right);
    if(found.length!==right-left+1||new Set(found.map(e=>e.key)).size!==found.length)continue;
    suggestions.push({sheet:si,headerRow:r,minimumColumn:left,maximumColumn:right,profileId:p.profileId,profileRevision:p.revision,unmappedWithinSpan:found.length-cols.length,requiresBoundaryReview:true,requiresAudienceReview:true});
    if(suggestions.length>1000)return hold("suggestion limit");
   }
  }
 }
 function intersectsHidden(a,min,max){return a.some(([x,y])=>x<=max&&y>=min);}
 const groups=new Map();for(const s of suggestions){const k=s.sheet+":"+s.headerRow;groups.set(k,(groups.get(k)||0)+1);}
 return {status:suggestions.length?"REVIEW_REQUIRED":"HOLD",authority:"none",suggestions:suggestions.map(s=>({...s,competingProfiles:groups.get(s.sheet+":"+s.headerRow)>1})),excluded,assignmentAuthorized:false,persistenceAuthorized:false};
}
function discoveryTests(createProfile){
 const headers=["Date","Session","Movement","Sets","Reps"],mapping={date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"};
 const profile=createProfile({tenant:"org",coach:"coach",profileId:"layout",revision:1,headers,mapping,approved:true}).profile;
 const cell=(address,value,kind="literal")=>({address,value,kind,type:"inlineStr",formula:null});
 const row=(n,h=headers,letters="ABCDE")=>h.map((v,i)=>cell(letters[i]+n,v));
 const f=()=>({tenant:"org",coach:"coach",profiles:[profile],inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[{state:"visible",visibility:{complete:true,rows:[],columns:[]},cells:[...row(3),...row(12),cell("A4","fictional-private")],merges:[]}]}});
 const run=suggestWorkbookProfiles;
 const cases=[
 ["repeated table headers suggested independently",()=>run(f()).suggestions.map(x=>x.headerRow).join(",")==="3,12"],
 ["no private cell content returned",()=>!JSON.stringify(run(f())).includes("fictional-private")],
 ["reordered headers match",()=>{const x=f();x.inventory.sheets[0].cells=row(5,[...headers].reverse());return run(x).suggestions.length===1}],
 ["extra column between mapped headers surfaced",()=>{const x=f();x.inventory.sheets[0].cells=row(5,["Date","Session","Actual","Movement","Sets","Reps"],"ABCDEF");return run(x).suggestions[0].unmappedWithinSpan===1}],
 ["duplicate mapped labels held",()=>{const x=f();x.inventory.sheets[0].cells=row(5,[...headers,"Reps"],"ABCDEF");return run(x).suggestions.length===0}],
 ["incomplete header not guessed",()=>{const x=f();x.inventory.sheets[0].cells=row(5,headers.slice(0,4));return run(x).suggestions.length===0}],
 ["hidden header excluded",()=>{const x=f();x.inventory.sheets[0].visibility.rows=[[3,3]];return run(x).suggestions.length===1}],
 ["hidden column excluded",()=>{const x=f();x.inventory.sheets[0].visibility.columns=[[2,2]];return run(x).suggestions.length===0}],
 ["merged header excluded",()=>{const x=f();x.inventory.sheets[0].merges=["A3:B3"];return run(x).suggestions.length===1}],
 ["formula header excluded",()=>{const x=f();x.inventory.sheets[0].cells[0].kind="formula";return run(x).suggestions.length===1}],
 ["foreign profile rejected",()=>run({...f(),tenant:"other"}).status==="HOLD"],
 ["competing layouts require choice",()=>{const x=f();x.profiles=[profile,{...profile,profileId:"another"}];return run(x).suggestions.every(s=>s.competingProfiles)}],
 ["does not invent end row or athlete",()=>run(f()).suggestions.every(s=>s.requiresBoundaryReview&&s.requiresAudienceReview&&!Object.hasOwn(s,"bottom")&&!Object.hasOwn(s,"athlete"))],
 ["external package held",()=>{const x=f();x.inventory.external_parts=1;return run(x).status==="HOLD"}],
 ["no assignment authority",()=>{const x=run(f());return x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized}],
 ["blank hole in header held",()=>{const x=f();x.inventory.sheets[0].cells=row(5,headers,"ABDEF");return run(x).suggestions.length===0}],
 ["hidden sheet not scanned",()=>{const x=f();x.inventory.sheets[0].state="hidden";return run(x).suggestions.length===0&&run(x).excluded.length===1}]
 ];return cases.map(([name,fn])=>{try{return {name,pass:!!fn()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {suggestWorkbookProfiles,discoveryTests};
