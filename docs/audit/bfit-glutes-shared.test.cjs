/* Actual Glutes storage/hold controller prefix, minimal simulated DOM. */
function test(html,ledgerCode){
 const code=html.match(/<script>([\s\S]*?)<\/script>/)[1],prefix=code.slice(0,code.indexOf("function render()"));
 let n=0;const assert=(v,m)=>{n++;if(!v)throw Error(m);};
 const map=new Map(),win={crypto:{randomUUID:()=>"glutes_test_1234567890123456"}};
 new Function("globalThis",ledgerCode)(win);
 const storage={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const q=new Function("document","localStorage","globalThis","Option",prefix+"\nreturn {state,record,line,blockedTraining,applyLedgerStop,ledger,save};")({getElementById:()=>({textContent:"",add(){}})},storage,win,function(){});
 const rec=q.record();q.line(rec,"rdl").reps=["8","8"];q.save();const before=JSON.stringify(rec.moves);
 assert(!q.blockedTraining(),"normal route initially available");
 assert(q.ledger.report("first-5k","broad").ok,"external report");
 q.applyLedgerStop();
 assert(q.blockedTraining(),"external hold blocks training");
 assert(rec.interrupted&&!rec.done,"incomplete visit marked interrupted");
 assert(JSON.stringify(rec.moves)===before,"actual sets retained");
 assert(JSON.parse(storage.getItem("bfit-glutes-v1")).records["1A"].interrupted,"interruption persisted");
 assert(!q.ledger.resolve("build-glutes",q.ledger.inspect("build-glutes").active[0].id,{advice:true,safeNow:true}).ok,"foreign return refused");
 return n;
}
if(typeof module!=="undefined")module.exports=test;
if(typeof require!=="undefined"&&require.main===module){const fs=require("node:fs"),path=require("node:path");console.log(test(fs.readFileSync(path.join(__dirname,"../../guides/build-your-glutes/index.html"),"utf8"),fs.readFileSync(path.join(__dirname,"../../shared/safety-ledger.js"),"utf8"))+" assertions passed");}
