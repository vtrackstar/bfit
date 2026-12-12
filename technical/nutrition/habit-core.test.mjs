import * as api from './habit-core.mjs';
function test(api){
 const {empty,normalize,apply,day,review}=api;let s=empty(),n=0;
 const t={id:"nutrition-sample",version:2,reminderCategory:"nutrition",title:"Pack lunch",action:"Pack a meal.",why:"Plan ahead.",cue:"When packing.",easier:"Choose a meal.",next:"Try again when useful."},catalog=[t],d="2026-12-11",next="2026-12-12";
 const check=(v,l)=>{if(!v)throw Error(l);n++},throws=(f,l)=>{let hit=false;try{f()}catch{hit=true}check(hit,l)},run=(a,today=d)=>{s=apply(s,s.revision,a,today,catalog);};
 const choose={type:"choose",id:"h1",templateId:t.id,version:2,schedule:{days:[5,6],remind:false}};
 run(choose);check(day(s,d)[0].status==="not-recorded","unknown");check(!day(s,d)[0].reminderPreference,"off");check(day(s,"2026-12-10").length===0,"prehistory");
 throws(()=>apply(s,0,{type:"record",id:"h1",date:d,status:"done"},d),"stale");throws(()=>run({...choose,id:"h2"}),"duplicate template");throws(()=>run({type:"record",id:"h1",date:next,status:"done"}),"future");
 run({type:"record",id:"h1",date:d,status:"skip"});check(day(s,d)[0].status==="skip","skip");
 run({type:"record",id:"h1",date:d,status:"done"});check(day(s,d)[0].status==="done","done");
 run({type:"record",id:"h1",date:d,status:"clear"});check(day(s,d)[0].status==="not-recorded","clear");
 run({type:"record",id:"h1",date:d,status:"done"});run({type:"smaller",id:"h1",value:true});check(day(s,d)[0].action===t.action,"today intact");check(day(s,next)[0].action===t.easier,"smaller next");
 run({type:"pause",id:"h1"});check(day(s,next).length===0,"pause");check(day(s,d)[0].status==="done","history");run({type:"resume",id:"h1"});check(day(s,next).length===1,"same-day correction");
 run({type:"schedule",id:"h1",schedule:{days:[6],remind:true,minute:720}});check(day(s,next)[0].reminderPreference,"explicit reminder");check(!day(s,d)[0].reminderPreference,"old pref");
 check(review(s,d,next,next).done===1&&review(s,d,next,next)["not-recorded"]===1,"distinct review");
 throws(()=>run({type:"schedule",id:"h1",schedule:{days:[6,6],remind:false}}),"duplicate days");throws(()=>run({type:"schedule",id:"h1",schedule:{days:[6],remind:true,minute:1440}}),"minute");throws(()=>review(s,d,next,d),"future review");throws(()=>review(s,"2026-11-01",d,d),"range");
 t.action="changed";check(day(s,d)[0].template.action==="Pack a meal.","snapshot");run({type:"stop",id:"h1"},next);check(day(s,next).length===1,"stop keeps today");check(day(s,"2026-12-13").length===0,"stop tomorrow");throws(()=>run({type:"resume",id:"h1"},"2026-12-13"),"stopped");check(normalize(s).records.length===1,"history retained");
 return n;
}
console.log(test(api)+' habit-state assertions passed');
