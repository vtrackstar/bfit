// Synthetic pilot rehearsal: six runners and six throwers. No real athletes.
function practicePilotTests(deps){
 const tenant="fixture-org",session="fixture-practice";
 const trials=Array.from({length:6},(_,i)=>({id:"fixture-t"+i,athlete:"fixture-runner-"+i,assignment:"fixture-run-"+i,block:"fixture-speed",repetition:1}));
 const heat={tenant,session,id:"fixture-heat",mode:"shared",unit:"m",checkpoints:[100,200,300,350].map(d=>({id:"fixture-c"+d,distance:d})),trials};
 const events=[{id:"fixture-start",kind:"start",epoch:"fixture-clock",tick:1000,trial:null}];
 let n=0;const links=[];
 for(const [j,d] of [100,200,300,350].entries()){
  for(const i of [3,0,1,4,2,5]){
   if(i===5&&j===1)continue;
   const cid="fixture-capture-"+(++n),tick=1000+[12000,24000,36000,42000][j]+([100,200,400,0,300,500][i]);
   events.push({id:cid,kind:"capture",epoch:"fixture-clock",tick,checkpoint:"fixture-c"+d});
   links.push({id:"fixture-link-"+n,kind:"attribute",capture:cid,previous:cid,trial:trials[i].id});
  }
 }
 events.push({id:"fixture-close",kind:"close"},...links);
 const hi={heat,accepted:[],baseCount:0,incoming:events},hr=deps.practiceHeatPreview(hi);
 const slots=Array.from({length:6},(_,i)=>Array.from({length:3},(_,j)=>({id:"fixture-s"+i+"-"+j,athlete:"fixture-thrower-"+i,assignment:"fixture-field-"+i,block:"fixture-shot",attempt:j+1,event:"fixture-shot",kind:"throw",metric:"distance",unit:"m",implement:{type:"fixture-shot",mass:i<3?12:16,unit:"lb"},drill:"Full throw",protocol:"fixture-tape"}))).flat();
 const fe=slots.map((s,i)=>({id:"fixture-mark-"+i,slot:s.id,previous:null,state:i===5?"foul":i===10?"unmeasured":i===16?"pass":"valid",value:i===10||i===16?null:i===5?25:10+i/10,source:"coach-reported",method:"manual",note:""}));
 const fi={practice:{tenant,session,id:"fixture-field",slots},accepted:[],baseCount:0,incoming:fe},fr=deps.fieldAttemptPreview(fi);
 const cases=[
 ["six runners and 23 captured checkpoints",()=>hr.counts.finished===6&&hr.counts.captured===23&&hr.counts.unmatched===0],
 ["interleaved finishes preserve individual identity",()=>hr.rows[3].finishMilliseconds===42000&&hr.rows[0].finishMilliseconds===42100&&hr.rows[5].finishMilliseconds===42500],
 ["missing checkpoint preserves later cumulative and adjacent segment null",()=>hr.rows[5].splits[1].cumulativeMilliseconds===null&&hr.rows[5].splits[2].cumulativeMilliseconds===36500&&hr.rows[5].splits[2].segmentMilliseconds===null],
 ["all six finish with individual histories in draft",()=>{const r=deps.practiceHeatPreview(hi,{challenge:hr.challenge,confirm:true});return r.draft.rows.length===6&&new Set(r.draft.rows.map(x=>x.assignment)).size===6}],
 ["six throwers 18 attempted slots exact states",()=>fr.counts.planned===18&&fr.counts.recorded===18&&fr.counts.valid===15&&fr.counts.foul===1&&fr.counts.unmeasured===1&&fr.counts.pass===1],
 ["six distinct individual practice summaries",()=>fr.summaries.length===6&&new Set(fr.summaries.map(s=>s.athlete)).size===6],
 ["foul cannot become best valid throw",()=>fr.summaries.find(s=>s.athlete==="fixture-thrower-1").best===10.4],
 ["two implement weights preserved",()=>new Set(fr.summaries.map(s=>s.implement.mass)).size===2],
 ["same session separate event groups no duplicate identities",()=>heat.session===fi.practice.session&&trials.every(t=>!slots.some(s=>s.athlete===t.athlete))],
 ["repeat accepted field batch remains 18 rows",()=>{const r=deps.fieldAttemptPreview({...fi,accepted:fe,baseCount:fe.length});return r.counts.recorded===18&&r.counts.valid===15}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {practicePilotTests};
