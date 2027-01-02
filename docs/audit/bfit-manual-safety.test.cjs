/* Run: node docs/audit/bfit-manual-safety.test.cjs
 * Actual reusable manual safety controller and ledger; simulated storage. */
function test(L,M){
 let n=0;const assert=(v,m)=>{n++;if(!v)throw Error(m);};let map=new Map(),day="2026-12-02",seq=0;
 const storage={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const opts={today:()=>day,makeId:()=>("manual_test_"+String(++seq).padStart(16,"0"))};
 // Multiple guide controllers share one simulated storage instance to test cross-guide restrictions.
 const x=M.create("foundation",storage,opts),y=M.create("athleticism",storage,opts),z=M.create("weekend-warrior",storage,opts),g=M.create("gamer-fit",storage,opts),r=M.create("run-strong",storage,opts);
 assert(x.canTrain(),"fresh plan");assert(x.report("pain").ok,"local report");assert(!x.canTrain(),"affected plan blocked");assert(y.canTrain(),"unrelated guide not blocked by local report");
 // Uncertainty deliberately has broader scope than local pain; the distinction is protected policy.
 assert(z.report("unsure").ok,"broad uncertainty saved");for(const m of [x,y,z,g,r])assert(!m.canTrain(),"broad report restricts manual guides");
 assert(!z.resolve(true,true).ok,"no same-day return");assert(!y.resolve(true,true).ok,"foreign guide cannot resolve");assert(!z.resolve(false,true).ok,"professional advice required");
 day="2026-12-03";assert(z.resolve(true,true).ok,"later advised return");assert(y.canTrain()&&g.canTrain()&&r.canTrain(),"foreign restrictions resolved");assert(!x.canTrain(),"local hold preserved");assert(x.resolve(true,true).ok&&x.canTrain(),"local appropriate return");
 // Concurrent independent reports can coexist; each origin must be able to resolve its own.
 day="2026-12-04";assert(x.report("unsure").ok,"first broad concern");assert(y.report("unsure").ok,"second broad concern");
 day="2026-12-05";const first=x.resolve(true,true);assert(first.ok&&first.blocked,"own return recorded despite foreign hold");assert(!x.canTrain()&&!y.canTrain(),"foreign concern still blocks both");
 assert(y.resolve(true,true).ok&&x.canTrain()&&y.canTrain(),"second origin return releases both");
 // A failed report must remain blocked instead of allowing an unverified return.
 const bad=M.create("foundation",{get length(){throw Error("denied")}});
 assert(!bad.canTrain(),"unavailable storage fails closed");assert(!bad.report("pain").ok,"failed report not claimed saved");assert(!bad.canTrain(),"unsaved concern stays blocked");
 return n;
}
module.exports=test;
if(require.main===module){global.BFitSafetyLedger=require("../../shared/safety-ledger.js");console.log(test(global.BFitSafetyLedger,require("../../shared/manual-safety.js"))+" assertions passed");}
