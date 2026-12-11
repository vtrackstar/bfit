// Synthetic multi-session draft only. No persistence, assignment or actual logging.
import {parse} from "./prescription-interpreter.fixture.mjs";
function buildDay(parse){
 const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=1000;
 const validId=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const measures=["distanceM","timedZoneM","holdSeconds","workSeconds","sessionSeconds","recoverySeconds","repetitions","contacts"];
 function plyo(raw){
  const m=raw.match(/^(\d+)\s*x\s*(\d+)\s+(alternate bounds|bounds|hops|pogos|jumps)(?:\s+(total|per side))?(?:\s+@\s*(\d+)\s+contacts? per rep)?$/i);
  if(!m)return null;
  const [,a,b,exercise,basis,c]=m;
  if(!positive(+a)||!positive(+b)||(c&&!positive(+c)))return null;
  const reps=basis?+a*+b*(basis==="per side"?2:1):null;
  const warnings=[];if(!basis)warnings.push("confirm repetition count basis");if(!c)warnings.push("contacts unspecified; do not infer from repetitions");
  return {raw,kind:"plyometric",context:{exercise:exercise.toLowerCase(),basis:basis??null,contactsPerRep:c?+c:null},segments:[{count:+a,reps:+b,role:"work"}],planned:{repetitions:reps,contacts:c&&reps!==null?reps*+c:null},warnings,status:warnings.length?"review":"candidate",actual:null,assignmentAuthorized:false};
 }
 function station(raw,rounds){
  if(rounds&&/^per round:\s*/i.test(raw)){
   const q=plyo(raw.replace(/^per round:\s*/i,""))??parse(raw.replace(/^per round:\s*/i,""));
   if(q.status==="candidate"&&q.segments?.length===1&&q.segments[0].count===1&&["loaded-repetitions","bodyweight-repetitions","plyometric","isometric","mobility-active","mobility-static","throw","carry"].includes(q.kind)){
    return {...q,raw,segments:[{...q.segments[0],count:rounds}],planned:Object.fromEntries(Object.entries(q.planned).map(([k,v])=>[k,v===null?null:v*rounds]))};
   }
   return {...q,raw,status:"review",warnings:[...q.warnings,"explicit per-round single-bout station required"]};
  }
  const explicit=raw.match(/^(.{1,100})\s+x\s*(\d+)\s+per round (total|per side)$/i);
  if(explicit&&rounds&&positive(+explicit[2])){
   const [,exercise,reps,basis]=explicit;return {raw,kind:"bodyweight-repetitions",context:{exercise:exercise.toLowerCase(),basis:basis.toLowerCase()},segments:[{count:rounds,reps:+reps,role:"work"}],planned:{repetitions:rounds*+reps*(basis.toLowerCase()==="per side"?2:1)},warnings:[],status:"candidate",actual:null,assignmentAuthorized:false};
  }
  const m=raw.match(/^(.{1,100})\s+x\s*(\d+)\s+per round$/i);
  if(m&&positive(+m[2]))return {raw,kind:"station",context:{exercise:m[1],basis:"per round"},planned:{repetitions:rounds?rounds*+m[2]:null},warnings:rounds?["confirm exercise identity and repetition basis"]:["group rounds missing"],status:"review",actual:null,assignmentAuthorized:false};
  const p=plyo(raw)??parse(raw);
  if(rounds){return {...p,planned:{...Object.fromEntries(Object.keys(p.planned??{}).map(k=>[k,null]))},warnings:[...(p.warnings??[]),"confirm whether station dose is per round or total"],status:"review"};}
  return p;
 }
 function compile({dayId,localDate,raw}){
  const fail=reason=>({status:"review",reason,raw:typeof raw==="string"?raw:null,sessions:[],assignmentAuthorized:false});
  if(!validId(dayId)||!date(localDate)||typeof raw!=="string"||raw.length>16000)return fail("invalid day");
  const lines=raw.split(/\r?\n/);if(lines.length>200)return fail("too many lines");
  if(!raw.trim())return {status:"candidate",dayId,localDate,raw,dayType:"unplanned",sessions:[],warnings:[],assignmentAuthorized:false};
  if(/^(off|rest day|rest)$/i.test(raw.trim()))return {status:"candidate",dayId,localDate,raw,dayType:"rest",sessions:[],warnings:[],assignmentAuthorized:false};
  let current=null,group=null;const sessions=[],labels=new Set(),warnings=[];
  const warn=(line,message)=>warnings.push({line,message});
  for(let i=0;i<lines.length;i++){
   const line=lines[i],t=line.trim();if(!t)continue;
   let h=t.match(/^(session\s+(\d+)(?:\s*\((am|pm)\))?|am|pm)\s*(?:[:\-–—]\s*(.{1,120}))?$/i);
   if(h){
    if(group)warn(i+1,"group missing explicit end before next session");
    group=null;const label=h[2]?`session ${Number(h[2])}`:h[1].toLowerCase();
    if(h[2]&&!positive(Number(h[2])))return fail("invalid session number");
    if(labels.has(label))return fail("duplicate session label");
    labels.add(label);const fullTitle=h[4]??h[1],tag=fullTitle.match(/\s*\[(competition|pre-meet|recovery)\]$/i),title=tag?fullTitle.slice(0,tag.index).trim():fullTitle;
    if(!title)return fail("session title required");
    current={id:`${dayId}-s${sessions.length+1}`,label,title,purpose:tag?tag[1].toLowerCase():"training",timeOfDay:h[3]?.toLowerCase()??(/^(am|pm)$/i.test(h[1])?h[1].toLowerCase():null),sourceLine:i+1,blocks:[],actual:null};sessions.push(current);continue;
   }
   if(!current){warn(i+1,"line before session header");continue;}
   const g=t.match(/^(superset|circuit)(?:\s+([a-z0-9_-]{1,20}))?\s*:\s*(\d+)\s+rounds$/i);
   if(g){
    if(group){warn(i+1,"nested or unclosed group");continue;}
    if(!positive(+g[3]))return fail("invalid rounds");
    group={id:`${current.id}-b${current.blocks.length+1}`,type:g[1].toLowerCase(),label:g[2]??null,rounds:+g[3],sourceLine:i+1,lines:[]};current.blocks.push(group);continue;
   }
   if(/^end (?:superset|circuit|group)$/i.test(t)){if(!group)warn(i+1,"unmatched group end");else if(t.toLowerCase()!=="end group"&&t.toLowerCase()!==`end ${group.type}`)warn(i+1,"mismatched group end");group=null;continue;}
   let block=group;
   if(!block){block={id:`${current.id}-b${current.blocks.length+1}`,type:"ordinary",rounds:null,sourceLine:i+1,lines:[]};current.blocks.push(block);}
   const p=station(t,block.rounds);
   const item={id:`${block.id}-l${block.lines.length+1}`,sourceLine:i+1,raw:line,interpretation:p};
   block.lines.push(item);
   for(const message of p.warnings??[])warn(i+1,message);
  }
  if(group)warn(lines.length,"group missing explicit end");
  for(const s of sessions){if(!s.blocks.length)warn(s.sourceLine,"empty session");for(const b of s.blocks)if(!b.lines.length)warn(b.sourceLine,"empty group");}
  if(!sessions.length)warn(1,"no explicit session found");
  return {status:warnings.length?"review":"candidate",dayId,localDate,raw,dayType:"training-candidate",sessions,warnings,assignmentAuthorized:false};
 }
 // Coverage-first draft totals; partition by context, no physiological equivalence.
 function summarize(day){
  if(!day||!validId(day.dayId)||!date(day.localDate)||typeof day.raw!=="string")return {status:"review",reason:"invalid day"};
  const rebuilt=compile({dayId:day.dayId,localDate:day.localDate,raw:day.raw});
  if(JSON.stringify(rebuilt)!==JSON.stringify(day)||!Array.isArray(day.sessions)||!day.warnings)return {status:"review",reason:"candidate mismatch"};
  const all=new Set(),sessionTotals=[],bins=new Map();let unresolved=0;
  for(const s of day.sessions){
   const local=new Map();let lines=0,review=0;
   for(const b of s.blocks)for(const l of b.lines){
    if(all.has(l.id))return {status:"review",reason:"duplicate line"};all.add(l.id);lines++;
    const p=l.interpretation;if(p.status!=="candidate"){review++;unresolved++;}
    // Only explicit metrics from candidate lines; review lines are not admitted to totals.
    if(p.status!=="candidate")continue;
    for(const metric of measures){
     const value=p.planned?.[metric];if(typeof value!=="number"||!Number.isFinite(value)||value<0)continue;
     const context=JSON.stringify([p.kind,p.context??{}]);const key=JSON.stringify([metric,context]);
     for(const map of [local,bins]){const prior=map.get(key)??{metric,context:JSON.parse(context),knownSubtotal:0,lines:0};prior.knownSubtotal+=value;prior.lines++;map.set(key,prior);}
    }
   }
   sessionTotals.push({sessionId:s.id,lineCount:lines,reviewLines:review,metrics:[...local.values()],actual:null,completion:null});
  }
  return {status:"draft-projection",dayType:day.dayType,sessionCount:day.sessions.length,lineCount:all.size,unresolvedLines:unresolved,coverage:day.warnings.length?"partial-review":"candidate-only",sessions:sessionTotals,metrics:[...bins.values()],actual:null,completion:null,assignmentAuthorized:false};
 }
 return {compile,summarize};
}
export const {compile,summarize}=buildDay(parse);
function tests(c){
 let n=0;const ok=x=>{if(!x)throw Error("assertion "+n);n++;};
 const make=raw=>c.compile({dayId:"fixture-day",localDate:"2027-03-01",raw});
 const raw="Session 1 - Track\n4 x 10m sled sprint\n4 x 20m flat sprint\nSession 2 - Weight room\n3x30s ISO total @70% MVC";
 const d=make(raw);ok(d.sessions.length===2&&d.status==="candidate");ok(d.sessions[0].id!==d.sessions[1].id&&d.sessions[0].timeOfDay===null);ok(d.raw===raw);ok(d.sessions[1].blocks[0].lines[0].interpretation.planned.holdSeconds===90);
 const s=c.summarize(d);ok(s.sessionCount===2&&s.lineCount===3&&s.actual===null&&s.completion===null);ok(s.metrics.filter(x=>x.metric==="distanceM").length===2);ok(s.metrics.filter(x=>x.metric==="distanceM").reduce((a,b)=>a+b.knownSubtotal,0)===120);
 ok(make("Session 1\n1 x 10m flat sprint\nSession 1\n1 x 10m flat sprint").sessions.length===0);
 ok(make("AM: Track\n1 x 10m flat sprint\nPM: Lift\n3x30s ISO total @70% MVC").sessions[1].timeOfDay==="pm");
 ok(make("Session 1 (AM): Track\nSession 2 (AM): Gym\nSession 3: Recovery").sessions.length===3);
 ok(make("off").dayType==="rest");ok(make("").dayType==="unplanned");ok(make("6 x 10m hill sprint").status==="review");
 const g=make("Session 1: Gym\nCircuit A: 3 rounds\nPush-up x 8 per round\nSquat x 10 per round\nEnd circuit");ok(g.sessions[0].blocks[0].rounds===3);ok(g.sessions[0].blocks[0].lines[0].interpretation.planned.repetitions===24);ok(c.summarize(g).metrics.length===0);
 const amb=make("Session 1: Gym\nSuperset A: 3 rounds\nTrap bar deadlift 4x3 @315 lb\nEnd superset");ok(amb.sessions[0].blocks[0].lines[0].interpretation.planned.repetitions===null);
 ok(make("Session 1\nCircuit A: 3 rounds\nPush-up x 8 per round").status==="review");
 const p=make("Session 1: Jumps\n3 x 5 alternate bounds total @ 1 contact per rep");ok(p.sessions[0].blocks[0].lines[0].interpretation.planned.contacts===15);ok(c.summarize(p).metrics.find(x=>x.metric==="contacts").knownSubtotal===15);
 const p2=make("Session 1: Jumps\n3 x 5 hops per side @ 1 contact per rep");ok(p2.sessions[0].blocks[0].lines[0].interpretation.planned.contacts===30);
 const p3=make("Session 1: Jumps\n3 x 5 alternate bounds total");ok(p3.sessions[0].blocks[0].lines[0].interpretation.planned.contacts===null);ok(c.summarize(p3).coverage==="partial-review");
 ok(make("Session 1\n3 x 5 hops @ 1 contact per rep").sessions[0].blocks[0].lines[0].interpretation.planned.contacts===null);
 ok(c.summarize({...d,sessions:[d.sessions[0],d.sessions[0]]}).status==="review");
 ok(make("Session 1\n3 x 5 hops total @ 0 contacts per rep").status==="review");
 ok(make("Session 1\nCircuit A: 3 rounds\nCircuit B: 2 rounds\nEnd circuit").status==="review");
 ok(make("Session 1\nCircuit A: 3 rounds\nEnd superset").status==="review");
 ok(c.summarize(make("off")).sessionCount===0);ok(!s.assignmentAuthorized);
 return n;
}
export const runSyntheticTests=()=>tests({compile,summarize});
