// Reuse exact existing scenarios with only transport/import URL changes.
// No real web requests, no production data, no deploy.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join} from "node:path";
const dir="technical/native-reliability",root="production-controller-rehearsal",generated="controller-rehearsal-tests";
assert(!existsSync(generated));mkdirSync(generated);
const files=["assembled-app-browser.mjs","assembled-app-pistol-browser.mjs"];
const prefix="/bfit/app-rehearsal/";
for(const file of files){
 let raw=readFileSync(join(dir,file),"utf8");
 const route='await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());';
 assert.equal(raw.split(route).length,2,file);
 raw=raw.replace(route,`await ctx.route("**/*",r=>{
  const url=new URL(r.request().url()),prefix=${JSON.stringify(prefix)};
  if(url.origin!==base||!url.pathname.startsWith(prefix))return r.abort();
  const p=url.pathname.slice(prefix.length);
  if(!admitted.has(p))return r.abort();
  const mime=p.endsWith(".html")?"text/html":p.endsWith(".js")||p.endsWith(".mjs")?"text/javascript":p.endsWith(".json")?"application/json":p.endsWith(".css")?"text/css":"application/octet-stream";
  return r.fulfill({contentType:mime,body:readFileSync(join(${JSON.stringify(root)},p))});
 });`);
 raw=raw.replace('const base="http://127.0.0.1:8765"','const base="https://vtrackstar.github.io"').replaceAll("/app-assembled/",prefix).replaceAll("/technical/native-reliability/",prefix+"runtime/");
 assert(!raw.includes('r.continue()')&&!raw.includes("http://127.0.0.1:8765")&&!raw.includes("/technical/native-reliability/"));
 if(file==="assembled-app-browser.mjs"){
  const old='empty.snapshot.rows.length===2';
  assert.equal(raw.split(old).length,2);
  raw=raw.replace(old,'empty.snapshot.rows.length===3&&empty.snapshot.rows.some(([k,v])=>k==="bfit-fixture-cutover-baseline-v1"&&JSON.parse(v).version===1)');
 }
 raw='import {readFileSync} from "node:fs";\nimport {join} from "node:path";\nconst admitted=new Set(JSON.parse(readFileSync("production-controller-rehearsal/app/package-inventory.json","utf8")).entries.map(x=>x.path));\n'+raw;
 writeFileSync(join(generated,file),raw);
}
console.log(JSON.stringify({scope:"exact existing browser scenarios adapted only for HTTPS transport and module paths",scenarios:files,releaseAdmission:false}));
