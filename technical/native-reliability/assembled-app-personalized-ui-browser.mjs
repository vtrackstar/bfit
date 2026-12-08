// Actual assembled personalized UI, synthetic data; no direct training mutation except explicit foreign-hold fault setup.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",url=base+"/app-assembled/app/index.html";
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const journal=e=>JSON.parse(e.snapshot.rows.find(([k])=>k==="bfit-fixture-personalized-v1")?.[1]??"null");
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);let checks=0;
const t=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["normal","abort","postcommit","foreign"]){
  const ctx=await browser.newContext({viewport:{width:scenario==="normal"?320:390,height:844},timezoneId:"UTC"});await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});
  await p.addInitScript(()=>{const start=window.setInterval.bind(window),stop=window.clearInterval.bind(window),ids=new Set();window.__bfitTimerIntervals=()=>ids.size;window.setInterval=(fn,ms,...args)=>{const id=start(fn,ms,...args);if(ms===250&&fn?.name==="paintRest")ids.add(id);return id;};window.clearInterval=id=>{ids.delete(id);return stop(id);};});
  const btn=n=>p.getByRole("button",{name:n,exact:true}),saved=()=>p.getByText("Saved on this device.",{exact:true}).waitFor();
  const actual=async(unit,value)=>{await p.getByLabel("Actual "+unit,{exact:true}).fill(String(value));await p.getByLabel("Recovery",{exact:true}).selectOption("normal");await p.getByLabel("No pain or uncertainty about symptoms during this row.",{exact:true}).check();};
  await p.goto(url);await btn("Initialize fictional app records").click();await btn("Train").click();await p.getByRole("link",{name:"Open personalized training preview",exact:true}).click();await btn("Preview fictional plan").waitFor();
  const initial=await read(p);await btn("Preview fictional plan").click();await btn("Activate this fictional plan").waitFor();t(same(initial,await read(p)),engine+" "+scenario+" preview no writes");t(await p.evaluate(()=>document.activeElement?.textContent==="Plan preview"),"preview focus follows changed screen");t(await p.getByText(/Activating puts the plan on your workout screen/).count()===1,"activation explained before confirmation");
  await btn("Activate this fictional plan").click();await saved();await btn("Start workout").waitFor();
  t(journal(await read(p)).events.length===1,"single activation");t(await p.evaluate(()=>document.activeElement?.textContent==="Your workout"),"activation focus at next step");await btn("Start workout").click();await saved();
  await p.getByRole("heading",{name:"Example strength movement A",exact:true}).waitFor();
  t(await p.getByText(/Superset — alternate the paired exercises/).count()===1,"beginner grouping explanation");t(await p.getByText(/RPE 7 \(effort out of 10\)/).count()===1,"effort terminology explained");
  const open=await read(p);await p.getByLabel("Actual sets",{exact:true}).fill("1");await p.getByLabel("Recovery",{exact:true}).selectOption("normal");await btn("Save actual row").click();await p.getByText("Confirm your recovery, symptom status and actual measurements before saving.",{exact:true}).waitFor();
  t(same(open,await read(p)),"no symptom confirmation no write");
  await actual("sets",1);
  if(scenario==="abort"){
   await p.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const q=original.apply(this,args);this.transaction.abort();return q;};});
   await btn("Save actual row").click();await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();
   t(same(open,await read(p)),"aborted save exact previous authority");
   t(await btn("Acknowledge recorded action").count()===0&&await btn("Save actual row").count()===0,"unconfirmed receipt prevents replay");
   await p.reload();await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();t(await btn("Save actual row").count()===0,"pending draft survives reload");
  }else if(scenario==="foreign"){
   await p.evaluate(async()=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const q=await mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("first-5k","broad")});if(!q.ok)throw Error("foreign hold failed");});
   await btn("Save actual row").click();await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
   t(await btn("Save actual row").count()===0&&await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).count()===0,"preflight avoids stale draft");
   t(journal(await read(p)).events.length===2,"no fabricated set");
   await btn("Save incomplete workout").click();await saved();
   const last=journal(await read(p)).events.at(-1);t(last.method==="finish"&&last.args.complete===false,"foreign hold incomplete close");
  }else{
   await p.getByText("Actual training variables (optional)",{exact:true}).click();await p.getByLabel("Actual repetitions",{exact:true}).fill("7");await p.getByLabel("Actual load",{exact:true}).fill("17.5");await p.getByLabel("Actual RPE",{exact:true}).fill("8");
   if(scenario==="postcommit"){
    await p.evaluate(()=>{const original=IDBObjectStore.prototype.delete;IDBObjectStore.prototype.delete=function(...args){const r=original.apply(this,args);this.transaction.abort();return r;};});
    await btn("Save actual row").click();await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();
    t(journal(await read(p)).events.at(-1).args.variables.load.value===17.5,"record saved despite ack abort");
    await p.reload();await btn("Acknowledge recorded action").click();await p.getByText("Recorded action reviewed. No action replayed.",{exact:true}).waitFor();
    t(journal(await read(p)).events.filter(x=>x.method==="record").length===1,"receipt acknowledgement no duplicate");
    await p.getByLabel("Safety concern",{exact:true}).selectOption("pain");await btn("Stop and record safety concern").click();await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
    t(journal(await read(p)).events.at(-1).method==="report"&&await btn("Save actual row").count()===0,"actual safety stop");
  }else{
    await btn("Save actual row").click();await saved();
    const after=await read(p);t(journal(after).events.at(-1).args.variables.load.value===17.5,"actual load saved");t(await p.evaluate(()=>window.__bfitTimerIntervals()===0),"idle workout has no countdown polling");t(await p.evaluate(()=>document.activeElement?.textContent==="Example strength movement B"),"save focus at next exercise");
    await p.getByRole("heading",{name:"Example strength movement B",exact:true}).waitFor();
    t(await btn("Complete workout").count()===0,"not completed after one set");
    await btn("Start 45-second rest").click();await p.getByRole("timer",{name:"Rest countdown"}).filter({hasText:/0:4[0-5]/}).waitFor();t(await p.evaluate(()=>window.__bfitTimerIntervals()===1),"one active countdown");await btn("Start 45-second rest").click();await p.waitForFunction(()=>!document.querySelector("button:disabled"));t(await p.evaluate(()=>window.__bfitTimerIntervals()===1),"restarting does not accumulate timers");await p.clock.fastForward(46000);await p.locator("#rest-clock").filter({hasText:"Timer finished"}).waitFor();t(await p.evaluate(()=>window.__bfitTimerIntervals()===0),"finished timer releases polling");
    t((await p.locator("#rest-clock").textContent())==="Timer finished","rest countdown reports completion");t(same(after,await read(p)),"timer no workout credit: exact authority unchanged");
    await ctx.setOffline(true);await p.getByRole("heading",{name:"Delivery verification unavailable",exact:true}).waitFor();t(await btn("Save actual row").count()===0,"offline blocks new entry");t(await p.getByText(/Already confirmed work stays on this device. Unsaved entries are not recorded/).count()===1,"offline distinguishes saved and unsaved entries");t(same(after,await read(p)),"offline transition retains exact confirmed bytes");await ctx.setOffline(false);await p.getByRole("heading",{name:"Example strength movement B",exact:true}).waitFor();t(same(after,await read(p)),"reconnection does not replay work");
    await p.reload();await p.getByRole("heading",{name:"Example strength movement B",exact:true}).waitFor();
    t((await p.locator("#rest-clock").textContent())==="Timer not running"&&same(after,await read(p)),"reload resets timer preserves row");t(await p.evaluate(()=>window.__bfitTimerIntervals()===0),"reload does not restart polling");
    await actual("sets",1);await btn("Save actual row").click();await saved();
    await p.getByRole("heading",{name:"Example work interval",exact:true}).waitFor();const preTimer=await read(p);
    await btn("Start 30-second interval").click();await p.locator("#duration-clock").filter({hasText:/0:2[5-9]|0:30/}).waitFor();await btn("Stop interval timer").click();await p.waitForFunction(()=>!document.querySelector("button:disabled"));t(await p.evaluate(()=>window.__bfitTimerIntervals()===0),"manual stop releases interval");await btn("Start 30-second interval").click();await p.waitForFunction(()=>!document.querySelector("button:disabled"));await p.locator("#duration-clock").filter({hasText:/0:2[5-9]|0:30/}).waitFor();await p.clock.fastForward(31000);await p.locator("#duration-clock").filter({hasText:"Timer finished"}).waitFor();t(await p.evaluate(()=>window.__bfitTimerIntervals()===0),"interval completion releases polling");
    t((await p.locator("#duration-clock").textContent())==="Timer finished","work countdown reports completion");t(same(preTimer,await read(p)),"work timer no automatic log: exact authority unchanged");
    await actual("seconds",30);await btn("Save actual row").click();await saved();
    await p.getByRole("heading",{name:"Example recovery interval",exact:true}).waitFor();await actual("seconds",60);await btn("Save actual row").click();await saved();
    await btn("Complete workout").click();await saved();
    await p.getByText("Completed workout · 4 of 4 rows recorded",{exact:true}).waitFor();const done=await read(p);t(journal(done).events.filter(x=>x.method==="record").length===4&&journal(done).events.at(-1).args.complete===true,"complete once only");
    t(await btn("Start workout").count()===0,"no repeated completed session");await p.getByText("Review recorded measurements",{exact:true}).click();t(await p.getByText("Actual load: 17.5 kg",{exact:true}).count()===1,"history shows actual measured load");t(await p.getByText(/Original target:.*20 kg/).count()===1,"history shows original target beside actual");
    t(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"320px no horizontal overflow");
    await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();await btn("Train").click();await p.getByRole("link",{name:"Open personalized training preview",exact:true}).click();await p.getByText("Completed workout · 4 of 4 rows recorded",{exact:true}).waitFor();
    t(same(done,await read(p)),"navigation retains exact history");
    const beforeRevision=await read(p);await btn("Preview revised fictional plan").click();await btn("Activate this fictional revision").waitFor();
    t(same(beforeRevision,await read(p)),"revision preview does not mutate");
    await btn("Close plan preview").click();t(await p.evaluate(()=>document.activeElement?.textContent==="Approved plan revision"),"dismissed revision returns focus");t(same(beforeRevision,await read(p)),"declined revision leaves history");
    await btn("Preview revised fictional plan").click();await btn("Activate this fictional revision").click();await saved();
    const revised=journal(await read(p));t(revised.events.at(-1).method==="activate"&&revised.events.at(-1).delivery.reference.revision==="fixture-r2"&&same(revised.events.slice(0,-1),journal(done).events),"revision append only");
    await p.getByText("Completed workout · 4 of 4 rows recorded",{exact:true}).waitFor();await btn("Start workout").click();await saved();
    await p.getByRole("heading",{name:"Example active mobility",exact:true}).waitFor();await actual("repetitions",6);
    await p.getByText("Actual training variables (optional)",{exact:true}).click();await p.getByLabel("Actual lowering seconds",{exact:true}).fill("2");
    const beforeTempo=await read(p);await btn("Save actual row").click();await p.getByText("Enter all four tempo parts, or leave all blank.",{exact:true}).waitFor();t(same(beforeTempo,await read(p)),"incomplete tempo not written");
    for(const [name,value] of [["Actual bottom pause seconds","1"],["Actual lifting seconds","2"],["Actual top pause seconds","0"]])await p.getByLabel(name,{exact:true}).fill(value);
    await btn("Save actual row").click();await saved();t(same(journal(await read(p)).events.at(-1).args.variables.tempo,[2,1,2,0]),"four-part actual tempo");
    await p.getByRole("heading",{name:"Example sprint segment",exact:true}).waitFor();
    await p.getByLabel("Actual meters — acceleration distance",{exact:true}).fill("20");await p.getByLabel("Actual meters — sprint run in",{exact:true}).fill("10");await p.getByLabel("Recovery",{exact:true}).selectOption("normal");await p.getByLabel("No pain or uncertainty about symptoms during this row.",{exact:true}).check();await btn("Save actual row").click();await saved();
    const sprint=journal(await read(p)).events.at(-1).args.metrics;t(sprint.length===2&&sprint[0].measure==="acceleration_distance"&&sprint[1].measure==="sprint_run_in","same-unit measures separately labeled and saved");
    await p.getByRole("heading",{name:"Example loaded carry",exact:true}).waitFor();
    await p.getByLabel("Actual meters — carry distance",{exact:true}).fill("15");await p.getByLabel("Actual seconds — carry duration",{exact:true}).fill("20");await p.getByLabel("Recovery",{exact:true}).selectOption("normal");await p.getByLabel("No pain or uncertainty about symptoms during this row.",{exact:true}).check();await btn("Save actual row").click();await saved();
    await p.getByRole("heading",{name:"Example agility practice",exact:true}).waitFor();await btn("Mark row missed — no work performed").click();await saved();
    t(await btn("Complete workout").count()===0,"missed row prevents completion credit");await btn("Save incomplete workout").click();await saved();
    await p.getByText("Incomplete workout · 4 of 4 rows recorded",{exact:true}).waitFor();t(await p.getByText("Completed workout · 4 of 4 rows recorded",{exact:true}).count()===1,"old and new session history separate");
  }}
  t(await p.evaluate(()=>Object.keys(localStorage).length===0),"no legacy storage writes");t(errors.length===0,engine+" "+scenario+" no page errors "+errors.join(";"));
  await ctx.close();console.log("PERSONALIZED-UI "+engine+"/"+scenario+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"fictional personalized actual UI",releaseAdmission:false}));
