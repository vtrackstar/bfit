// Local research only. Token proposals are not executable prescriptions.
function documentDetailReview(input,weekdayDocumentReview){
 const hold=reason=>({status:"HOLD",reason,authority:"none",lines:[],assignmentAuthorized:false,writeAuthorized:false});
 const positive=(s,max)=>/^\d+(?:\.\d{1,3})?$/.test(s)&&+s>0&&+s<=max;
 function split(s){
  let depth=0,start=0,parts=[];
  for(let i=0;i<s.length;i++){
   if(s[i]==="(")depth++;
   else if(s[i]===")"){if(--depth<0)return null;}
   else if(s[i]==="/"&&depth===0){parts.push({offset:start,raw:s.slice(start,i)});start=i+1;}
  }
  if(depth)return null;
  parts.push({offset:start,raw:s.slice(start)});
  return parts;
 }
 function load(text){
  if(text===undefined)return null;
  const a=/^(\d+(?:\.\d{1,3})?)\s*(lb|kg)$/i.exec(text),p=/^(\d+(?:\.\d{1,3})?)\s*%$/.exec(text),b=/^(\d+(?:\.\d{1,3})?)\s*[x×]\s*body\s*weight$/i.exec(text);
  if(a&&positive(a[1],10000))return {kind:"mass",value:+a[1],unit:a[2].toLowerCase(),basis:null};
  if(p&&positive(p[1],200))return {kind:"percent",value:+p[1],basis:null};
  if(b&&positive(b[1],10))return {kind:"bodyweight-multiple",value:+b[1],basis:null};
  return {kind:"unresolved",text};
 }
 function fragment(raw){
  const s=raw.trim().replace(/^-\s*/,"");
  const safeName=x=>x.trim()&&!/[;@]|\b(?:circuit|ladder|rounds?|seconds?|minutes?|meters?|metres?)\b|\d\s*[x×]\s*\d/i.test(x);
  const t=/^(.+?)\s+(?:-\s*)?(\d{1,3})\s*[x×]\s*(\d{1,3})\s*(seconds?|secs?|minutes?|mins?)\b(?:\s+(.+))?$/i.exec(s);
  if(t&&safeName(t[1])&&positive(t[2],999)&&positive(t[3],999)){
   const seconds=+t[3]*(/^min/i.test(t[4])?60:1);
   if(seconds<=3600)return {kind:"sets-duration",exercise:t[1].replace(/\s*-\s*$/,""),sets:+t[2],seconds,qualifier:t[5]??null};
  }
  const m=/^(.+?)\s+(?:@\s*)?(\d{1,3})\s*[x×]\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?(?:\s*(per (?:leg|arm|side)))?(?:\s*@\s*(.+))?$/i.exec(s);
  if(m&&safeName(m[1])&&positive(m[2],999)&&positive(m[3],999)&&(!m[4]||positive(m[4],999)&&+m[4]>=+m[3]))return {kind:"sets-reps",exercise:m[1].trim().replace(/\s+-$/,""),sets:+m[2],dose:[+m[3],+(m[4]??m[3])],side:m[5]?.toLowerCase().replace(" ","-")??null,load:load(m[6])};
  const r=/^(.+?)\s+[x×]\s*(\d{1,3})(?:\s*(per (?:leg|arm|side)))?(?:\s*@\s*(.+))?$/i.exec(s);
  if(r&&safeName(r[1])&&positive(r[2],999))return {kind:"reps-without-sets",exercise:r[1],reps:+r[2],side:r[3]?.toLowerCase().replace(" ","-")??null,load:load(r[4])};
  const d=/^(.+?)\s+-\s+(\d{1,3})\s*(seconds?|secs?|minutes?|mins?)\b(?:\s+(.+))?$/i.exec(s);
  if(d&&safeName(d[1])&&positive(d[2],999)){const seconds=+d[2]*(/^min/i.test(d[3])?60:1);if(seconds<=3600)return {kind:"duration-without-sets",exercise:d[1],seconds,qualifier:d[4]??null};}
  const h=/^(.+?)\s+\((\d{1,3})\s*seconds?\s+contractions?(?:\s+(per (?:leg|arm|side)))?\)$/i.exec(s);
  if(h&&safeName(h[1])&&positive(h[2],3600))return {kind:"contraction-duration-without-count",exercise:h[1],seconds:+h[2],side:h[3]?.toLowerCase().replace(" ","-")??null};
  const dist=/^(.+?)\s+@\s+(\d+(?:\.\d{1,3})?)\s*(meters?|metres?|m)$/i.exec(s);
  if(dist&&safeName(dist[1])&&positive(dist[2],100000))return {kind:"distance-without-count",exercise:dist[1],metres:+dist[2],distanceBasis:null};
  return {kind:"unresolved"};
 }
 try{
  const doc=weekdayDocumentReview(input);
  if(doc.status!=="REVIEW_REQUIRED")return hold("source table review held");
  const lines=[];let material=0,recognized=0,fragmentCount=0,recognizedFragments=0;
  for(const c of doc.cells.filter(x=>x.context==="training-detail")){
   let context=null;
   for(let i=0;i<c.lines.length;i++){
    const l=c.lines[i],body=l.raw.replace(/(?:\r\n|\r|\n)$/,"");
    const location={row:c.row,column:c.column,line:i+1,offset:l.offset,start:c.sourceSpan[0]+l.offset,end:c.sourceSpan[0]+l.offset+body.length};
    const record={location,weekdays:c.weekdays,raw:l.raw,context,kind:"blank",fragments:[],reasons:[]};
    if(!l.material){lines.push(record);continue;}
    material++;const s=body.trim();
    // Narrow heading shape only. No inference about termination of a group.
    if(/^(?:[a-z][a-z -]{0,80}\s+)?(?:circuit|ladder)\s*(?:[-:]?\s*|\(\d+ rounds?[^()]*\)|-\s*\d+ rounds?[^()]*)$/i.test(s)){
     context={line:i+1,raw:body};record.context=context;record.kind="group-heading";record.reasons.push("GROUP_SCOPE_AND_COUNT_REVIEW");
    }else if(/\b(?:circuit|ladder)\b/i.test(s)){
     record.kind="compound-group";record.reasons.push("NESTED_GROUP_REVIEW");
    }else{
     const parts=split(body);
     if(!parts){record.kind="unresolved";record.reasons.push("UNBALANCED_GROUPING");}
     else{
      record.fragments=parts.map(p=>({...p,proposal:fragment(p.raw)}));
      const known=record.fragments.filter(p=>p.proposal.kind!=="unresolved").length;
      fragmentCount+=parts.length;recognizedFragments+=known;if(known)recognized++;
      record.kind=parts.length>1?"paired-line":record.fragments[0].proposal.kind;
      if(parts.length>1)record.reasons.push("PAIRING_ORDER_AND_ROUNDS_REVIEW");
      if(known<parts.length)record.reasons.push("UNSUPPORTED_FRAGMENT");
      if(record.fragments.some(p=>p.proposal.load?.kind==="unresolved"))record.reasons.push("AMBIGUOUS_LOAD_TEXT");
      if(record.fragments.some(p=>p.proposal.load&&p.proposal.load.kind!=="unresolved"))record.reasons.push("LOAD_BASIS_REVIEW");
      if(record.fragments.some(p=>["sets-reps","reps-without-sets"].includes(p.proposal.kind)&&p.proposal.side===null))record.reasons.push("SIDE_BASIS_REVIEW");
      if(record.fragments.some(p=>["reps-without-sets","duration-without-sets","contraction-duration-without-count","distance-without-count"].includes(p.proposal.kind)))record.reasons.push("DOSE_SCOPE_REVIEW");
      if(record.fragments.some(p=>p.proposal.kind==="distance-without-count"))record.reasons.push("DISTANCE_BASIS_REVIEW");
      if(record.fragments.some(p=>p.proposal.kind==="contraction-duration-without-count"))record.reasons.push("CONTRACTION_COUNT_AND_REST_REVIEW");
      if(record.fragments.some(p=>p.proposal.kind==="sets-duration"))record.reasons.push("DURATION_EXECUTION_TYPE_REVIEW");
      if(context)record.reasons.push("PRECEDING_GROUP_SCOPE_REVIEW");
     }
    }
    if(c.weekdays.length>1)record.reasons.push("SHARED_WEEKDAY_SCOPE_REVIEW");
    record.reasons.push("COACH_CONFIRMATION_REQUIRED");lines.push(record);
   }
  }
  return {status:"REVIEW_REQUIRED",authority:"none",lines,counts:{material,recognized,fragmentCount,recognizedFragments},prescriptions:[],assignmentAuthorized:false,writeAuthorized:false,actualHistoryChanged:false};
 }catch{return hold("invalid detail review");}
}
function documentDetailTests(weekdayDocumentReview){
 const fixture=(body,header="Monday")=>({table:{number:1,rows:2,columns:2,cells:["D",header,"",body].map((text,i)=>({row:Math.floor(i/2)+1,column:i%2+1,text,start:i*2000,end:i*2000+text.length}))},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:header.toLowerCase().split("/"),reviewed:true}],rowRoles:[{row:2,role:"training-detail",reviewed:true}]});
 const run=(body,header)=>documentDetailReview(fixture(body,header),weekdayDocumentReview);
 const p=s=>run(s).lines[0].fragments[0].proposal;
 const cases=[
 ["simple dose",()=>p("Squat 3x5").dose.join()==="5,5"],
 ["explicit dose range",()=>p("Squat 3x5-8").dose.join()==="5,8"],
 ["explicit side retained",()=>p("Split squat 3x6 per leg").side==="per-leg"],
 ["unknown side not defaulted",()=>p("Squat 3x5").side===null],
 ["percent denominator unknown",()=>p("Squat 3x5 @ 80%").load.basis===null],
 ["mass basis unknown",()=>p("Press 3x6 @ 20kg").load.kind==="mass"&&p("Press 3x6 @ 20kg").load.basis===null],
 ["bodyweight multiple distinct",()=>p("Squat 3x5 @ 2xBodyweight").load.kind==="bodyweight-multiple"],
 ["ambiguous load retained",()=>p("Squat 3x5 @ 100?").load.kind==="unresolved"],
 ["slash inside parentheses",()=>run("Row (band/TRX) 3x5").lines[0].kind==="sets-reps"],
 ["paired movements not flattened",()=>{const x=run("Squat 3x5 / Press 2x8");return x.lines[0].kind==="paired-line"&&x.lines[0].fragments.length===2&&x.prescriptions.length===0}],
 ["group context not implicitly ended",()=>run("Weight room circuit - 3 rounds\nRow x8\nPress 3x5").lines[2].reasons.includes("PRECEDING_GROUP_SCOPE_REVIEW")],
 ["nested ladder held",()=>run("2x ladder circuit (5x hops)").lines[0].kind==="compound-group"],
 ["timed dose distinct",()=>p("Jump rope - 3x1 minute easy").kind==="sets-duration"&&p("Jump rope - 3x1 minute easy").seconds===60],
 ["single duration no invented sets",()=>p("Rope - 5 minute freestyle").kind==="duration-without-sets"],
 ["reps without sets not inferred",()=>p("Row x8").kind==="reps-without-sets"],
 ["shared weekdays held",()=>run("Squat 3x5","Wednesday/Saturday").lines[0].reasons.includes("SHARED_WEEKDAY_SCOPE_REVIEW")],
 ["exact line reconstruction and offsets",()=>{const s=" Row 3x5\r\n\nPress 2x8 ",x=run(s);return x.lines.map(l=>l.raw).join("")===s&&x.lines[2].location.offset===s.indexOf("Press")}],
 ["unbalanced parentheses held",()=>run("Row (band 3x5").lines[0].kind==="unresolved"],
 ["compound plus exercise retained",()=>p("Pushup+Row 3x5").exercise==="Pushup+Row"],
 ["all material requires review",()=>run("Squat 3x5").lines[0].reasons.includes("COACH_CONFIRMATION_REQUIRED")],
 ["bare circuit heading retained as context",()=>run("Circuit (3 rounds at every station)\nRow x8").lines[1].reasons.includes("PRECEDING_GROUP_SCOPE_REVIEW")],
 ["contraction duration has no count",()=>{const x=p("Wall sit (5 second contractions per leg)");return x.kind==="contraction-duration-without-count"&&x.seconds===5&&x.side==="per-leg"&&!Object.hasOwn(x,"sets")}],
 ["distance basis remains unknown",()=>{const x=p("Multi-directional hops (forward, backward) @ 10 meters");return x.kind==="distance-without-count"&&x.metres===10&&x.distanceBasis===null}],
 ["separating dash not part of suggested exercise",()=>p("Power snatch - 6x2 per arm @ 60lb").exercise==="Power snatch"],
 ["no authority",()=>{const x=run("Squat 3x5");return !x.assignmentAuthorized&&!x.writeAuthorized&&!x.actualHistoryChanged&&!x.prescriptions.length}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {documentDetailReview,documentDetailTests};
