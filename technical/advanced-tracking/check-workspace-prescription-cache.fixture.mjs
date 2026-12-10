import {plannedSnapshot,cacheTransition} from "./workspace-prescription-cache.fixture.mjs";
import {createDurableClient} from "./durable-workspace-client.fixture.mjs";
export async function runSyntheticTests(){
 const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1},device={...scope,device:"fixture-browser"},date="2027-09-01";
 let now=100000,state=null,mode="",writes=0,n=0,version=1;
 const ok=x=>{if(!x)throw Error("offline cache "+n);n++;};
 const reject=fn=>{let bad=false;try{fn();}catch{bad=true;}ok(bad);};
 const report=(d=date)=>({status:"fixture-workspace-report",scope,version,day:{date:d,source:{raw:"Squat 2x5",candidate:{dayType:"training-candidate"}},workout:{sessions:[{title:"Strength",purpose:"training",lines:[{raw:"Squat 2x5",bouts:2,basis:"total",attempts:[{private:"actual"}]},{raw:"Extra",bouts:1,basis:"total",extraReason:"extra-set"}]}]}},recovery:[{private:"sleep"}],drafts:[{private:"draft"}]});
 const transition=a=>{const r=cacheTransition(device,state,{...a,now});state=r.state;return r.result;};
 const cache={remember:async report=>transition({type:"remember",report}),read:async date=>transition({type:"read",date}),clear:async()=>transition({type:"clear"})};
 const transport={async read(d){if(mode)throw Object.assign(Error(mode),{code:mode});return report(d);},async append(){writes++;throw Error("unexpected write");}};
 const make=()=>createDurableClient({scope,transport,cache,newId:()=>"fixture-cmd"});
 const sample=plannedSnapshot(device,report(),now);ok(sample.sessions[0].lines.length===1);ok(!JSON.stringify(sample).includes("private"));ok(sample.raw==="Squat 2x5");
 reject(()=>plannedSnapshot(device,{...report(),scope:{...scope,subject:"fixture-other"}},now));
 let c=make();ok((await c.read(date)).status==="loaded");ok(state.days.length===1);
 mode="offline";ok((await c.read(date)).status==="offline-cached");ok(c.state().snapshot===null&&c.state().cachedDay.version===1);
 ok((await c.submit("pause",{date},1)).status==="review"&&writes===0);
 c=make();ok((await c.read(date)).status==="offline-cached");
 ok((await c.read("2027-09-02")).status==="review"&&c.state().cachedDay===null);
 mode="unavailable";ok((await c.read(date)).status==="review"&&c.state().cachedDay===null);
 mode="";version=2;ok((await c.read(date)).status==="loaded");ok(c.state().snapshot.version===2);
 version=1;reject(()=>transition({type:"remember",report:report()}));version=2;
 mode="denied";ok((await c.read(date)).status==="review"&&state.days.length===0);
 mode="offline";ok((await c.read(date)).status==="review"&&c.state().cachedDay===null);
 c=make();mode="";ok((await c.read(date)).status==="loaded");now+=86400001;mode="offline";ok((await c.read(date)).status==="review"&&state.days.length===0);
 now=200000000;mode="";ok((await c.read(date)).status==="loaded");now--;mode="offline";ok((await c.read(date)).status==="review");
 now=300000000;mode="";for(let i=1;i<=8;i++){version++;await c.read("2027-09-"+String(i).padStart(2,"0"));}
 ok(state.days.length===7);ok(!state.days.some(d=>d.date===date));ok((await c.clearCache()).status==="cache-cleared"&&state.days.length===0);
 return n;
}
