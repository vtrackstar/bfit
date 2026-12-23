import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const journal=x=>JSON.parse(x.snapshot.rows.find(([k])=>k==="bfit-fixture-video-v1")?.[1]??"null");
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["normal","abort","postcommit","foreign"]){
  const ctx=await browser.newContext({viewport:{width:320,height:844}});await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  const btn=n=>p.getByRole("button",{name:n,exact:true}),saved=()=>p.getByText("Fictional record saved on this device.",{exact:true}).waitFor(),check=n=>p.getByLabel(n,{exact:true}).check();
  await p.goto(base+"/app-assembled/app/index.html");await btn("Initialize fictional app records").click();await btn("More").click();await p.getByRole("link",{name:"Open video review preview",exact:true}).click();await btn("Reserve fictional review").waitFor();
  const initial=await read(p);t(journal(initial)===null,"opening does not create credit");
  await btn("Reserve fictional review").click();await p.getByText("Confirm movement familiarity and symptom status first.",{exact:true}).waitFor();t(same(initial,await read(p)),"missing confirmations no writes");
  await check("This is a familiar movement.");await check("No pain or uncertainty about symptoms.");
  if(scenario==="abort")await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const x=put.apply(this,args);this.transaction.abort();return x;};});
  if(scenario==="postcommit")await p.evaluate(()=>{const del=IDBObjectStore.prototype.delete;IDBObjectStore.prototype.delete=function(...args){const x=del.apply(this,args);this.transaction.abort();return x;};});
  if(scenario==="foreign")await p.evaluate(async()=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");await mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("first-5k","broad")});});
  await btn("Reserve fictional review").click();
  if(scenario==="abort"){
   await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();t(same(initial,await read(p)),"aborted write retains original");t(await btn("Acknowledge recorded action").count()===0,"no receipt no replay");
   await p.reload();await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();t(await btn("Reserve fictional review").count()===0,"draft blocks replacement");
  }else if(scenario==="foreign"){
   await p.getByRole("heading",{name:"Review on hold",exact:true}).waitFor();t(journal(await read(p))===null,"foreign safety prevents new reservation");t(await btn("Reserve fictional review").count()===0,"no unsafe reservation control");t(await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).count()===0,"preflight avoids draft");
  }else if(scenario==="postcommit"){
   await p.getByRole("heading",{name:"Review an interrupted save",exact:true}).waitFor();t(journal(await read(p)).events.length===1,"reservation committed");await p.reload();await btn("Acknowledge recorded action").click();await p.getByText("Receipt reviewed. Nothing replayed.",{exact:true}).waitFor();t(journal(await read(p)).events.length===1,"receipt no duplicate");await p.getByText("Reserved: 1",{exact:true}).waitFor();t(await p.getByText("Available: 2",{exact:true}).count()===1,"one credit reserved");
  }else{
   await saved();await p.getByText("Reserved: 1",{exact:true}).waitFor();t(journal(await read(p)).events.length===1,"reserved once");
   const clip=async()=>{await p.getByLabel("Example clip duration in seconds",{exact:true}).fill("20");await check("Confirm fictional private submission.");await p.getByRole("heading",{name:"Review 1",exact:true}).locator("..").getByLabel("No pain or uncertainty about symptoms.",{exact:true}).check();await btn("Record fictional clip").click();await saved();};
   await clip();t(journal(await read(p)).events.at(-1).args.action==="submit","clip pointer recorded");
   await btn("Switch to fictional coach").click();await btn("Request clearer clip").click();await saved();await btn("Switch to fictional client").click();await clip();
   t(await p.getByText("Available: 2",{exact:true}).count()===1,"resend does not consume credit");
   await btn("Switch to fictional coach").click();await check("I reviewed the latest fictional clip and approved feedback.");await btn("Approve fictional feedback").click();await saved();await p.getByText("Reviewed: 1",{exact:true}).waitFor();t(await p.getByText("Delivered: 0",{exact:true}).count()===1,"approval not delivery");
   await check("I checked the fictional delivery evidence.");await btn("Record uncertain fictional delivery").click();await saved();await p.getByText("Uncertain: 1",{exact:true}).waitFor();t(await btn("Record confirmed fictional delivery").count()===0,"uncertain not retried");
   await check("I reconciled the original fictional receipt.");await btn("Reconcile original delivery").click();await saved();await p.getByText("Delivered: 1",{exact:true}).waitFor();
   await btn("Switch to fictional client").click();await check("Confirm fictional follow-up submission.");await btn("Record fictional follow-up question").click();await saved();t(await btn("Record fictional follow-up question").count()===0,"allowance used");
   await btn("Switch to fictional coach").click();await check("I reviewed the fictional follow-up.");await btn("Record fictional answer").click();await saved();await p.getByText("Fictional follow-up answered.",{exact:true}).waitFor();
   const final=await read(p);t(journal(final).events.length===9,"nine lifecycle events");await p.reload();await p.getByText("Fictional follow-up answered.",{exact:true}).waitFor();t(same(final,await read(p)),"history replay on reload");
   t(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"320px no overflow");
  }
  t(await p.locator('input[type="file"]').count()===0,"no real file input");t(await p.evaluate(()=>Object.keys(localStorage).length===0),"no legacy writes");t(errors.length===0,"no page errors "+errors.join(";"));
  await ctx.close();console.log("VIDEO-UI "+engine+"/"+scenario+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"fictional video review actual UI",releaseAdmission:false}));
