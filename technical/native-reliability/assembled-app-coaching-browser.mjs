import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const journal=x=>JSON.parse(x.snapshot.rows.find(([k])=>k==="bfit-fixture-coaching-v1")?.[1]??"null");
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["normal","abort","postcommit","foreign"]){
  const ctx=await browser.newContext({viewport:{width:320,height:844}});await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  const btn=n=>p.getByRole("button",{name:n,exact:true}),saved=()=>p.getByText("Fictional coaching record saved.",{exact:true}).waitFor(),check=n=>p.getByLabel(n,{exact:true}).check();
  await p.goto(base+"/app-assembled/app/index.html");await btn("Initialize fictional app records").click();await btn("More").click();await p.getByRole("link",{name:"Open individual coaching preview",exact:true}).click();await btn("Preview selected check-in fields").waitFor();
  const initial=await read(p);t(journal(initial)===null,"opening no writes");
  await check("Recorded sessions");await check("Planned sessions");await btn("Preview selected check-in fields").click();await btn("Record fictional check-in").waitFor();
  t(same(initial,await read(p)),"preview no writes");t(await p.getByText("Planned sessions: Not recorded",{exact:true}).count()===1,"unknown metric visible");t(await p.getByText(/Recipient: your assigned fictional coach/).count()===1,"preview recipient disclosed");t(await p.evaluate(()=>document.activeElement?.id==="checkin-preview"),"preview receives focus");
  await btn("Record fictional check-in").click();await p.getByText("Confirm the exact sharing preview.",{exact:true}).waitFor();t(same(initial,await read(p)),"no consent no writes");
  await check("I approve these exact fictional fields for my coach.");
  if(scenario==="abort")await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const x=put.apply(this,args);this.transaction.abort();return x;};});
  if(scenario==="postcommit")await p.evaluate(()=>{const del=IDBObjectStore.prototype.delete;IDBObjectStore.prototype.delete=function(...args){const x=del.apply(this,args);this.transaction.abort();return x;};});
  if(scenario==="foreign")await p.evaluate(async()=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");await mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("first-5k","broad")});});
  await btn("Record fictional check-in").click();
  if(scenario==="abort"){
   await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();t(same(initial,await read(p)),"abort retains prior");await p.reload();await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();t(await btn("Acknowledge recorded action").count()===0&&await btn("Record fictional check-in").count()===0,"no replay");
  }else if(scenario==="postcommit"){
   await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();t(journal(await read(p)).events.length===1,"saved despite ack loss");await p.reload();await btn("Acknowledge recorded action").click();await p.getByText("Receipt reviewed. Nothing replayed.",{exact:true}).waitFor();t(journal(await read(p)).events.length===1,"no duplicate");
  }else if(scenario==="foreign"){
   await p.getByRole("heading",{name:"Coaching on hold",exact:true}).waitFor();t(journal(await read(p))===null,"no unsafe request");t(await btn("Record fictional check-in").count()===0&&await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).count()===0,"preflight no stale draft");
  }else{
   await saved();t(await p.evaluate(()=>document.activeElement?.textContent==="Weekly check-in 1"),"record confirmation focus");const j=journal(await read(p));t(same(j.events[0].args.data.sharing.preview.fields,{"session-count":2,"planned-session-count":null}),"only consented fields");
   t(await btn("Preview selected check-in fields").count()===0,"weekly allowance used");
   const clip=p.getByRole("heading",{name:"Included video review",exact:true}).locator("..");await clip.getByLabel("Confirm fictional request.",{exact:true}).check();await btn("Request included fictional review").click();await saved();
   t(!(await read(p)).snapshot.rows.some(([k])=>k==="bfit-fixture-video-v1"),"included review no purchased credit");
   await p.getByLabel("Requested consultation minutes",{exact:true}).fill("21");await btn("Request fictional consultation").click();await p.getByText("Enter a duration within the accepted example limit.",{exact:true}).waitFor();t(journal(await read(p)).events.length===2,"invalid duration no write");
   await p.getByLabel("Requested consultation minutes",{exact:true}).fill("20");await btn("Request fictional consultation").click();await saved();await btn("Switch to fictional coach").click();await p.getByText("Remaining capacity: Unknown",{exact:true}).waitFor();t(await p.getByText("Open obligations: 3",{exact:true}).count()===1,"queue includes three requests");
   await check("I reviewed the exact fictional check-in.");await check("Include separately approved fictional plan revision.");await btn("Approve fictional check-in feedback").click();await saved();await p.getByText("Example revision reviewed; not activated.",{exact:true}).waitFor();
   t(!(await read(p)).snapshot.rows.some(([k])=>k==="bfit-fixture-personalized-v1"),"revision approval no activation");
   await check("I checked the fictional delivery evidence.");await btn("Record uncertain check-in delivery").click();await saved();t(await btn("Record confirmed check-in delivery").count()===0,"no repeat uncertain delivery");
   await check("I reconciled the original fictional receipt.");await btn("Reconcile check-in delivery").click();await saved();await p.getByText("Open obligations: 2",{exact:true}).waitFor();
   const done=await read(p);t(journal(done).events.length===6,"only six confirmed transitions");await p.reload();await p.getByText("Status: delivered",{exact:true}).waitFor();t(same(done,await read(p)),"reload exact state");
   const included=p.getByRole("heading",{name:"Included video review 2",exact:true}).locator("..");
   await included.getByLabel("This is a familiar movement.",{exact:true}).check();await included.getByLabel("No pain or uncertainty about symptoms.",{exact:true}).check();await btn("Prepare included review").click();await saved();
   const submitIncluded=async()=>{await p.getByLabel("Example included clip seconds",{exact:true}).fill("20");await check("Confirm fictional private clip submission.");await included.getByLabel("No pain or uncertainty about symptoms.",{exact:true}).check();await btn("Record included fictional clip").click();await saved();};
   await submitIncluded();await btn("Switch to fictional coach").click();await btn("Request clearer included clip").click();await saved();await btn("Switch to fictional client").click();await submitIncluded();
   t(await p.getByText("Included video review: 1 available · 1 used",{exact:true}).count()===1,"same included allowance after resend");
   await btn("Switch to fictional coach").click();await check("I reviewed the latest fictional included clip.");await btn("Approve included feedback").click();await saved();
   await check("I checked the fictional included delivery evidence.");await btn("Record uncertain included delivery").click();await saved();
   t(await btn("Record confirmed included delivery").count()===0,"no resend");
   await check("I reconciled the original included receipt.");await btn("Reconcile included delivery").click();await saved();await p.getByText("Open obligations: 1",{exact:true}).waitFor();
   await btn("Switch to fictional client").click();await check("Confirm fictional included follow-up.");await btn("Record included follow-up").click();await saved();
   await btn("Switch to fictional coach").click();await p.getByText("Open obligations: 2",{exact:true}).waitFor();
   await check("I reviewed the included follow-up.");await btn("Record included answer").click();await saved();await p.getByText("Open obligations: 1",{exact:true}).waitFor();
   t(await p.getByText("Included follow-up answered.",{exact:true}).count()===1,"included answered");
   const completed=await read(p);t(!completed.snapshot.rows.some(([k])=>k==="bfit-fixture-video-v1"),"no purchased credit or ledger touched");
   t(journal(completed).events.length===15,"nine included transitions, one obligation");
   const call=p.getByRole("heading",{name:"Consultation 3",exact:true}).locator("..");
   await call.getByLabel("I reviewed this fictional consultation request.",{exact:true}).check();await btn("Approve fictional consultation response").click();await saved();
   await call.getByLabel("I checked the fictional delivery evidence.",{exact:true}).check();await btn("Record confirmed consultation response delivery").click();await saved();
   t(await p.getByText("Open obligations: 1",{exact:true}).count()===1,"response never closes consultation obligation");
   t(await p.getByText("Response status only; no appointment booked or completed.",{exact:true}).count()===1,"appointment completion not implied");
   t(await p.getByText("Needs review: 1",{exact:true}).count()===1,"unverified consultation prioritized");
   const beforeOffline=await read(p);await ctx.setOffline(true);await p.getByRole("heading",{name:"Coaching on hold",exact:true}).waitFor();t(await p.getByText(/Reconnect before recording or reconciling/).count()===1,"offline explanation");t(same(beforeOffline,await read(p)),"offline no writes");await ctx.setOffline(false);await p.getByRole("heading",{name:"Coaching on hold",exact:true}).waitFor({state:"detached"});t(same(beforeOffline,await read(p)),"reconnect no replay");
   t(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"320px viewport");
  }
  t(errors.length===0,"no page errors "+errors.join(";"));t(await p.evaluate(()=>Object.keys(localStorage).length===0),"no legacy writes");
  await ctx.close();console.log("COACHING-UI "+engine+"/"+scenario+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"fictional coaching actual UI",releaseAdmission:false}));
