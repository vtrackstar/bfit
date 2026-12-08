// Pinned advanced pilot with added diagnostic observations only; no source worker or resource edits.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,rmSync} from "node:fs";
import {resolve} from "node:path";
const root=resolve(process.argv[2]||"offline-source"),pin="471427676f27ce609ffb131e1e19a5cbd5b61de3",path="technical/offline/native/advanced-native.mjs";
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),pin);
for(const [p,sha] of Object.entries({[path]:"bf773ce41cbe24411d6da55b86bc4e0e67181a1f","technical/offline/native/advanced-worker.js":"95469582f8617b39a30a18afc28bf47ef513cbf7","technical/offline/native/engine.js":"f36406ae61d259e01e2a78f6216112ca18b2f4ad"}))assert.equal(git("hash-object",p),sha);
const original=readFileSync(resolve(root,path),"utf8");
const anchor="    phase=mode+': search';";
assert.equal(original.split(anchor).length,2);
const injection=`    // Observe cache-mode behavior on the same verified source, never substitute a failed fetch.
    const observations=await page.evaluate(async expected=>{
      const rows=[];
      for(const cache of ['default','no-store','reload','no-cache','force-cache','only-if-cached']){
        try{
          const response=await fetch('catalog.json',{cache,mode:'same-origin'});
          const value=await response.json();
          rows.push({cache,ok:response.ok&&JSON.stringify(value)===expected,status:response.status});
        }catch(e){rows.push({cache,ok:false,error:String(e).slice(0,200)});}
      }
      return {controlled:!!navigator.serviceWorker.controller,online:navigator.onLine,rows};
    },JSON.stringify(reviewed));
    console.log('FETCH-MATRIX '+JSON.stringify({browser:browserName,mode,observations}));
    if(!observations.controlled)throw Error('catalog page not controlled');
`;
const generated=resolve(root,"technical/offline/native/advanced-fetch-matrix.generated.mjs");
writeFileSync(generated,original.replace(anchor,injection+anchor),{flag:"wx"});
try{
 const r=spawnSync(process.execPath,[generated],{cwd:root,encoding:"utf8",maxBuffer:12000000,timeout:600000});
 process.stdout.write(r.stdout||"");process.stderr.write(r.stderr||"");
 assert.equal(r.signal,null);
 const matrix=(r.stdout||"").split("\n").filter(x=>x.startsWith("FETCH-MATRIX ")).map(x=>JSON.parse(x.slice(13)));
 assert.equal(matrix.length,6,"Incomplete browser/mode comparison");
 const report=JSON.parse(readFileSync(resolve(root,"offline-pilot-evidence/advanced-browser-report.json"),"utf8"));
 assert.equal(report.sha,pin);
 const failures=report.results.filter(x=>!x.pass);
 assert(failures.every(x=>x.browser==="firefox"&&x.mode==="browser-offline: raw-fetch diagnostic"),"Additional baseline regressions; investigate");
 assert.equal(r.status,failures.length?1:0);
 console.log(JSON.stringify({baselinePassed:report.results.length-failures.length,baselineTotal:report.results.length,baselineFailures:failures,matrix,releaseAdmission:false},null,2));
}finally{rmSync(generated,{force:true});}
