// Research-only bridge from layout_inventory.py XLSX inventory to existing coach profile preview.
// Explicit region and intended audience review; no inferred athlete identity, assignment or persistence.
function workbookProfilePreview(input,{previewProfile,typedDose}){
 const hold=reason=>({status:"HOLD",reason,authority:"none",regions:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
 const point=s=>{const m=typeof s==="string"&&/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(s);if(!m)return null;let c=0;for(const ch of m[1])c=c*26+ch.charCodeAt(0)-64;const r=+m[2];return int(r,1,1048576)&&int(c,1,16384)?[r,c]:null;};
 const rect=x=>Array.isArray(x)&&x.length===4&&int(x[0],1,1048576)&&int(x[1],1,16384)&&int(x[2],x[0],1048576)&&int(x[3],x[1],16384);
 const overlap=(a,b)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3];
 const inside=(p,r)=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3];
 const column=n=>{let s="";while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
 const address=(r,c)=>column(c)+r;
 const ranges=(a,max)=>Array.isArray(a)&&a.length<=5000&&a.every((x,i)=>Array.isArray(x)&&x.length===2&&int(x[0],1,max)&&int(x[1],x[0],max)&&(i===0||a[i-1][1]<x[0]));
 const intersects=(a,min,max)=>a.some(([x,y])=>x<=max&&y>=min);
 if(!exact(input,["tenant","coach","sourceFingerprint","inventory","regions"])||![input.tenant,input.coach].every(id)||typeof input.sourceFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.sourceFingerprint))return hold("invalid scope or fingerprint");
 const inv=input.inventory;
 if(!exact(inv,["kind","sheets","authority","external_parts"])||inv.kind!=="xlsx"||inv.authority!=="none"||inv.external_parts!==0||!Array.isArray(inv.sheets)||!inv.sheets.length||inv.sheets.length>200)return hold("unsupported inventory or external-link package");
 if(!Array.isArray(input.regions)||!input.regions.length||input.regions.length>64)return hold("explicit bounded region selection required");
 const ids=new Set(),programs=new Set(),lineages=new Set();let area=0;
 for(const r of input.regions){
  if(!exact(r,["id","sheet","range","program","lineage","audience","reviewed","profile","fileContext"])||![r.id,r.program,r.lineage].every(id)||ids.has(r.id)||programs.has(r.program)||lineages.has(r.lineage)||!int(r.sheet,0,inv.sheets.length-1)||!rect(r.range)||r.range[2]-r.range[0]<1||r.range[2]-r.range[0]>5000||r.range[3]-r.range[1]>=64||!["individual-template","group-template","organization-template"].includes(r.audience)||r.reviewed!==true)return hold("invalid, unreviewed or duplicate region/program scope");
  ids.add(r.id);programs.add(r.program);lineages.add(r.lineage);
  area+=(r.range[2]-r.range[0]+1)*(r.range[3]-r.range[1]+1);
  if(area>250000)return hold("aggregate selected grid limit");
 }
 for(let i=0;i<input.regions.length;i++)for(let j=i+1;j<input.regions.length;j++){const a=input.regions[i],b=input.regions[j];if(a.sheet===b.sheet&&overlap(a.range,b.range))return hold("overlapping selected regions");}
 const output=[];let chars=0,totalCells=0;
 const prepared=new Map();
 for(const r of input.regions){
  const [top,left,bottom,right]=r.range;
  const issue=reason=>({region:r.id,sheet:r.sheet,range:r.range,audience:r.audience,status:"HOLD",reason,candidates:[],exceptions:[],assignmentAuthorized:false,persistenceAuthorized:false});
  const s=inv.sheets[r.sheet];
  if(!s||s.state!=="visible"||s.visibility?.complete!==true||!ranges(s.visibility.rows,1048576)||!ranges(s.visibility.columns,16384)||intersects(s.visibility.rows,top,bottom)||intersects(s.visibility.columns,left,right)){output.push(issue("hidden or unknown visibility in selection"));continue;}
  if(!prepared.has(r.sheet)){
   if(!Array.isArray(s.cells)||s.cells.length>200000||!Array.isArray(s.merges)||s.merges.length>5000)return hold("sheet inventory limits");
   totalCells+=s.cells.length;if(totalCells>400000)return hold("aggregate inventory cell limit");
   const at=new Map(),merges=[];
   for(const cell of s.cells){
    if(!exact(cell,["address","kind","type","value","formula"])||!point(cell.address)||at.has(cell.address)||!["literal","formula","error"].includes(cell.kind)||typeof cell.type!=="string"||!(cell.value===null||typeof cell.value==="string")||!(cell.formula===null||typeof cell.formula==="string"))return hold("invalid or duplicate source cell");
    at.set(cell.address,cell);
   }
   for(const m of s.merges){const parts=typeof m==="string"?m.split(":"):[];const a=point(parts[0]),b=point(parts[1]);if(parts.length!==2||!a||!b||!rect([...a,...b]))return hold("invalid merged range");merges.push([...a,...b]);}
   prepared.set(r.sheet,{at,merges});
  }
  const {at,merges}=prepared.get(r.sheet);
  if(merges.some(m=>overlap(m,r.range))){output.push(issue("merged cells require specialized layout review"));continue;}
  const headers=[],rows=[];
  let bad=false;
  for(let c=left;c<=right;c++){
   const h=at.get(address(top,c));
   if(!h||h.kind!=="literal"||!["s","inlineStr","str"].includes(h.type)||!h.value||h.value.length>80){bad=true;break;}headers.push(h.value);
  }
  if(bad){output.push(issue("literal complete header row required"));continue;}
  for(let n=top+1;n<=bottom;n++){
   const row=[];
   for(let c=left;c<=right;c++){
    const cell=at.get(address(n,c));
    let text=cell?.value??"",origin="literal";
    if(cell?.kind==="formula")origin=cell.value===null?"formula-missing":"formula-cache";
    else if(cell&&(cell.kind!=="literal"||!["s","inlineStr","str","n"].includes(cell.type)))origin="unknown";
    if(/_x[0-9a-fA-F]{4}_/.test(text))origin="unknown";
    chars+=text.length;if(text.length>8192||chars>4000000)return hold("selected text limit");
    row.push({text,origin});
   }
   rows.push(row);
  }
  const result=previewProfile({tenant:input.tenant,coach:input.coach,program:r.program,lineage:r.lineage,sourceFingerprint:input.sourceFingerprint,profile:r.profile,headers,rows,fileContext:r.fileContext},typedDose);
  const remap=x=>({...x,sourceRow:top+x.sourceRow-1,raw:x.raw.map(c=>({...c,column:left+c.column-1,address:address(top+x.sourceRow-1,left+c.column-1)})),...(Object.hasOwn(x,"candidate")?{candidate:r.id+"-row-"+(top+x.sourceRow-1)}:{})});
  output.push({region:r.id,sheet:r.sheet,range:r.range,audience:r.audience,status:result.status,reason:result.reason??null,scope:result.scope??null,profileId:result.profileId??null,candidates:result.candidates.map(remap),exceptions:result.exceptions.map(remap),blankRows:(result.scaffolds??[]).map(n=>top+n-1),counts:result.counts??null,assignmentAuthorized:false,persistenceAuthorized:false});
 }
 return {status:output.every(r=>r.status==="REVIEW_REQUIRED")?"REVIEW_REQUIRED":"HOLD",authority:"none",sourceFingerprint:input.sourceFingerprint,regions:output,unselectedSheetCount:inv.sheets.length-new Set(input.regions.map(r=>r.sheet)).size,assignmentAuthorized:false,persistenceAuthorized:false};
}
function workbookProfileTests({previewProfile,typedDose,createProfile}){
 const h=["Date","Session","Movement","Sets","Reps"],mapping={date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"};
 const p=createProfile({tenant:"org",coach:"coach",profileId:"layout",revision:1,headers:h,mapping,approved:true}).profile;
 const cell=(address,value,kind="literal",type="inlineStr")=>({address,value,kind,type,formula:kind==="formula"?"1+1":null});
 const cells=(start=3,cols="BCDEF",exercise="Squat")=>[...h.map((v,i)=>cell(cols[i]+start,v)),...["2027-01-04","AM",exercise,"3","5"].map((v,i)=>cell(cols[i]+(start+1),v))];
 const sheet=(c=cells())=>({name:"Fictional",state:"visible",layout:"unclassified-review",merges:[],cells:c,visibility:{complete:true,rows:[],columns:[]},review_required:true});
 const region=(id,sheet,range,program=id)=>({id,sheet,range,program,lineage:"lineage-"+id,audience:"group-template",reviewed:true,profile:p,fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}});
 const f=()=>({tenant:"org",coach:"coach",sourceFingerprint:"a".repeat(64),inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[sheet([...cells(),...cells(9,"BCDEF","Press")]),sheet(cells(3,"BCDEF","Squat"))]},regions:[region("group-a",0,[3,2,4,6]),region("group-b",0,[9,2,10,6]),region("individual",1,[3,2,4,6])]});
 const run=x=>workbookProfilePreview(x,{previewProfile,typedDose});
 const tests=[
 ["three reviewed scopes separately normalized",()=>{const x=run(f());return x.status==="REVIEW_REQUIRED"&&x.regions.length===3&&x.regions.every(r=>r.candidates.length===1)}],
 ["same identical session not collapsed across scopes",()=>{const x=run(f());return x.regions[0].scope.program!==x.regions[2].scope.program&&x.regions[0].candidates[0].candidate!==x.regions[2].candidates[0].candidate}],
 ["absolute workbook provenance",()=>{const c=run(f()).regions[1].candidates[0];return c.sourceRow===10&&c.raw[2].address==="D10"&&c.raw[2].column===4}],
 ["no outside selected data surfaced",()=>{const x=f();x.inventory.sheets[0].cells.push(cell("A1","fictional-private-identifier"));return !JSON.stringify(run(x)).includes("fictional-private-identifier")}],
 ["non-overlapping regions allowed",()=>run(f()).status==="REVIEW_REQUIRED"],
 ["overlap held",()=>{const x=f();x.regions[1].range=[4,2,10,6];return run(x).status==="HOLD"&&run(x).regions.length===0}],
 ["unreviewed region held",()=>{const x=f();x.regions[0].reviewed=false;return run(x).status==="HOLD"}],
 ["duplicate target program held",()=>{const x=f();x.regions[1].program=x.regions[0].program;return run(x).status==="HOLD"}],
 ["duplicate target lineage held",()=>{const x=f();x.regions[1].lineage=x.regions[0].lineage;return run(x).status==="HOLD"}],
 ["history audience rejected",()=>{const x=f();x.regions[0].audience="history";return run(x).status==="HOLD"}],
 ["hidden worksheet not converted",()=>{const x=f();x.inventory.sheets[1].state="hidden";return run(x).regions[2].candidates.length===0}],
 ["hidden row in range held",()=>{const x=f();x.inventory.sheets[0].visibility.rows=[[4,4]];return run(x).regions[0].status==="HOLD"&&run(x).regions[1].status==="REVIEW_REQUIRED"}],
 ["hidden column in range held",()=>{const x=f();x.inventory.sheets[0].visibility.columns=[[2,2]];return run(x).regions[0].status==="HOLD"}],
 ["visibility unknown held",()=>{const x=f();x.inventory.sheets[0].visibility.complete=false;return run(x).regions[0].status==="HOLD"}],
 ["merged selection held",()=>{const x=f();x.inventory.sheets[0].merges=["B3:C3"];return run(x).regions[0].status==="HOLD"&&run(x).regions[1].status==="REVIEW_REQUIRED"}],
 ["formula cache preserved not accepted",()=>{const x=f();x.inventory.sheets[0].cells.find(c=>c.address==="E4").kind="formula";return run(x).regions[0].exceptions[0].raw[3].origin==="formula-cache"}],
 ["numeric Excel date not guessed",()=>{const x=f(),c=x.inventory.sheets[0].cells.find(c=>c.address==="B4");c.type="n";c.value="46391";return run(x).regions[0].status==="HOLD"}],
 ["duplicate source cell held",()=>{const x=f();x.inventory.sheets[0].cells.push(x.inventory.sheets[0].cells[0]);return run(x).status==="HOLD"}],
 ["external links held",()=>{const x=f();x.inventory.external_parts=1;return run(x).status==="HOLD"}],
 ["blank source row mapped correctly",()=>{const x=f();x.regions[0].range[2]=5;return run(x).regions[0].blankRows[0]===5}],
 ["unselected sheet accounted",()=>{const x=f();x.regions.pop();return run(x).unselectedSheetCount===1}],
 ["foreign profile held",()=>{const x=f();x.coach="another";return run(x).regions.every(r=>r.status==="HOLD")}],
 ["no assignment or persistence",()=>{const x=run(f());return x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized&&x.regions.every(r=>!r.assignmentAuthorized)}],
 ["no input mutation",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,test])=>{try{return {name,pass:!!test()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {workbookProfilePreview,workbookProfileTests};
