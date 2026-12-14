// Exact released guest bytes, only presentation is transformed. Loopback only.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {chromium} from "playwright";
import {athleteFirstShell,athleteFirstIndex} from "./athlete-first-shell-candidate.mjs";
const root=process.argv[2];assert(root?.includes("bfit-private-integration-"));
const inv=JSON.parse(readFileSync(join(root,"app/package-inventory.json")));
const files=new Map(inv.entries.map(e=>[e.path,readFileSync(join(root,e.path))]));
assert.equal(files.size,176);
const shell=athleteFirstShell(files.get("app/shell.mjs").toString()),index=athleteFirstIndex(files.get("app/index.html").toString());
files.set("app/shell.mjs",Buffer.from(shell));files.set("app/index.html",Buffer.from(index));
const prefix="/bfit/app/",publicOrigin="https://bfit-app.trainwithbfit.workers.dev";let origin;
const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":"application/octet-stream";
const server=createServer((req,res)=>{const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length),b=req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?files.get(p):null;if(!b){res.writeHead(404);res.end();return;}const out=/\.m?js$/.test(p)?Buffer.from(b.toString().replaceAll(publicOrigin,origin)):b;res.writeHead(200,{"Content-Type":mime(p),"Cache-Control":"no-store"});res.end(out);});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;const base=origin+prefix;
const browser=await chromium.launch(),out="artifacts/athlete-first-shell",rows=[];mkdirSync(out,{recursive:true});
try{
 for(const width of [320,390,768,1280]){
  const c=await browser.newContext({viewport:{width,height:width<400?844:900},serviceWorkers:"block"});
  await c.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await c.newPage();p.setDefaultTimeout(10000);const row={width,errors:[],checks:[]};p.on("pageerror",e=>row.errors.push(e.message));
  const nav=p.locator('nav[aria-label="App navigation"]'),screen=p.locator("#screen");
  const checkTabs=async()=>{await nav.locator("[data-athlete-secondary]").first().waitFor({state:"attached"});assert.deepEqual(await nav.locator("button:visible,a:visible").allTextContents().then(xs=>xs.map(x=>x.trim())),["Today","Train","Progress","More"]);};
  const snap=async name=>{await p.screenshot({path:out+"/"+width+"-"+name+".png"});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"overflow "+name);row.checks.push(name);};
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");try{return await m.inspectShellFixture(indexedDB);}catch{return null;}});
  try{
   await p.goto(base+"app/index.html#today");await checkTabs();await snap("today");
   // Navigation can read the authority but may not create a workout or replace records.
   const before=await read();
   await nav.getByText("More",{exact:true}).click();await screen.getByText("Learn & resources",{exact:true}).waitFor();await checkTabs();await snap("more");
   await screen.getByRole("button",{name:"Open learning resources",exact:true}).click();await screen.getByRole("link",{name:"Visit BFit Training Hub (website)",exact:true}).waitFor();await checkTabs();
   assert.equal(await screen.getByRole("link",{name:"Visit BFit Training Hub (website)",exact:true}).getAttribute("href"),"https://vtrackstar.github.io/bfit/");
   await screen.getByText("Manage educational downloads",{exact:false}).first().waitFor();await snap("learn");
   await nav.getByText("Train",{exact:true}).click();await checkTabs();await snap("train");
   await nav.getByText("Progress",{exact:true}).click();await checkTabs();await snap("progress");
   await p.goto(base+"app/index.html#learn");await screen.getByRole("link",{name:"Visit BFit Training Hub (website)",exact:true}).waitFor();await checkTabs();
   await p.goto(base+"app/index.html#personal");await checkTabs();await p.goto(base+"app/index.html#home");await checkTabs();
   assert.deepEqual(await read(),before,"read-only navigation must preserve authority projection");
   assert.deepEqual(row.errors,[]);row.status="pass";
  }catch(e){row.status="fail";row.error=e.message;await p.screenshot({path:out+"/"+width+"-failure.png"}).catch(()=>{});}
  finally{rows.push(row);console.log("BFIT_ATHLETE_FIRST_SHELL "+JSON.stringify(row));await c.close();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));writeFileSync(out+"/report.json",JSON.stringify(rows,null,2));}
console.log("BFIT_ATHLETE_FIRST_SHELL_DONE "+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==="pass").length}));if(rows.some(r=>r.status!=="pass"))process.exitCode=1;
