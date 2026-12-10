// Bounded synthetic interpretation; candidate only, no authorization, no actuals.
function buildInterpreter(){
 const safe=n=>Number.isSafeInteger(n)&&n>0&&n<=10000;
 const measure=(v,u)=>{const n=Number(v);if(!Number.isFinite(n)||n<=0||n>1000000)throw Error("dose out of bounds");const units={m:["distance",1],km:["distance",1000],yd:["distance",.9144],mi:["distance",1609.344],s:["duration",1],min:["duration",60]};if(!Object.hasOwn(units,u))throw Error("unknown unit");return {value:n,unit:u,kind:units[u][0],normalized:n*units[u][1]};};
 const empty=raw=>({raw,status:"review",kind:"unknown",segments:[],context:{},planned:{distanceM:null,timedZoneM:null,holdSeconds:null,workSeconds:null,sessionSeconds:null,recoverySeconds:null,repetitions:null},warnings:[],actual:null,assignmentAuthorized:false});
 function parse(raw){
  const p=empty(typeof raw==="string"?raw:null);
  if(typeof raw!=="string"||!raw.trim()||raw.length>1000){p.warnings.push("invalid or oversized line");return p;}
  const t=raw.trim().toLowerCase().replace(/[×]/g,"x").replace(/[–—]/g,"-").replace(/\s+/g," ");
  const warn=s=>{if(!p.warnings.includes(s))p.warnings.push(s);};
  const done=()=>{p.status=p.kind!=="unknown"&&!p.warnings.length?"candidate":"review";return p;};
  const intensity=(v,ref)=>{if(v===undefined)return null;const percent=Number(v);if(!Number.isFinite(percent)||percent<=0||percent>100)throw Error("intensity outside prototype range");if(!ref)warn("intensity reference unspecified");return {percent,reference:ref??null};};
  try{
   let m;
   if((m=t.match(/^(\d+) ?x ?(\d+(?:\.\d+)?) ?(s|min) (?:iso|isometric hold)(?: (per side|total))?(?: @ ?(\d+(?:\.\d+)?)%(?: (mvc|1rm|perceived effort))?)?$/))){
    const [,count,v,u,basis,pct,ref]=m;if(!safe(+count))throw Error("count");const d=measure(v,u);p.kind="isometric";p.context={basis:basis??null,intensity:intensity(pct,ref),mode:null};if(!basis)warn("hold count basis unspecified");p.segments=[{count:+count,dose:d,role:"hold"}];p.planned.holdSeconds=basis?+count*d.normalized*(basis==="per side"?2:1):null;return done();
   }
   if((m=t.match(/^(\d+) ?x ?(?:flying )?(\d+(?:\.\d+)?) ?(m|yd)(?: fly| flying)?(?: (hill|sled|flat|band) sprint)?(?: @ ?(\d+(?:\.\d+)?)%(?: (max velocity|perceived effort|race pace))?)?$/))){
    const [,count,v,u,method,pct,ref]=m;if(!safe(+count))throw Error("count");const flying=/\bfly(?:ing)?\b/.test(t);if(!method&&!flying&&!pct){warn("running modality and quality unspecified");p.kind="running";}else p.kind=flying?"flying-sprint":method?"sprint":"running";const d=measure(v,u);p.context={resistance:method==="sled"||method==="band"?method:null,grade:method==="hill"?"uphill":method==="flat"?"flat":null,method:method??null,runInM:null,quality:null,intensity:intensity(pct,ref)};p.segments=[{count:+count,dose:d,role:flying?"timed-zone":"work"}];p.planned.repetitions=+count;if(flying)p.planned.timedZoneM=+count*d.normalized;else p.planned.distanceM=+count*d.normalized;return done();
   }
   if((m=t.match(/^(accel(?:eration)?|hill sprints|flat sprints|sled sprints|sprints)[: -]+((?:\d+ ?x ?\d+(?:\.\d+)? ?(?:m|yd))(?:[, +]+(?:\d+ ?x ?\d+(?:\.\d+)? ?(?:m|yd)))*)(?:[, ]+(\d+(?:\.\d+)?) ?(s|min) (?:rest )?between reps)?$/))){
    const [,label,ladder,r,u]=m;p.kind="sprint-ladder";p.context={quality:label.startsWith("accel")?"acceleration":null,resistance:label==="sled sprints"?"sled":null,grade:label==="hill sprints"?"uphill":label==="flat sprints"?"flat":null,rest:r?{seconds:measure(r,u).normalized,basis:"between reps"}:null};p.segments=[...ladder.matchAll(/(\d+) ?x ?(\d+(?:\.\d+)?) ?(m|yd)/g)].map(x=>{if(!safe(+x[1]))throw Error("count");return {count:+x[1],dose:measure(x[2],x[3]),role:"work"};});p.planned.repetitions=p.segments.reduce((a,s)=>a+s.count,0);p.planned.distanceM=p.segments.reduce((a,s)=>a+s.count*s.dose.normalized,0);if(r){warn("confirm recovery across ladder groups");}return done();
   }
   if((m=t.match(/^(\d+) ?x ?\((\d+(?:\.\d+)?) ?(s|min) hard(?: running)? ?[/,] ?(\d+(?:\.\d+)?) ?(s|min) walk(?: rest)?\)(?:,? (\d+(?:\.\d+)?) ?(s|min) easy before\/after)?(?:; (include|omit) final recovery)?$/))){
    const [,count,w,wu,r,ru,warm,wu2,final]=m;if(!safe(+count))throw Error("count");p.kind="running-interval";const work=measure(w,wu),rest=measure(r,ru);p.segments=[{count:+count,role:"repeat-group",steps:[{role:"work",dose:work},{role:"active-recovery",dose:rest}]}];if(warm){const d=measure(warm,wu2);p.segments.unshift({count:1,role:"warmup",dose:d});p.segments.push({count:1,role:"cooldown",dose:d});}p.planned.workSeconds=+count*work.normalized;if(final){p.context={finalRecovery:final==="include"};p.planned.recoverySeconds=(+count-(final==="omit"?1:0))*rest.normalized;}else warn("confirm whether final recovery is included");return done();
   }
   if((m=t.match(/^(\d+(?:\.\d+)?) ?(min|s) easy \+ (\d+(?:\.\d+)?) ?(min|s) (alternating hard\/easy by feel|comfortably hard|tempo) \+ (\d+(?:\.\d+)?) ?(min|s) easy$/))){
    const [,a,au,b,bu,mid,c,cu]=m;p.kind=mid.startsWith("alternating")?"fartlek":"tempo";p.segments=[{role:"warmup",count:1,dose:measure(a,au)},{role:p.kind==="fartlek"?"flexible-work-recovery":"work",count:1,dose:measure(b,bu)},{role:"cooldown",count:1,dose:measure(c,cu)}];p.planned.sessionSeconds=p.segments.reduce((sum,s)=>sum+s.dose.normalized,0);if(p.kind==="tempo")p.planned.workSeconds=p.segments[1].dose.normalized;return done();
   }
   if((m=t.match(/^(\d+) ?x ?run-jog-walk$/))){if(!safe(+m[1]))throw Error("count");p.kind="run-walk";p.segments=[{role:"repeat-group",count:+m[1],steps:["run","jog","walk"].map(role=>({role,dose:null}))}];warn("segment duration or distance unspecified");return done();}
   if((m=t.match(/^(\d+(?:\.\d+)?) ?(mi|mile|miles|km|m) walk\/run$/))){p.kind="run-walk";const d=measure(m[1],m[2].startsWith("mile")?"mi":m[2]);p.segments=[{role:"mixed-walk-run",count:1,dose:d}];p.planned.distanceM=d.normalized;return done();}
   if((m=t.match(/^(\d+) ?x ?(\d+) (standing long jump|standing triple jump|hop-hop-jump|hop-step|step-jump|full triple jump) attempts(?: from (\d+) steps)?$/))){
    const [,sets,reps,drill,steps]=m;if(!safe(+sets)||!safe(+reps)||(!drill.startsWith("standing")&&!safe(+steps))||(drill.startsWith("standing")&&steps!==undefined))throw Error("confirm approach");
    p.kind="specialized-jump";p.context={drill,approachSteps:steps===undefined?0:+steps};p.segments=[{count:+sets,reps:+reps,role:"attempt"}];p.planned.repetitions=+sets*+reps;return done();
   }
   if((m=t.match(/^(\d+) ?x ?(\d+) (?:jumps?|attempts) from (\d+) steps$/))){if(!safe(+m[1])||!safe(+m[2])||!safe(+m[3]))throw Error("count");p.kind="jump-attempt";p.context={approachSteps:+m[3],contactCount:null};p.planned.repetitions=+m[1]*+m[2];p.segments=[{count:+m[1],reps:+m[2],role:"attempt"}];return done();}
   if((m=t.match(/^(.{1,100}) (\d+) ?x ?(\d+) @ ?(\d+(?:\.\d+)?) ?(lb|kg)(?: (total|per side))?$/))){if(!safe(+m[2])||!safe(+m[3])||!Number.isFinite(+m[4])||+m[4]>10000)throw Error("dose");p.kind="loaded-repetitions";p.context={exercise:m[1],load:{value:+m[4],unit:m[5]},basis:m[6]??null};p.segments=[{count:+m[2],reps:+m[3],role:"work"}];p.planned.repetitions=+m[2]*+m[3]*(m[6]==="per side"?2:1);if(!m[6])warn("confirm exercise identity and rep basis");return done();}
   if((m=t.match(/^(\d+) ?x ?(braking trials|reactive agility trials|planned cuts)(?: \((\d+) cuts per trial\))?$/))){
    if(!safe(+m[1])||m[3]&&!safe(+m[3])||m[2]==="planned cuts"&&!m[3]||m[2]!=="planned cuts"&&m[3])throw Error("explicit trial and cut count required");
    p.kind="agility";p.context={task:m[2],cutsPerTrial:m[3]?+m[3]:null};p.segments=[{count:+m[1],role:"trial"}];return done();
   }
   if((m=t.match(/^(\d+) ?x ?(\d+) (?:reps )?bodyweight (.+?) (total|per side)$/))){
    if(!safe(+m[1])||!safe(+m[2])||m[3].length>100)throw Error("count");
    p.kind="bodyweight-repetitions";p.context={exercise:m[3],basis:m[4]};p.segments=[{count:+m[1],reps:+m[2],role:"work"}];p.planned.repetitions=+m[1]*+m[2]*(m[4]==="per side"?2:1);return done();
   }
   if((m=t.match(/^(\d+) ?x ?(\d+) (active mobility|throws) (.+?) total$/))){
    if(!safe(+m[1])||!safe(+m[2])||m[4].length>100)throw Error("count");
    p.kind=m[3]==="throws"?"throw":"mobility-active";p.context={exercise:m[4],basis:"total"};p.segments=[{count:+m[1],reps:+m[2],role:"work"}];p.planned.repetitions=+m[1]*+m[2];return done();
   }
   if((m=t.match(/^(\d+) ?x ?(\d+(?:\.\d+)?) ?(m|yd|s|min) (static mobility|carry) (.+?) total$/))){
    if(!safe(+m[1])||m[5].length>100)throw Error("count");const dose=measure(m[2],m[3]);if(m[4]==="static mobility"&&dose.kind!=="duration")throw Error("static mobility requires duration");
    p.kind=m[4]==="carry"?"carry":"mobility-static";p.context={exercise:m[5],basis:"total"};p.segments=[{count:+m[1],dose,role:"work"}];p.planned[dose.kind==="distance"?"distanceM":p.kind==="carry"?"workSeconds":"holdSeconds"]=+m[1]*dose.normalized;return done();
   }
   if((m=t.match(/^(\d+(?:\.\d+)?) ?(s|min) (easy run|easy walk|easy cycle)$/))){
    const dose=measure(m[1],m[2]);p.kind="endurance-easy";p.context={activity:m[3]};p.segments=[{count:1,dose,role:"work"}];p.planned.sessionSeconds=dose.normalized;return done();
   }
   warn("unsupported or mixed notation; preserve original and review");return p;
  }catch(e){const result=empty(raw);result.warnings=[e.message];return result;}
 }
 return {parse};
}
export const {parse}=buildInterpreter();
function tests(c){
 let n=0;const ok=x=>{if(!x)throw Error("assertion "+n);n++;};const p=c.parse;
 const hill=p("6 x 10m hill sprint"),sled=p("6 x 10m sled sprint"),flat=p("6 x 10m flat sprint");ok(hill.planned.distanceM===60&&hill.context.grade==="uphill");ok(sled.context.resistance==="sled"&&sled.planned.distanceM===60);ok(flat.context.grade==="flat"&&flat.context.resistance===null);ok([hill,sled,flat].every(x=>x.context.quality===null&&!x.assignmentAuthorized&&x.actual===null));
 const iso=p("3 x 30s ISO total @70% MVC");ok(iso.planned.holdSeconds===90&&iso.context.intensity.reference==="mvc");const q=p("5 x 5s ISO total @95%");ok(q.planned.holdSeconds===25&&q.status==="review"&&q.context.intensity.reference===null);ok(p("3 x 10s ISO per side @70% MVC").planned.holdSeconds===60);ok(p("3 x 10s ISO @70%").planned.holdSeconds===null);
 const ladder=p("Accel: 3x10m, 2x20m, 1x30m");ok(ladder.planned.distanceM===100&&ladder.planned.repetitions===6&&ladder.context.quality==="acceleration");ok(p("Hill sprints: 3x10m, 2x20m, 1x30m, 90s between reps").planned.recoverySeconds===null);
 const fly=p("4 x flying 10m");ok(fly.planned.timedZoneM===40&&fly.planned.distanceM===null&&fly.context.runInM===null);
 const run=p("4 x (30s hard / 60s walk), 5 min easy before/after");ok(run.planned.workSeconds===120&&run.planned.recoverySeconds===null&&run.segments.length===3);ok(run.planned.distanceM===null);
 const fart=p("5 min easy + 20 min alternating hard/easy by feel + 5 min easy");ok(fart.planned.sessionSeconds===1800&&fart.planned.workSeconds===null);
 const tempo=p("10 min easy + 12 min comfortably hard + 10 min easy");ok(tempo.planned.sessionSeconds===1920&&tempo.planned.workSeconds===720);
 ok(p("8 x run-jog-walk").planned.distanceM===null&&p("8 x run-jog-walk").segments[0].count===8);
 ok(p("3 Mile Walk/Run").planned.distanceM===4828.032);
 const pct=p("5 x 200m @75%");ok(pct.planned.distanceM===1000&&pct.context.intensity.reference===null&&pct.status==="review");
 ok(p("1 x 10yd flat sprint").planned.distanceM===9.144);
 ok(p("2 x 3 jumps from 8 steps").planned.repetitions===6&&p("2 x 3 jumps from 8 steps").context.contactCount===null);
 ok(p("Trap bar deadlift 4x3 @315 lb").planned.repetitions===12);
 ok(p("6 x 10m sled push").kind==="unknown");ok(p("3 x 30s ISO total @150%").kind==="unknown");ok(p("0 x 10m flat sprint").kind==="unknown");ok(p("6 x 10m hill sprint extra text").kind==="unknown");ok(p("  8 x run-jog-walk ").raw==="  8 x run-jog-walk ");ok(p("x".repeat(1001)).status==="review");ok(p("4x10m").status==="review");ok(p("3x30s ISO total @70% MVC").planned.holdSeconds===90);ok(p("3 30s ISO total @70% MVC").status==="review");return n;
}
export const runSyntheticTests=()=>tests({parse});
