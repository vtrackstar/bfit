// Research-only source column review; source fingerprint is supplied by caller, not authenticated. No automatic source approval or writes.
function sourceCircuitReview(input,compile){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const duration=x=>x===null||integer(x,0,3600);
 try{
 if(!exact(input,["source","review"])||!exact(input.source,["fingerprint","column","header","timing","stations"])||typeof input.source.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.source.fingerprint)||!integer(input.source.column,1,100)||!Array.isArray(input.source.timing)||input.source.timing.length>50||!Array.isArray(input.source.stations)||!input.source.stations.length||input.source.stations.length>100)return hold("bounded selected table column required");
 const src=input.source, snapshot=JSON.stringify([src.fingerprint,src.column,[src.header.start,src.header.end,src.header.text],src.timing.map(x=>[x.start,x.end,x.text]),src.stations.map(x=>[x.start,x.end,x.text])]), all=[src.header,...src.timing,...src.stations],ranges=[];
 for(const x of all){
  if(!exact(x,["start","end","text"])||!integer(x.start,1,10000000)||!integer(x.end,x.start+1,10000001)||typeof x.text!=="string"||x.text.length>2000||x.end-x.start!==x.text.length)return hold("invalid source span");
  ranges.push([x.start,x.end]);
 }
 ranges.sort((a,b)=>a[0]-b[0]);if(ranges.some((a,i)=>i>0&&a[0]<ranges[i-1][1]))return hold("overlapping source spans");
 const header=/^day\s+(\d+)\s*-\s*(.+)$/i.exec(src.header.text.trim());
 if(!header||+header[1]!==src.column)return hold("header mismatch");
 const stations=[];
 for(const [i,s] of src.stations.entries()){
  const m=/^\s*(\d+)\.\s*(.+?)\s*$/.exec(s.text);
  if(!m||+m[1]!==i+1||!m[2]||m[2].length>500)return hold("station order or text unsupported");
  stations.push({id:"fixture-station-"+(i+1),label:m[2],objectives:[]});
 }
 let sets=null,laps=null,work=null,rest=null,pairs=null,lapBasis=null,breakSeconds=null,breakBasis=null,reverseLap=null;
 const unknown=[];
 const once=(v,n)=>{if(v!==null)throw Error("duplicate timing declaration");return n;};
 for(const s of src.timing){
  const t=s.text.trim();if(!t)continue;let m;
  if(m=/^(\d+)\s+sets?(?: of work)? per station$/i.exec(t))sets=once(sets,+m[1]);
  else if(m=/^(\d+)\s+laps? around (?:the )?room$/i.exec(t)){laps=once(laps,+m[1]);lapBasis="room";}
  else if(m=/^(\d+)\s+laps? per circuit$/i.exec(t)){laps=once(laps,+m[1]);lapBasis="circuit";}
  else if(m=/^(\d+)\s+seconds? of work(?: per set)?$/i.exec(t))work=once(work,+m[1]);
  else if(m=/^(\d+)\s+seconds? of rest$/i.exec(t))rest=once(rest,+m[1]);
  else if(m=/^(\d+)\s+(seconds?|minutes?) rest between (laps|circuits|\d+ laps)$/i.exec(t)){
   breakSeconds=once(breakSeconds,+m[1]*(/^min/i.test(m[2])?60:1));breakBasis=m[3].toLowerCase();
  }else if(m=/^timing:\s*(\d+\/\d+(?:\s*,\s*\d+\/\d+)*)(?:\s*\((\d+)(?:st|nd|rd|th) lap reversed\))?$/i.exec(t)){
   pairs=once(pairs,m[1].split(",").map(x=>{const [work,rest]=x.trim().split("/").map(Number);return {work,rest};}));reverseLap=m[2]?+m[2]:null;
  }else unknown.push({start:s.start,end:s.end,text:s.text});
 }
 if(!integer(sets,1,30)||!integer(laps,1,20)||pairs!==null&&(work!==null||rest!==null||pairs.length!==sets)||pairs===null&&(!integer(work,1,3600)||!duration(rest))||reverseLap!==null&&!integer(reverseLap,1,laps)||!duration(breakSeconds))return hold("unsupported or contradictory source timing");
 const timing=pairs??Array.from({length:sets},()=>({work,rest}));
 if(timing.some(t=>!integer(t.work,1,3600)||!duration(t.rest)))return hold("timing bounds");
 const proposal={column:src.column,label:header[2],stationCount:stations.length,setsPerStation:sets,laps,lapBasis,timing,breakSeconds,breakBasis,reverseLap,unknown};
 const decisions=["terminal-set-rest","station-transition"];
 if(laps>1&&breakBasis===null)decisions.push("lap-break-unspecified");
 if(rest===null&&pairs===null)decisions.push("set-rest-unspecified");
 if(reverseLap!==null)decisions.push("reversal-scope");
 if(lapBasis==="circuit"||breakBasis==="circuits")decisions.push("total-circuit-count");
 if(breakBasis!==null&&/^\d+ laps$/.test(breakBasis))decisions.push("break-frequency");
 if(unknown.length)decisions.push("unmapped-source-lines");
 const result={status:"REVIEW_REQUIRED",authority:"none",proposal,source:{fingerprint:src.fingerprint,column:src.column,header:{...src.header},timing:src.timing.map(x=>({...x})),stations:src.stations.map(x=>({...x}))},decisions,snapshot,schedule:null,writeAuthorized:false};
 if(input.review===null)return result;
 const r=input.review;
 if(!exact(r,["fingerprint","column","snapshot","confirmed","restPlacement","stationRestSeconds","lapRestSeconds","reverseTimingLaps","reverseStationLaps"])||r.fingerprint!==src.fingerprint||r.column!==src.column||r.snapshot!==snapshot||r.confirmed!==true||!["between-sets","after-each-set","none"].includes(r.restPlacement)||!duration(r.stationRestSeconds)||!duration(r.lapRestSeconds)||!Array.isArray(r.reverseTimingLaps)||!Array.isArray(r.reverseStationLaps))return hold("explicit matching review required");
 // Narrow scheduler cannot represent periodic breaks or multiple circuits. Never flatten these.
 if(unknown.length||lapBasis==="circuit"||breakBasis==="circuits"||breakBasis!==null&&/^\d+ laps$/.test(breakBasis))return {...result,reason:"unsupported source structure preserved"};
 if(breakBasis==="laps"&&r.lapRestSeconds!==breakSeconds)return hold("review contradicts explicit lap break");
 if(reverseLap===null&&(r.reverseTimingLaps.length||r.reverseStationLaps.length)||reverseLap!==null&&(![...r.reverseTimingLaps,...r.reverseStationLaps].includes(reverseLap)||[...r.reverseTimingLaps,...r.reverseStationLaps].some(n=>n!==reverseLap)))return hold("review contradicts source reversal");
 const block={id:"fixture-imported-circuit",kind:"circuit",label:header[2],stations,laps,setsPerStation:sets,timing,reverseTimingLaps:r.reverseTimingLaps,reverseStationLaps:r.reverseStationLaps,restPlacement:r.restPlacement,lapRestSeconds:r.lapRestSeconds,stationRestSeconds:r.stationRestSeconds};
 const schedule=compile({sessionId:"fixture-import-session",revision:1,blocks:[block]});
 if(schedule.status!=="REVIEW_REQUIRED")return hold("scheduler rejected reviewed source");
 return {...result,reviewedChoices:{...r},schedule,decisions:[...(r.stationRestSeconds===null&&stations.length>1?["station-transition-duration-unknown"]:[]),...(laps>1&&r.lapRestSeconds===null?["lap-break-duration-unknown"]:[]),...(timing.some(t=>t.rest===null)&&r.restPlacement!=="none"?["set-rest-duration-unknown"]:[])],individualExposure:null};
 }catch{return hold("invalid source review")}
}
function sourceCircuitTests(compile){
 const mk=(timing=["3 sets of work per station","2 laps around room","Timing: 20/10, 25/10, 30/10 (2nd lap reversed)","45 second rest between laps"],stationTexts=["1. Station A","2. Station B"])=>{
 let pos=1;const span=t=>{const text=t+"\n",x={start:pos,end:pos+text.length,text};pos=x.end+1;return x;};
 return {fingerprint:"a".repeat(64),column:1,header:span("Day 1 - cardio"),timing:timing.map(span),stations:stationTexts.map(span)};
 };
 const src=mk(),r={fingerprint:src.fingerprint,column:1,snapshot:sourceCircuitReview({source:src,review:null},compile).snapshot,confirmed:true,restPlacement:"between-sets",stationRestSeconds:0,lapRestSeconds:45,reverseTimingLaps:[2],reverseStationLaps:[]};
 const run=(source=src,review=null)=>sourceCircuitReview({source,review:review&&source!==src?{...review,snapshot:sourceCircuitReview({source,review:null},compile).snapshot}:review},compile);
 const tests=[
 ["unreviewed source produces no schedule",()=>run().schedule===null],
 ["source spans retained",()=>run().source.timing[2].text===src.timing[2].text],
 ["station count exact",()=>run().proposal.stationCount===2],
 ["explicit variable timing",()=>run().proposal.timing[2].work===30],
 ["reversal needs choice",()=>run().decisions.includes("reversal-scope")],
 ["reviewed schedule compiles",()=>run(src,r).schedule.knownPlannedSeconds===425],
 ["reversal preserved in actual schedule",()=>run(src,r).schedule.steps.filter(x=>x.kind==="work")[6].plannedSeconds===30],
 ["terminal rest choice changes total",()=>run(src,{...r,restPlacement:"after-each-set"}).schedule.knownPlannedSeconds===465],
 ["missing confirmation held",()=>run(src,{...r,confirmed:false}).status==="HOLD"],
 ["fingerprint mismatch held",()=>run(src,{...r,fingerprint:"b".repeat(64)}).status==="HOLD"],
 ["column mismatch held",()=>run(src,{...r,column:2}).status==="HOLD"],
 ["explicit lap break cannot be overwritten",()=>run(src,{...r,lapRestSeconds:0}).status==="HOLD"],
 ["unresolved reversal rejected",()=>run(src,{...r,reverseTimingLaps:[]}).status==="HOLD"],
 ["periodic break retained not flattened",()=>{const s=mk(["1 set per station","4 laps around room","35 seconds of work","25 seconds of rest","1 minute rest between 2 laps"]);const x=run(s,{...r,reverseTimingLaps:[]});return x.schedule===null&&x.decisions.includes("break-frequency")}],
 ["per circuit count remains unresolved",()=>{const s=mk(["1 set per station","2 laps per circuit","40 seconds of work","15 seconds of rest","1 minute rest between circuits"]);return run(s).decisions.includes("total-circuit-count")&&run(s,{...r,reverseTimingLaps:[]}).schedule===null}],
 ["unknown source line held for review",()=>{const s=mk([...src.timing.map(x=>x.text.trim()),"Switch partners halfway"]);return run(s,r).schedule===null}],
 ["unknown lap break not zero",()=>{const s=mk(["1 set per station","2 laps around room","40 seconds of work","20 seconds of rest"]);const x=run(s,{...r,lapRestSeconds:null,reverseTimingLaps:[]});return x.schedule.complete===false}],
 ["station order mismatch held",()=>run(mk(undefined,["2. A","1. B"])).status==="HOLD"],
 ["duplicate source ranges held",()=>run({...src,stations:[src.stations[0],src.stations[0]]}).status==="HOLD"],
 ["duplicate timing declaration held",()=>run(mk([...src.timing.map(x=>x.text.trim()),"3 sets per station"])).status==="HOLD"],
 ["not silently dropping mixed timing",()=>run(mk([...src.timing.map(x=>x.text.trim()),"20 seconds of work"])).status==="HOLD"],
 ["changed source with old review rejected",()=>{const s=mk(undefined,["1. Station X","2. Station B"]);return sourceCircuitReview({source:s,review:r},compile).status==="HOLD"}],
 ["unknown transition remains explicit decision",()=>run(src,{...r,stationRestSeconds:null}).decisions.includes("station-transition-duration-unknown")],
 ["unknown lap break remains explicit decision",()=>{const s=mk(["1 set per station","2 laps around room","40 seconds of work","20 seconds of rest"]);return run(s,{...r,lapRestSeconds:null,reverseTimingLaps:[]}).decisions.includes("lap-break-duration-unknown")}],
 ["snapshot key order invariant for span records",()=>{const s={...src,header:{text:src.header.text,end:src.header.end,start:src.header.start}};return sourceCircuitReview({source:s,review:r},compile).schedule!==null}],
 ["no measured exposure or write authority",()=>run(src,r).individualExposure===null&&!run(src,r).writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {sourceCircuitReview,sourceCircuitTests};
