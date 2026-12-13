// Owner-inspired synthetic jumping/throws stress case, not a prescribed program.
function technicalPracticeTests(deps){
 const tenant="fixture-org",session="fixture-session",athlete="fixture-jumper",assignment="fixture-jump-plan";
 const slot=(block,attempt,kind,event,drill,extra)=>({id:"fixture-"+block+"-"+attempt,athlete,assignment,block:"fixture-"+block,attempt,event:"fixture-"+event,kind,metric:kind==="drill"?"completion":"distance",unit:kind==="drill"?null:"m",implement:null,drill,protocol:"fixture-coach-reviewed",...extra});
 const slots=[
 ...Array.from({length:3},(_,i)=>slot("broad",i+1,"jump","broad","Standing broad jump",{approach:{steps:0,landing:true}})),
 ...Array.from({length:3},(_,i)=>slot("four-step",i+1,"jump","long-jump","4-step long jump",{approach:{steps:4,landing:true}})),
 ...Array.from({length:2},(_,i)=>slot("takeoff",i+1,"drill","long-jump","8-step takeoff",{approach:{steps:8,landing:false}}))
 ];
 // Two takeoff reps are a fictional test choice; owner did not specify quantity.
 const record=(s,i)=>({id:"fixture-result-"+i,slot:s.id,previous:null,state:s.kind==="drill"?"completed":"valid",value:s.kind==="drill"?null:i<3?2.7+i/10:3.6+i/10,source:"coach-reported",method:"manual",note:""});
 const input={practice:{tenant,session,id:"fixture-jump-practice",slots},accepted:[],baseCount:0,incoming:slots.map(record)};
 const result=deps.fieldAttemptPreview(input);
 const queue={tenant,session,station:"fixture-jump-station",slots:[slots[0],{...slots[0],id:"fixture-other-slot",athlete:"fixture-other",assignment:"fixture-other-plan"},slots[1]].map(({id,athlete,assignment,block,attempt})=>({id,athlete,assignment,block,attempt}))};
 const q={queue,accepted:[],baseCount:0,incoming:[{id:"fixture-away",kind:"availability",athlete,away:true}]};
 const half=slot("half-turn",1,"drill","shot","Half turn",{implement:{type:"fixture-shot",mass:12,unit:"lb"},release:false});
 const punch=slot("punch",1,"drill","shot","Punch-out",{release:false});
 const throws={practice:{tenant,session,id:"fixture-technical-throws",slots:[half,punch]},accepted:[],baseCount:0,incoming:[half,punch].map(record)};
 const cases=[
 ["owner-inspired jump practice six measured two completion-only",()=>result.counts.valid===6&&result.counts.completed===2],
 ["standing and four-step result series separate",()=>result.summaries.length===2&&result.summaries.some(s=>s.approach.steps===0)&&result.summaries.some(s=>s.approach.steps===4)],
 ["eight-step takeoff no distance",()=>result.rows.filter(r=>r.block==="fixture-takeoff").every(r=>r.value===null&&r.approach.landing===false&&r.state==="completed")],
 ["temporarily away does not change attempt identity",()=>{const r=deps.practiceQueuePreview(q);return r.next==="fixture-other-slot"&&r.rows.filter(x=>x.queueState==="away").every(x=>slots.some(s=>s.id===x.id&&s.assignment===x.assignment))}],
 ["reordering does not mutate performance records",()=>{const before=JSON.stringify(result.rows);deps.practiceQueuePreview({...q,incoming:[{id:"fixture-move",kind:"move",slot:slots[0].id,before:null}]});return JSON.stringify(deps.fieldAttemptPreview(input).rows)===before}],
 ["half-turn and punch-out completion without invented marks",()=>{const r=deps.fieldAttemptPreview(throws);return r.counts.completed===2&&r.rows[0].implement.mass===12&&r.rows.every(x=>x.value===null&&x.release===false)&&r.summaries.length===0}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {technicalPracticeTests};
