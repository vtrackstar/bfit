// Capture actual native source snapshots, then validate in isolated common database.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,rmSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const root=resolve("free-source"),path="technical/offline/native/snapshot-training-native.mjs",generated=resolve(root,"technical/offline/native/snapshot-observed.generated.mjs"),out=resolve("native-fixtures-generated");
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"386398b65b499046798c1db5d17753207691b781");
mkdirSync(out,{recursive:true});
const files={"first-push-up":"c4a5fca7510c35a4a01f7afda138de3ea8129dbf","first-pull-up":"e42ced60228e2745d0de983a9bf798f02e818443"};
for(const [guide,hash] of Object.entries(files)){
 const p="milestones/"+guide+"/index.html";assert.equal(git("hash-object",p),hash);
 const scripts=[...readFileSync(resolve(root,p),"utf8").matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 const raw=scripts.find(s=>s.includes(guide==="first-push-up"?"function validState(":"function valid("));
 assert(raw);
 const prefix=guide==="first-push-up"?raw:raw.slice(0,raw.indexOf("let state=fresh()"));
 assert(prefix.includes("function valid"));
 writeFileSync(resolve(out,guide+".mjs"),prefix+"\nexport {"+(guide==="first-push-up"?"validState":"valid")+" as validate};\n");
}
let source=readFileSync(resolve(root,path),"utf8");
const anchor="   const ledger=await fresh.evaluate(guide=>BFitSafetyLedger.createStore(localStorage).inspect(guide).blocked,guide);assert(ledger);assert(held);";
assert.equal(source.split(anchor).length,2);
source=source.replace(anchor,anchor+"\n   writeFileSync("+JSON.stringify(out)+"+'/'+browserName+'-'+guide+'.json',JSON.stringify({older,newer,held}));");
writeFileSync(generated,source,{flag:"wx"});
try{
 const capture=spawnSync(process.execPath,[generated],{cwd:root,encoding:"utf8",maxBuffer:6000000,timeout:360000});process.stdout.write(capture.stdout||"");process.stderr.write(capture.stderr||"");assert.equal(capture.status,0);
 let checks=0;
 const check=(x,label)=>{assert(x,label);checks++;};
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();
  try{for(const guide of Object.keys(files)){
   const ctx=await browser.newContext(),a=await ctx.newPage(),b=await ctx.newPage(),label=engine+"/"+guide;
   const observed=JSON.parse(readFileSync(resolve(out,engine+"-"+guide+".json"),"utf8"));
   // Fresh isolated browser contexts; source fixture snapshots are synthetic and never customer data.
   for(const p of [a,b]){
    await p.goto("http://127.0.0.1:8765/free-source/technical/offline/native/transaction-fixture.html");
    await p.evaluate(async guide=>{
     const script=document.createElement("script");script.src="/paid-source/shared/safety-ledger.js";await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});
     const {validate}=await import("/native-fixtures-generated/"+guide+".mjs");
     const {createObservedSnapshotFixture}=await import("/technical/native-reliability/observed-snapshot-transaction.fixture.mjs");
     window.f=createObservedSnapshotFixture({idb:indexedDB,guide,validate,L:BFitSafetyLedger,confirmed:true});
     window.call=async(method,args)=>{try{return await f[method](...args)}catch(e){return {ok:false,error:String(e)}}};
    },guide);
   }
   const call=(p,m,...args)=>p.evaluate(({m,args})=>window.call(m,args),{m,args});
   const commit=(p,revision,expected,next,kind)=>call(p,"commit",{revision,expected,next,kind,explicit:true});
   check(await call(a,"initialize")===true,label+" initialize");
   const init=await commit(a,0,null,observed.older,"initial");check(init.ok,label+" actual native starting snapshot "+JSON.stringify(init));
   const attempts=await Promise.all([commit(a,init.revision,observed.older,observed.newer,"workout"),commit(b,init.revision,observed.older,observed.newer,"workout")]);
   check(attempts.filter(x=>x.ok).length===1,label+" one transactional ordinary workout save");
   const done=attempts.find(x=>x.ok);
   check((await call(a,"inspect")).raw===observed.newer,label+" preserve exact actual saved native workout");
   check(!(await commit(b,done.revision,observed.newer,observed.older,"draft")).ok,label+" older history refused");
   check(!(await commit(b,init.revision,observed.older,observed.newer,"workout")).ok,label+" stale revision refused");
   const stop=await commit(a,done.revision,observed.newer,observed.held,"hold");check(stop.ok&&stop.safety.blocked,label+" actual native pause and canonical hold committed "+JSON.stringify(stop));
   check((await call(b,"inspect")).raw===observed.held,label+" held native history preserved");
   check(!(await commit(b,stop.revision,observed.held,observed.newer,"draft")).ok,label+" no safety clearing through snapshot");
   const exported=await call(a,"exportEvidence",true);check(exported.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:")),label+" canonical evidence in same transaction");
   check(await a.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
   check(!(await call(a,"exportEvidence",false)).ok,label+" explicit export");
   await ctx.close();console.log("OBSERVED-SNAPSHOT "+label+" PASS");
  }}finally{await browser.close();}
 }
 console.log(JSON.stringify({checks,expected:72,releaseAdmission:false,scope:"observed actual native output, isolated transactional commits; no live controller wiring"}));assert.equal(checks,72);
}finally{rmSync(generated,{force:true});rmSync(out,{recursive:true,force:true});}
