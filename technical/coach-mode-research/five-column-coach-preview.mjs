// Research adapter for a decoded five-column grid. Not a native Excel parser or publisher.
// Original cells preserved. No formula execution, network access or video playback verification.
function fiveColumnCoachPreview(input,approval=null){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const cell=x=>typeof x==="string"&&x.length<=2000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x);
 const key=x=>x.trim().toLowerCase().replace(/\s+/g," ");
 const aliases=[["order","block","order/block"],["exercise","exercise name"],["sets/reps","sets / reps","sets and reps","prescription"],["notes","coach notes"],["youtube link","youtube","video link"]];
 function video(raw){
  const v=raw.trim();if(!v)return {state:"none",url:null,videoId:null,requiresInternet:false};
  // Conservative known forms; unrecognized parameters and hosts go to review.
  const m=v.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})$/)||v.match(/^https:\/\/youtu\.be\/([A-Za-z0-9_-]{11})$/)||v.match(/^https:\/\/(?:www\.)?youtube\.com\/shorts\/([A-Za-z0-9_-]{11})$/);
  return m?{state:"external-link",url:"https://www.youtube.com/watch?v="+m[1],videoId:m[1],requiresInternet:true}:{state:"review",url:null,videoId:null,requiresInternet:false};
 }
 function dose(raw){
  const t=raw.trim();let m=t.match(/^(\d{1,3})\s*[x×]\s*(\d{1,4})(?:\s+reps?)?$/i);
  if(m&&+m[1]>0&&+m[1]<=100&&+m[2]>0)return {kind:"sets-reps",sets:+m[1],reps:+m[2],sideBasis:null};
  m=t.match(/^(?:make\s+)?(\d{1,5})\s+(?:made shots|makes)$/i)||t.match(/^make\s+(\d{1,5})\s+shots$/i);
  if(m&&+m[1]>0)return {kind:"made-shots",target:+m[1],attempts:null};
  return {kind:"review",text:raw};
 }
 try{
  if(!exact(input,["source","headers","rows"])||!exact(input.source,["tenant","workbook","sheet","revision"])||![input.source.tenant,input.source.workbook,input.source.sheet].every(id)||!Number.isSafeInteger(input.source.revision)||input.source.revision<1||!Array.isArray(input.headers)||input.headers.length!==5||!input.headers.every(cell)||!Array.isArray(input.rows)||!input.rows.length||input.rows.length>500)return hold();
  const indices=aliases.map(a=>input.headers.findIndex(h=>a.includes(key(h))));
  if(indices.some(i=>i<0)||new Set(indices).size!==5)return hold();
  let last=0;const rows=[],issues=[];
  for(const r of input.rows){
   if(!exact(r,["row","cells"])||!Number.isSafeInteger(r.row)||r.row<=last||r.row>1048576||!Array.isArray(r.cells)||r.cells.length!==5||!r.cells.every(cell))return hold();
   last=r.row;if(r.cells.every(c=>!c.trim()))continue;
   const [order,exercise,prescription,notes,link]=indices.map(i=>r.cells[i]);
   const d=dose(prescription),v=video(link),rowIssues=[];
   if(!order.trim())rowIssues.push("block-required");
   if(!exercise.trim())rowIssues.push("exercise-required");
   if(d.kind==="review")rowIssues.push("prescription-review");
   // Preserve possible side/tempo instructions; never silently convert text into structured semantics.
   if(v.state==="review")rowIssues.push("video-link-review");
   if(r.cells.some(c=>/^\s*=/.test(c)))rowIssues.push("formula-text-review");
   for(const reason of rowIssues)issues.push({row:r.row,reason});
   rows.push({sourceRow:r.row,order,exercise,prescription,notes,originalVideo:link,originalCells:r.cells.slice(),dose:d,video:v,issues:rowIssues});
  }
  if(!rows.length)return hold();
  const challenge=JSON.stringify(["bfit-five-column-v1",input]);
  const common={status:"REVIEW_REQUIRED",authority:"none",rows,issues,challenge,draft:null,writeAuthorized:false,publishAuthorized:false};
  if(approval===null)return common;
  if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true||issues.length)return hold();
  return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{source:input.source,headers:input.headers.slice(),rows},writeAuthorized:false,publishAuthorized:false};
 }catch{return hold();}
}
function fiveColumnCoachTests(){
 const url="https://www.youtube.com/watch?v=TESTVIDEO01", f=()=>({source:{tenant:"fixture-org",workbook:"fixture-book",sheet:"fixture-sheet",revision:1},headers:["Order","Exercise","Sets/Reps","Notes","YouTube Link"],rows:[{row:2,cells:["A1","Split squat","3 x 8","3-1-1; per leg",url]},{row:3,cells:["A2","Row","3×10","Use cable",""]},{row:4,cells:["B","Shooting","Make 100 shots","At comfortable range",""]}]});
 const run=fiveColumnCoachPreview;
 const cases=[
 ["five column header recognition",()=>run(f()).issues.length===0],
 ["reordered column recognition",()=>{const x=f();x.headers.reverse();x.rows.forEach(r=>r.cells.reverse());return run(x).rows[0].exercise==="Split squat"}],
 ["A1 and A2 preserved without invented superset",()=>{const r=run(f());return r.rows.map(x=>x.order).join()==="A1,A2,B"&&!Object.hasOwn(r.rows[0],"superset")}],
 ["notes exact and side basis not inferred",()=>{const r=run(f()).rows[0];return r.notes==="3-1-1; per leg"&&r.dose.sideBasis===null&&r.dose.reps===8}],
 ["explicit made shot target no attempts",()=>{const d=run(f()).rows[2].dose;return d.kind==="made-shots"&&d.target===100&&d.attempts===null}],
 ["plain shot count ambiguous",()=>{const x=f();x.rows[2].cells[2]="100 shots";return run(x).issues.some(e=>e.reason==="prescription-review")}],
 ["unknown reps held for review",()=>{const x=f();x.rows[0].cells[2]="3 x 8-12 or until fatigue";return run(x).rows[0].dose.kind==="review"}],
 ["safe external video link preserved",()=>run(f()).rows[0].video.url===url],
 ["short video URL normalized",()=>{const x=f();x.rows[0].cells[4]="https://youtu.be/TESTVIDEO01";return run(x).rows[0].video.url===url}],
 ["shorts URL normalized",()=>{const x=f();x.rows[0].cells[4]="https://www.youtube.com/shorts/TESTVIDEO01";return run(x).rows[0].video.url===url}],
 ["no link does not block",()=>run(f()).rows[1].video.state==="none"],
 ["lookalike domain held",()=>{const x=f();x.rows[0].cells[4]="https://youtube.com.evil.example/watch?v=TESTVIDEO01";return run(x).rows[0].video.url===null}],
 ["javascript link held",()=>{const x=f();x.rows[0].cells[4]="javascript:alert(1)";return run(x).issues.some(e=>e.reason==="video-link-review")}],
 ["hyperlink formula not evaluated",()=>{const x=f();x.rows[0].cells[4]='=HYPERLINK("https://youtu.be/TESTVIDEO01","Watch")';return run(x).issues.some(e=>e.reason==="formula-text-review")}],
 ["extra URL params held conservatively",()=>{const x=f();x.rows[0].cells[4]=url+"&t=30";return run(x).rows[0].video.state==="review"}],
 ["blank exercise held without dropping row",()=>{const x=f();x.rows[0].cells[1]="";const r=run(x);return r.rows.length===3&&r.issues.some(e=>e.reason==="exercise-required")}],
 ["blank row ignored but source row stable",()=>{const x=f();x.rows.splice(1,0,{row:3,cells:["","","","",""]});x.rows[2].row=4;x.rows[3].row=5;return run(x).rows[1].sourceRow===4}],
 ["duplicate header held",()=>{const x=f();x.headers[4]="Notes";return run(x).status==="HOLD"}],
 ["duplicate source row held",()=>{const x=f();x.rows[1].row=2;return run(x).status==="HOLD"}],
 ["exact confirmation draft only",()=>{const x=f(),r=run(x),d=run(x,{challenge:r.challenge,confirm:true});return d.status==="REVIEWED_DRAFT_ONLY"&&!d.publishAuthorized}],
 ["unresolved review cannot confirm",()=>{const x=f();x.rows[0].cells[2]="as tolerated";const r=run(x);return run(x,{challenge:r.challenge,confirm:true}).status==="HOLD"}],
 ["changed source invalidates confirmation",()=>{const x=f(),r=run(x);x.rows[0].cells[3]="changed";return run(x,{challenge:r.challenge,confirm:true}).status==="HOLD"}],
 ["no input mutation",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {fiveColumnCoachPreview,fiveColumnCoachTests};
