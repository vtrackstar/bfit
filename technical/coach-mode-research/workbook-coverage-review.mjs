// Research-only complete accounting of inventory cells against explicit selected/excluded regions.
// Never returns excluded cell contents. Coverage is not semantic correctness or permission.
function reviewWorkbookCoverage(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",sheets:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const point=s=>{const m=typeof s==="string"&&/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(s);if(!m)return null;let c=0;for(const ch of m[1])c=c*26+ch.charCodeAt(0)-64;return +m[2]<=1048576&&c<=16384?[+m[2],c]:null;};
 const rect=r=>Array.isArray(r)&&r.length===4&&integer(r[0],1,1048576)&&integer(r[1],1,16384)&&integer(r[2],r[0],1048576)&&integer(r[3],r[1],16384);
 const overlap=(a,b)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3];
 const inside=(p,r)=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3];
 const full=[1,1,1048576,16384];
 if(!exact(input,["sourceFingerprint","inventory","selected","excluded"])||typeof input.sourceFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.sourceFingerprint))return hold("invalid coverage request");
 const inv=input.inventory;
 if(!exact(inv,["kind","sheets","authority","external_parts"])||inv.kind!=="xlsx"||inv.authority!=="none"||inv.external_parts!==0||!Array.isArray(inv.sheets)||!inv.sheets.length||inv.sheets.length>200)return hold("unsupported inventory");
 if(!Array.isArray(input.selected)||!input.selected.length||input.selected.length>64||!Array.isArray(input.excluded)||input.excluded.length>256)return hold("selection bounds");
 const ids=new Set(),bySheet=Array.from({length:inv.sheets.length},()=>[]);
 for(const [items,selected] of [[input.selected,true],[input.excluded,false]]){
  for(const r of items){
   if(!exact(r,selected?["id","sheet","range"]:["id","sheet","range","reason","reviewed"])||!id(r.id)||ids.has(r.id)||!integer(r.sheet,0,inv.sheets.length-1)||!(rect(r.range)||(!selected&&r.range===null)))return hold("invalid or duplicate region");
   if(!selected&&(!["reference","archive","derived","history-separate","nutrition-separate","recovery-separate","hidden","outside-program","unsupported","other-review"].includes(r.reason)||r.reviewed!==true))return hold("exclusion needs explicit reason and review");
   ids.add(r.id);bySheet[r.sheet].push({...r,range:r.range??full,selected,count:0});
  }
 }
 for(const regions of bySheet)for(let i=0;i<regions.length;i++)for(let j=i+1;j<regions.length;j++)if(overlap(regions[i].range,regions[j].range))return hold("overlapping selected or excluded regions");
 let total=0,material=0,selectedCount=0,excludedCount=0,unaccounted=0,mergeIssues=0,scopeIssues=0,checks=0;
 const sheets=[];
 for(let si=0;si<inv.sheets.length;si++){
  const s=inv.sheets[si],regions=bySheet[si];
  if(!s||!Array.isArray(s.cells)||s.cells.length>200000||!Array.isArray(s.merges)||s.merges.length>5000)return hold("invalid sheet or inventory limit");
  total+=s.cells.length;if(total>400000)return hold("aggregate cell limit");
  const seen=new Set(),blocks=new Map(),issues=[];
  let sheetMaterial=0,selectedCells=0,excludedCells=0,missingCells=0;
  for(const c of s.cells){
   if(!exact(c,["address","kind","type","value","formula"])||!point(c.address)||seen.has(c.address)||!["literal","formula","error"].includes(c.kind)||!(c.value===null||typeof c.value==="string"))return hold("invalid or duplicate source cell");
   seen.add(c.address);
   // Empty literal cells are structural scaffolding; zero, errors, formulas, whitespace text are not silently dropped.
   if(c.kind==="literal"&&(c.value===null||c.value===""))continue;
   sheetMaterial++;
   if((checks+=regions.length)>8000000)return hold("coverage work limit");
   const p=point(c.address),region=regions.find(r=>inside(p,r.range));
   if(region){region.count++;if(region.selected)selectedCells++;else excludedCells++;continue;}
   missingCells++;
   // Bounded aggregation in 32-row x 16-column tiles, no raw values or identifying sheet labels.
   const k=Math.floor((p[0]-1)/32)+":"+Math.floor((p[1]-1)/16);
   let b=blocks.get(k);
   if(!b){b={range:[p[0],p[1],p[0],p[1]],count:0,formulaOrError:0};blocks.set(k,b);}
   b.range=[Math.min(b.range[0],p[0]),Math.min(b.range[1],p[1]),Math.max(b.range[2],p[0]),Math.max(b.range[3],p[1])];b.count++;if(c.kind!=="literal")b.formulaOrError++;
  }
  for(const m of s.merges){
   const p=typeof m==="string"?m.split(":"):[],a=point(p[0]),b=point(p[1]);if(p.length!==2||!a||!b||!rect([...a,...b]))return hold("invalid merge");
   const range=[...a,...b];
   if(regions.some(r=>r.selected&&overlap(r.range,range))){issues.push({code:"SELECTED_MERGE",range});mergeIssues++;}
  }
  if(s.state!=="visible"&&regions.some(r=>r.selected)){issues.push({code:"HIDDEN_SELECTED_SHEET"});scopeIssues++;}
  if(s.state==="visible"&&s.visibility?.complete!==true&&regions.some(r=>r.selected)){issues.push({code:"UNKNOWN_SELECTED_VISIBILITY"});scopeIssues++;}
  // Explicit sheet exclusion for an otherwise unselected sheet, even if entirely empty.
  if(!regions.length){issues.push({code:"SHEET_NOT_REVIEWED"});scopeIssues++;}
  // Adjacent outside material must not be swallowed by the minimum mapped header span.
  const boundary=[];
  for(const r of regions.filter(r=>r.selected)){
   const [top,left,bottom,right]=r.range;
   const touching=[...blocks.values()].filter(b=>overlap(b.range,[Math.max(1,top-1),Math.max(1,left-1),Math.min(1048576,bottom+1),Math.min(16384,right+1)]));
   if(touching.length)boundary.push({region:r.id,unaccountedNearbyTiles:touching.length});
  }
  const blockList=[...blocks.values()].sort((a,b)=>a.range[0]-b.range[0]||a.range[1]-b.range[1]);
  sheets.push({sheet:si,state:s.state,material:sheetMaterial,selected:selectedCells,excluded:excludedCells,unaccounted:missingCells,unaccountedBlocks:blockList.slice(0,100),omittedBlockCount:Math.max(0,blockList.length-100),boundary,issues,regions:regions.map(({id,selected,count,reason})=>({id,selected,count,...(selected?{}:{reason})}))});
  material+=sheetMaterial;selectedCount+=selectedCells;excludedCount+=excludedCells;unaccounted+=missingCells;
 }
 return {status:unaccounted||mergeIssues||scopeIssues||!selectedCount?"HOLD":"REVIEW_REQUIRED",authority:"none",sourceFingerprint:input.sourceFingerprint,counts:{material,selected:selectedCount,excluded:excludedCount,unaccounted,mergeIssues,scopeIssues},sheets,assignmentAuthorized:false,persistenceAuthorized:false};
}
function coverageTests(){
 const c=(address,value,kind="literal")=>({address,value,kind,type:"inlineStr",formula:kind==="formula"?"1+1":null});
 const sheet=(cells=[],state="visible")=>({state,visibility:{complete:true,rows:[],columns:[]},cells,merges:[]});
 const r=(id,sheet,range)=>({id,sheet,range});
 const e=(id,sheet,range,reason="reference")=>({id,sheet,range,reason,reviewed:true});
 const f=()=>({sourceFingerprint:"a".repeat(64),inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[sheet([c("A1","Date"),c("B1","Exercise"),c("A2","2027-01-01"),c("B2","Squat"),c("C2","0"),c("A20","PRIVATE")]),sheet([c("A1","PRIVATE2")],"hidden")]},selected:[r("plan",0,[1,1,2,2])],excluded:[e("hidden",1,null,"hidden"),e("reference",0,[20,1,20,1])]});
 const run=reviewWorkbookCoverage;
 const tests=[
 ["adjacent zero is unaccounted",()=>run(f()).counts.unaccounted===1],
 ["adjacent field flagged",()=>run(f()).sheets[0].boundary[0].region==="plan"],
 ["all material accounted arithmetically",()=>{const x=run(f()).counts;return x.material===x.selected+x.excluded+x.unaccounted}],
 ["excluded text never returned",()=>!JSON.stringify(run(f())).includes("PRIVATE")],
 ["explicit expanded selection accounts adjacent field",()=>{const x=f();x.selected[0].range[3]=3;return run(x).status==="REVIEW_REQUIRED"}],
 ["explicit separate history exclusion accounts field",()=>{const x=f();x.excluded.push(e("history",0,[2,3,2,3],"history-separate"));return run(x).status==="REVIEW_REQUIRED"}],
 ["unreviewed exclusion rejected",()=>{const x=f();x.excluded[0].reviewed=false;return run(x).status==="HOLD"&&!run(x).counts}],
 ["overlap rejected",()=>{const x=f();x.excluded.push(e("overlap",0,[2,2,2,3]));return !run(x).counts}],
 ["duplicate id rejected",()=>{const x=f();x.excluded[0].id="plan";return !run(x).counts}],
 ["blank literal ignored",()=>{const x=f();x.inventory.sheets[0].cells.push(c("G9",""));return run(x).counts.material===7}],
 ["formula without cache counted",()=>{const x=f();x.inventory.sheets[0].cells.push(c("G9",null,"formula"));return run(x).counts.unaccounted===2}],
 ["whitespace retained as material",()=>{const x=f();x.inventory.sheets[0].cells.push(c("G9"," "));return run(x).counts.unaccounted===2}],
 ["unreviewed empty sheet held",()=>{const x=f();x.inventory.sheets.push(sheet());return run(x).sheets[2].issues[0].code==="SHEET_NOT_REVIEWED"}],
 ["selected merge held",()=>{const x=f();x.inventory.sheets[0].merges=["A1:B1"];return run(x).counts.mergeIssues===1}],
 ["hidden selected sheet held",()=>{const x=f();x.inventory.sheets[0].state="hidden";return run(x).counts.scopeIssues===1}],
 ["unknown visibility held",()=>{const x=f();x.inventory.sheets[0].visibility.complete=false;return run(x).counts.scopeIssues===1}],
 ["outside source bounds rejected",()=>{const x=f();x.inventory.sheets[0].cells.push(c("XFE1","x"));return !run(x).counts}],
 ["duplicate cell rejected",()=>{const x=f();x.inventory.sheets[0].cells.push(x.inventory.sheets[0].cells[0]);return !run(x).counts}],
 ["external links held",()=>{const x=f();x.inventory.external_parts=1;return !run(x).counts}],
 ["no authority even with full coverage",()=>{const x=f();x.selected[0].range[3]=3;const y=run(x);return y.authority==="none"&&!y.assignmentAuthorized&&!y.persistenceAuthorized}],
 ["truncated block list reports remainder",()=>{const x=f();for(let i=1;i<=110;i++)x.inventory.sheets[0].cells.push(c("Z"+(i*32+100),"x"));return run(x).sheets[0].omittedBlockCount>0}],
 ["input not mutated",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,test])=>({name,pass:!!test()}));
}
export {reviewWorkbookCoverage,coverageTests};
