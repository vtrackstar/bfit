// Research only: narrow explicitly reviewed distance-series mapping to exact pinned interpreter. Caller-supplied source and confirmation are not authenticated approval; no writes.
function reviewedSeries(input,parse){
 const hold=reason=>({status:"HOLD",reason,authority:"none",assignmentAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 if(!exact(input,["source","mapping"])||!exact(input.source,["fingerprint","part","address","line","raw","groups"])||!exact(input.mapping,["quality","confirmed"])||input.mapping.quality!=="acceleration"||input.mapping.confirmed!==true)return hold("explicit reviewed acceleration context required");
 const s=input.source;
 if(typeof s.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(s.fingerprint)||typeof s.part!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(s.part)||typeof s.address!=="string"||!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(s.address)||!Number.isSafeInteger(s.line)||s.line<1||s.line>200||typeof s.raw!=="string"||s.raw.length>1000||!Array.isArray(s.groups)||s.groups.length<2||s.groups.length>40)return hold("invalid source reference");
 if(!/^[1-9]\d{0,2}\s*x\s*[1-9]\d{0,3}\s*m(?:\s*,\s*[1-9]\d{0,2}\s*x\s*[1-9]\d{0,3}\s*m)+$/i.test(s.raw.trim()))return hold("unsupported source notation");
 const expected=[...s.raw.matchAll(/(\d+)\s*x\s*(\d+)\s*m/gi)].map(x=>({count:+x[1],distance:+x[2],unit:"m"}));
 if(s.groups.length!==expected.length||s.groups.some((g,j)=>!exact(g,["count","distance","unit"])||g.count!==expected[j].count||g.distance!==expected[j].distance||g.unit!=="m"))return hold("source dose mismatch");
 const generated="Acceleration: "+expected.map(g=>g.count+"x"+g.distance+"m").join(", ");
 const candidate=parse(generated);
 if(candidate.status!=="candidate"||candidate.kind!=="sprint-ladder"||candidate.context.quality!=="acceleration"||candidate.context.grade!==null||candidate.context.resistance!==null||candidate.actual!==null||candidate.assignmentAuthorized!==false||candidate.segments.length!==expected.length||candidate.segments.some((g,j)=>g.count!==expected[j].count||g.dose.value!==expected[j].distance||g.dose.unit!=="m")||candidate.planned.distanceM!==expected.reduce((n,g)=>n+g.count*g.distance,0))return hold("existing interpreter disagrees with reviewed source");
 return {status:"REVIEW_REQUIRED",authority:"none",source:{...s,groups:expected},generated,candidate,assignmentAuthorized:false,persistenceAuthorized:false};
}
function seriesTests(parse){
 const src={fingerprint:"a".repeat(64),part:"sheet-a",address:"D2",line:3,raw:"4x15m, 2x25m",groups:[{count:4,distance:15,unit:"m"},{count:2,distance:25,unit:"m"}]};
 const run=(source=src,mapping={quality:"acceleration",confirmed:true})=>reviewedSeries({source,mapping},parse);
 const cases=[
 ["preserves all groups",()=>run().candidate.segments.length===2],
 ["planned distance matches independent arithmetic",()=>run().candidate.planned.distanceM===110],
 ["planned repetition count",()=>run().candidate.planned.repetitions===6],
 ["unknown surface/resistance remains unknown",()=>run().candidate.context.grade===null&&run().candidate.context.resistance===null],
 ["no actuals or authority",()=>run().candidate.actual===null&&!run().assignmentAuthorized&&!run().persistenceAuthorized],
 ["no unreviewed conversion",()=>run(src,{quality:"acceleration",confirmed:false}).status==="HOLD"],
 ["unsupported session type held",()=>run(src,{quality:"tempo",confirmed:true}).status==="HOLD"],
 ["changed dose rejected",()=>run({...src,groups:[{count:4,distance:16,unit:"m"},src.groups[1]]}).status==="HOLD"],
 ["extra instruction held",()=>run({...src,raw:src.raw+" each side"}).status==="HOLD"],
 ["nested sets held instead of flattening",()=>run({...src,raw:"2x (3xFly 15m) w/ 25m Acceleration Zone"}).status==="HOLD"],
 ["circuit not converted into individual holds",()=>run({...src,raw:"4x20sec Isometric Circuit"}).status==="HOLD"],
 ["source text and coordinates retained",()=>run().source.raw===src.raw&&run().source.address===src.address&&run().source.line===3]
 ];return cases.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {reviewedSeries,seriesTests};
