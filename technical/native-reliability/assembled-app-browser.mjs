// One assembled app, actual native controllers and one shared fictional database.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html";
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const row=(e,k)=>JSON.parse(e.snapshot.rows.find(([id])=>id===k)?.[1]??"null");
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"UTC"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});await p.goto(app);
  await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  let empty=await read(p);check(empty.snapshot.revision===0&&empty.snapshot.rows.length===2,engine+" atomic empty initialization");
  check(row(empty,"bfit-first-pushup-v1").profile===null&&row(empty,"bfit-first-pullup-v1").profile===null,engine+" no automatic enrollment");
  for(const tab of ["Train","Progress","Learn","More","Today"]){await p.getByRole("button",{name:tab,exact:true}).click();await p.getByRole("heading",{name:tab,exact:true}).waitFor();}
  check(same(empty,await read(p)),engine+" shell tabs read-only");
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();
  await p.locator("#setupForm").waitFor();
  check(await p.locator('script[src="../../shared/guide-navigation.js"]').count()===1,engine+" current main navigation retained");
  await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");
  await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.locator("#checkReps").fill("2");await p.locator("#checkResult").selectOption("manageable");
  await p.getByRole("button",{name:"Record check",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.getByRole("button",{name:"Use this surface",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).waitFor();
  let e=await read(p);check(row(e,"bfit-first-pushup-v1").history.length===0&&same(row(e,"bfit-first-pushup-v1").plan.targets,[2,2]),engine+" actual native starting targets");
  await p.locator("#rep1").fill("1");await p.locator("#sessionNote").fill("Fictional app draft");
  await p.clock.runFor(900);await p.locator("#automaticDraftStatus").filter({hasText:"Unfinished entries saved."}).waitFor();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();await p.locator("#logForm").waitFor();
  check(await p.locator("#sessionNote").inputValue()==="Fictional app draft"&&await p.locator("#rep1").inputValue()==="1",engine+" draft persists across actual app navigation");
  await p.locator("#rep1").fill("2");await p.locator("#recovery").selectOption("ready");
  await p.locator('#logForm input[name="effortChoice"][value="manageable"]').check();await p.locator('#logForm input[name="logPainChoice"][value="no"]').check();
  await p.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  e=await read(p);check(row(e,"bfit-first-pushup-v1").history.length===1,engine+" one native workout");
  check(row(e,"bfit-first-pullup-v1").history.length===0,engine+" no unrelated history mutation");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("button",{name:"Progress",exact:true}).click();await p.getByRole("heading",{name:"Progress",exact:true}).waitFor();
  check(await p.getByText("1 recorded session · Native training record available",{exact:true}).count()===1,engine+" shell reflects confirmed record");
  await p.getByRole("button",{name:"Train",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Pull-Up",exact:true}).click();await p.locator("#setup").waitFor();
  check(row(await read(p),"bfit-first-pullup-v1").profile===null,engine+" pull-up setup available without enrollment");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();
  await p.getByText("You have no confirmed personal routine yet.",{exact:true}).waitFor();check(row(await read(p),"bfit-first-pistol-squat-v1")===null,engine+" Pistol shared authority empty");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open Your First 5K",exact:true}).click();
  await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();await p.locator("#intake button").click();
  await p.locator("#pre").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  check(row(await read(p),"bfit-first-5k-dev-v1").state.history.length===0,engine+" native 5K intake on same authority");
  await p.locator("#symptoms").selectOption("unsure");await p.locator("#backupReview").waitFor();
  await p.getByText("Safety concern and interrupted work recorded. Training remains stopped.",{exact:true}).waitFor();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  check(await p.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,engine+" broad hold reflected across all four guides");
  e=await read(p);check(row(e,"bfit-first-pushup-v1").history.length===1&&row(e,"bfit-first-5k-dev-v1").state.history.length===0,engine+" hold preserves unrelated history");
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
  check(await p.getByRole("button",{name:"Save session",exact:true}).count()===0,engine+" native strength cannot bypass shared hold");
  check(await p.evaluate(()=>Object.keys(localStorage).length===0),engine+" no legacy writes");
  check(errors.length===0,engine+" no page errors "+errors.join(";"));
  await ctx.close();console.log("ASSEMBLED-APP "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:51,releaseAdmission:false}));assert.equal(checks,51);
