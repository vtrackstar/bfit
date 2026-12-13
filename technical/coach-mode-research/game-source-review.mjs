// Research-only source game list review, not an authenticated source, youth release, or automatic prescription.
function gameSourceReview(input,base){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 try{
 if(!exact(input,["source","review"])||!exact(input.source,["fingerprint","start","end","text"])||typeof input.source.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.source.fingerprint)||!Number.isSafeInteger(input.source.start)||input.source.start<1||!Number.isSafeInteger(input.source.end)||typeof input.source.text!=="string"||input.source.text.length>2000||input.source.end-input.source.start!==input.source.text.length)return hold("invalid source span");
 const s=input.source,m=/^competitive games\s*\(([^()\n]+)\)$/i.exec(s.text.trim());
 if(!m)return hold("unsupported activity list");
 const labels=m[1].split(",").map(x=>x.trim());
 if(!labels.length||labels.length>30||labels.some(x=>!x||x.length>100)||new Set(labels.map(x=>x.toLowerCase())).size!==labels.length)return hold("ambiguous activity labels");
 const snapshot=JSON.stringify([s.fingerprint,s.start,s.end,s.text]);
 const proposals=labels.map((label,i)=>({id:"fixture-game-"+(i+1),label,seconds:null,instructions:null,objectives:[],sourceStart:s.start,sourceEnd:s.end}));
 const result={status:"REVIEW_REQUIRED",authority:"none",source:{...s},snapshot,proposals,orderMeaning:"unresolved-alternatives-or-sequence",schedule:null,writeAuthorized:false};
 if(input.review===null)return result;
 const r=input.review;
 if(!exact(r,["snapshot","confirmed","selected"])||r.snapshot!==snapshot||r.confirmed!==true||!Array.isArray(r.selected)||!r.selected.length||r.selected.length>labels.length)return hold("explicit activity selection required");
 const seen=new Set(),blocks=[];
 for(const x of r.selected){
  if(!exact(x,["id","seconds","instructions","objectives"])||seen.has(x.id)||!proposals.some(p=>p.id===x.id)||typeof x.instructions!=="string"||!x.instructions.trim())return hold("explicit reviewed activity instructions required");
  seen.add(x.id);blocks.push({id:x.id,kind:"activity",label:proposals.find(p=>p.id===x.id).label,seconds:x.seconds,instructions:x.instructions,objectives:x.objectives});
 }
 const plan={sessionId:"fixture-game-session",revision:1,blocks},schedule=base(plan);
 if(schedule.status!=="REVIEW_REQUIRED")return hold("scheduler rejected reviewed activities");
 return {...result,orderMeaning:"explicit-reviewed-selection",plan,schedule,individualExposure:null};
 }catch{return hold("invalid activity review")}
}
function gameSourceTests(base){
 const raw="Competitive Games (Mirror game, Cone challenge, Relay)\n",s={fingerprint:"a".repeat(64),start:1,end:1+raw.length,text:raw};
 const run=(source=s,review=null)=>gameSourceReview({source,review},base);
 const select=(id="fixture-game-1",seconds=null)=>({id,seconds,instructions:"Coach directs activity and offers alternatives.",objectives:["fixture-movement"]});
 const r={snapshot:run().snapshot,confirmed:true,selected:[select()]};
 const tests=[
 ["source lists three candidates",()=>run().proposals.length===3],
 ["no invented timing or instructions",()=>run().proposals.every(x=>x.seconds===null&&x.instructions===null)],
 ["list is not automatically ordered workout",()=>run().schedule===null&&run().orderMeaning==="unresolved-alternatives-or-sequence"],
 ["reviewed single option only",()=>run(s,r).schedule.steps.length===1],
 ["flexible game stays incomplete",()=>run(s,r).schedule.complete===false],
 ["reviewed order retained",()=>run(s,{...r,selected:[select("fixture-game-3",120),select("fixture-game-1",60)]}).schedule.steps.map(x=>x.label).join("|")==="Relay|Mirror game"],
 ["explicit duration counted",()=>run(s,{...r,selected:[select("fixture-game-1",180)]}).schedule.knownPlannedSeconds===180],
 ["unconfirmed review held",()=>run(s,{...r,confirmed:false}).status==="HOLD"],
 ["duplicate selection held",()=>run(s,{...r,selected:[select(),select()]}).status==="HOLD"],
 ["unknown selection held",()=>run(s,{...r,selected:[select("fixture-other")]}).status==="HOLD"],
 ["missing instructions held",()=>run(s,{...r,selected:[{...select(),instructions:""}]}).status==="HOLD"],
 ["source change invalidates review",()=>{const text=raw.replace("Relay","Race");return run({...s,text,end:1+text.length},r).status==="HOLD"}],
 ["nested parentheses unsupported",()=>{const text="Competitive Games (A (B), C)\n";return run({...s,text,end:1+text.length}).status==="HOLD"}],
 ["no individual exposure or authority",()=>run(s,r).individualExposure===null&&!run(s,r).writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {gameSourceReview,gameSourceTests};
