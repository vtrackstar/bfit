// Real PDF bytes from exact qualified private book overlay, no live app mutation.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {chromium} from "playwright";
import {athleteFirstShell,athleteFirstIndex} from "./athlete-first-shell-candidate.mjs";
import {readQualifiedBookOverlay,withPrivateReadingEditions} from "./athlete-first-book-resources.mjs";
const root=process.argv[2];assert(root?.includes("bfit-private-integration-"));
const overlay=process.env.BFIT_BOOK_OVERLAY;assert(overlay);
const {books,files:pdfs}=readQualifiedBookOverlay(overlay);
const inventory=JSON.parse(readFileSync(join(root,"app/package-inventory.json")));
const files=new Map(inventory.entries.map(e=>[e.path,readFileSync(join(root,e.path))]));
assert.equal(files.size,176);
files.set("app/shell.mjs",Buffer.from(withPrivateReadingEditions(athleteFirstShell(files.get("app/shell.mjs").toString()),books)));
files.set("app/index.html",Buffer.from(athleteFirstIndex(files.get("app/index.html").toString())));
for(const [p,b] of pdfs){assert(!files.has(p));files.set(p,b);}
const prefix="/bfit/app/",publicOrigin="https://bfit-app.trainwithbfit.workers.dev";let origin;
const mime=p=>p.endsWith(".pdf")?"application/pdf":p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":"application/octet-stream";
const server=createServer((req,res)=>{const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length),b=req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?files.get(p):null;if(!b){res.writeHead(404);res.end();return;}const out=/\.m?js$/.test(p)?Buffer.from(b.toString().replaceAll(publicOrigin,origin)):b;res.writeHead(200,{"Content-Type":mime(p),"Content-Length":out.length,"Cache-Control":"no-store"});res.end(out);});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;const base=origin+prefix;
const browser=await chromium.launch(),out="artifacts/athlete-first-books",rows=[];mkdirSync(out,{recursive:true});
try{
 for(const width of [320,390,768,1280]){
 const c=await browser.newContext({viewport:{width,height:width<400?844:900},serviceWorkers:"block",acceptDownloads:true});
 await c.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await c.newPage();p.setDefaultTimeout(10000);const row={width,checks:[],errors:[]};p.on("pageerror",e=>row.errors.push(e.message));
 const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
 try{
 await p.goto(base+"app/index.html#more");await p.getByRole("button",{name:"Open learning resources",exact:true}).click();await p.getByRole("heading",{name:"Downloadable books",exact:true}).waitFor();
 assert.equal((await read()).status,"missing");
 for(const book of books){
  const link=p.getByRole("link",{name:"Download "+book.title+" (PDF)",exact:true});assert(await link.isVisible());assert.equal(await link.getAttribute("download"),book.filename);assert.equal(await link.getAttribute("href"),book.href);
  const [download]=await Promise.all([p.waitForEvent("download"),link.click()]);const b=readFileSync(await download.path());assert.equal(b.length,book.bytes);assert.equal(createHash("sha256").update(b).digest("hex"),book.sha256);assert.equal(download.suggestedFilename(),book.filename);row.checks.push(book.key);
 }
 assert(await p.getByText("Manage educational downloads",{exact:false}).first().isVisible());
 assert.equal((await read()).status,"missing");assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:out+"/"+width+"-books.png"});assert.deepEqual(row.errors,[]);row.status="pass";
 }catch(e){row.status="fail";row.error=e.message;await p.screenshot({path:out+"/"+width+"-failure.png"}).catch(()=>{});}
 finally{rows.push(row);console.log("BFIT_APP_BOOKS "+JSON.stringify(row));await c.close();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));writeFileSync(out+"/report.json",JSON.stringify(rows,null,2));}
console.log("BFIT_APP_BOOKS_DONE "+JSON.stringify({checks:rows.length,passed:rows.filter(r=>r.status==="pass").length}));if(rows.some(r=>r.status!=="pass"))process.exitCode=1;
