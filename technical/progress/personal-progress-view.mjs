// Native HTML, existing design tokens, no new persistence or analytics writer.
import {nutrientSeries} from "./personal-progress-read-model.mjs";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const section=(host,title,description)=>{const s=el("section");s.append(el("h2",title));if(description)s.append(el("p",description));host.append(s);return s;};
const p=(host,text)=>host.append(el("p",text));
const link=(host,text,href)=>{const a=el("a",text);a.className="action secondary-action";a.href=href;host.append(a);};
const details=(host,label)=>{const d=el("details");d.append(el("summary",label));host.append(d);return d;};
const number=x=>Number(x.toFixed(1)).toLocaleString("en-US");
const measured=x=>x.toLocaleString("en-US",{maximumFractionDigits:12});
const problem=(host,name,status)=>p(host,status==="review-required"?name+" records need review. Nothing has been changed.": "No "+name.toLowerCase()+" records saved yet.");
// A visually comparable bar always carries a visible value and label. No colour-only meaning.
function bars(host,rows){
 const max=Math.max(1,...rows.flatMap(r=>r.value===null?[]:[r.value]));
 const list=el("ul");list.className="progress-bars";
 for(const row of rows){const li=el("li");const label=el("span",row.label+" — "+row.text);li.append(label);
  if(row.value!==null){const meter=el("meter");meter.min=0;meter.max=max;meter.value=row.value;meter.setAttribute("aria-hidden","true");li.append(meter);}
  list.append(li);
 }host.append(list);
}
function trainingBasics(host,t){
 const s=section(host,"Training","Your saved Personal workouts, separate from guide check-ins.");
 if(t.status!=="ready"){problem(s,"Training",t.status);link(s,"Open my workouts","./programs.html");return;}
 if(t.completed)p(s,t.completed+" completed workout"+(t.completed===1?"":"s"));
 if(t.partial)p(s,t.partial+" partially completed workout"+(t.partial===1?"":"s"));
 if(t.dates.length)p(s,t.dates.length+" days with saved training");
 if(!t.completed&&!t.partial&&!t.dates.length)p(s,"No finished workouts or recorded results in this period.");
 link(s,"Open my workouts","./programs.html");
}
function nutritionBasics(host,n){
 const s=section(host,"Nutrition","Optional food and habit tracking.");
 if(n.status!=="ready"){problem(s,"Nutrition",n.status);link(s,"Open nutrition","../nutrition/full-session-preview.html");return;}
 if(n.overview.loggedDays){p(s,n.overview.loggedDays+" of "+n.overview.days+" days with food entries");p(s,n.overview.confirmedDays?n.overview.confirmedDays+" of "+n.overview.loggedDays+" logged days marked done":"No days marked done yet.");}
 if(n.habits.done)p(s,n.habits.done+" habit check-in"+(n.habits.done===1?"":"s")+" marked done");
 if(!n.overview.loggedDays&&!n.habits.done)p(s,"No food or completed habit check-ins in this period.");
 link(s,"Open nutrition","../nutrition/full-session-preview.html");
}
function renderTraining(host,t,catalog,filter=null){
 if(filter){
  const s=section(host,"Exercise history from library","Showing saved results that match this exact library reference.");link(s,"Return to exercise instructions","../exercise-library/index.html#"+filter);
  if(t.status!=="ready"){problem(s,"Training",t.status);return;}
  const exercises=t.exercises.filter(g=>g.reference===filter),typed=t.typedByExercise[filter];
  if(!exercises.length&&!typed){p(s,"No reliably matched results for this exercise in the selected period.");return;}
  t={...t,exercises,typed:typed?.recent??[],typedResults:typed?.count??0,comparableResults:t.comparableResults.filter(x=>x.reference===filter),comparableHeights:t.comparableHeights.filter(x=>x.reference===filter)};
 }else{trainingBasics(host,t);if(t.status!=="ready")return;}
 if(!filter){
 if(t.active||t.nativeSets||t.typedResults||t.skipped){
  const s=section(host,"Recorded workout details");
  if(t.active)p(s,t.active+" in-progress workout"+(t.active===1?"":"s"));
  if(t.nativeSets)p(s,t.nativeSets+" recorded repetition sets");
  if(t.typedResults)p(s,t.typedResults+" recorded structured results");
  if(t.skipped)p(s,t.skipped+" skipped work items");
  if(t.unmeasured)p(s,t.unmeasured+" structured results without a numeric measurement");
 }
 if(t.programs.length){const s=section(host,"By program");for(const g of t.programs){const a=el("div");a.append(el("h3",g.name));p(a,[g.completed?g.completed+" completed":null,g.partial?g.partial+" partial":null,g.active?g.active+" in progress":null].filter(Boolean).join(" · "));s.append(a);}}
 }
 if(t.exercises.length){
  const s=section(host,"Exercise history","Actual recorded repetitions and loads. Different load units, implement bases and sides remain separate.");
  for(const g of t.exercises){const d=details(s,g.name+" · "+g.sets+" "+(g.sets===1?"set":"sets"));p(d,g.reps+" recorded repetitions");if(g.reference)link(d,"View exercise in library","../exercise-library/index.html#"+g.reference);if(g.match!=="matched")p(d,"Library reference not confirmed: "+g.match.replaceAll("-"," ")+".");
   if(g.last)p(d,"Latest set: "+g.last.reps+" reps"+(g.last.load!==null?" at "+g.last.load+" "+g.last.unit+" ("+g.last.basis+", "+g.last.side+")":""));
   if(g.match==="changed-identity")p(d,"The saved movement label has changed. Earlier results may refer to its prior exercise.");
   for(const l of g.loads){p(d,"Highest logged load in this period: "+measured(l.highest)+" "+l.unit+" · "+l.basis+" · "+l.side+"; load × repetitions: "+number(l.volume)+" "+l.unit+"·reps ("+l.sets+" sets)");
    const bests=details(d,"Best recorded loads by repetition count");for(const b of l.bestByReps.slice(0,20))p(bests,b.reps+" reps: "+measured(b.load)+" "+l.unit+" on "+b.date+" · "+l.basis+" · "+l.side);if(l.bestByReps.length>20)p(bests,"More repetition counts are available in workout history.");
    for(const series of l.series){const trend=details(d,series.reps+" reps · comparable recorded loads · "+l.unit+" · "+l.basis+" · "+l.side);
     const best=series.points.reduce((a,b)=>b.load>a.load?b:a);p(trend,"Best recorded at "+series.reps+" reps: "+measured(best.load)+" "+l.unit+" on "+best.date+". Highest logged load on each recorded day at the same repetition count. This is not a measured strength gain.");
     const recentPoints=series.points.slice(-30);if(recentPoints.length<series.points.length)p(trend,"Showing the latest 30 recorded days of "+series.points.length+". The best recorded load above uses the entire selected period.");
     bars(trend,recentPoints.map(x=>({label:x.date,value:x.load,text:measured(x.load)+" "+l.unit})));
    }
   }
   const recent=details(d,"Recent recorded sets");
   for(const e of g.recent)p(recent,e.date+" · "+e.reps+" reps"+(Number.isFinite(e.load)?" at "+e.load+" "+e.unit+" ("+e.basis+", "+e.side+")":""));
   if(g.sets>g.recent.length)p(recent,"Open your workout history to see all recorded sets.");
  }
 }
 if(!filter&&(t.nativeSets||t.typedStrengthSets)){
  const s=section(host,"Primary muscle references","Counts of matched recorded resistance repetition sets from native and structured workouts. A set can reference several muscles; these are not percentages or estimates of muscle growth. Secondary references are shown separately.");
  if(catalog!=="ready")p(s,"Exercise metadata is unavailable. No muscle attribution has been inferred.");
  else if(t.muscles.length){const d=details(s,"View muscle references");bars(d,t.muscles.map(m=>({label:m.name,value:m.sets,text:m.sets+" set"+(m.sets===1?"":"s")})));}
  else p(s,"No eligible primary-muscle references in this period.");
  if(t.secondaryMuscles.length){const d=details(s,"View secondary muscle references");bars(d,t.secondaryMuscles.map(m=>({label:m.name,value:m.sets,text:m.sets+" set"+(m.sets===1?"":"s")})));}
  if(t.nativeSets)p(s,(t.coverage.matched??0)+" of "+t.nativeSets+" repetition sets have a unique exact library-name or alias match. Unmatched, ambiguous and changed exercise identities are excluded from muscle counts.");
  if(t.typedStrengthSets)p(s,(t.typedMuscleCoverage.matched??0)+" of "+t.typedStrengthSets+" structured resistance repetition sets have a unique recorded exercise match.");
  link(s,"Find an exercise","../exercise-library/index.html");
 }
 if(t.comparableHeights.length){
  const s=section(host,"Comparable vertical jump results","Highest recorded countermovement jump height, separated by source workout prescription and unit. Measurement methods may differ; no estimated jump height from box or hurdle height.");
  const d=details(s,"View highest recorded heights");for(const x of t.comparableHeights.slice(0,100))p(d,x.name+" · "+x.program+": "+x.height+" "+x.unit+" on "+x.date+" ("+x.count+" comparable results)");
 }
 if(t.comparableResults.length){
  const s=section(host,"Comparable sprint results","Fastest recorded time at the same distance and source workout prescription, with the same time unit. Timing method and conditions may still differ.");
  const d=details(s,"View fastest recorded times");for(const x of t.comparableResults.slice(0,100))p(d,x.name+" · "+x.program+" · "+x.distance+" "+x.distanceUnit+": "+x.time+" "+x.timeUnit+" on "+x.date+" ("+x.count+" comparable results)");
  if(t.comparableResults.length>100)p(d,"More results are available in workout history.");
 }
 if(t.typed.length){
  const s=section(host,"Recent timed, distance and other structured results","Actual results are shown in their original units, not combined into one score.");
  const d=details(s,"View recent results");for(const e of t.typed){const row=el("div");p(row,e.date+" · "+e.name+" · "+e.measure+": "+(e.values.length?e.values.map(q=>q.label+" "+q.value.toLocaleString("en-US",{maximumFractionDigits:12})+(q.unit?" "+q.unit:"")).join(" · "):"Recorded without measurement"));if(e.reference)link(row,"View "+e.name+" in library","../exercise-library/index.html#"+e.reference);d.append(row);}
  if(t.typedResults>t.typed.length)p(d,"Open your workout history to see the remaining results.");
 }
}
function renderNutrition(host,n,end){
 nutritionBasics(host,n);if(n.status!=="ready")return;
 if(n.overview.metrics){const s=section(host,"Average logged amounts","Each average uses only logged days with all values available for that nutrient. Today is included if logged and may still be in progress. This is not total daily intake.");
  for(const [key,label,unit] of [["kcal","Calories","kcal"],["protein_g","Protein","g"],["carbs_g","Carbs","g"],["fat_g","Fat","g"]]){const m=n.overview.metrics[key];p(s,label+": "+(m.average===null?"Not available":number(m.average)+" "+unit)+" ("+m.days+" of "+n.overview.loggedDays+" logged days with known values)");}
  if(n.overview.confirmedMetrics){
   const confirmed=details(s,"Averages for days marked done");
   p(confirmed,"Only days you marked done with known values for the nutrient. Marking a day done does not verify nutritional adequacy.");
   for(const [key,label,unit] of [["kcal","Calories","kcal"],["protein_g","Protein","g"],["carbs_g","Carbs","g"],["fat_g","Fat","g"]]){
    const m=n.overview.confirmedMetrics[key];p(confirmed,label+": "+(m.average===null?"Not available":number(m.average)+" "+unit)+" ("+m.days+" of "+n.overview.confirmedDays+" days marked done with known values)");
   }
  }
  const trend=details(s,"View daily nutrient amounts");
  p(trend,"A logged day may still be in progress unless you mark it done. Unlogged days and unknown totals have no bar. A known subtotal is not the day's total.");
  const label=el("label","Nutrient"),choice=el("select");choice.id="progress-nutrient-choice";label.htmlFor=choice.id;
  const fields=[["kcal","Calories","kcal"],["protein_g","Protein","g"],["carbs_g","Carbs","g"],["fat_g","Fat","g"]];
  for(const [key,name] of fields){const o=el("option",name);o.value=key;choice.append(o);}trend.append(label,choice);
  const chart=el("div");chart.id="progress-nutrient-bars";trend.append(chart);
  const draw=()=>{chart.replaceChildren();const [,name,unit]=fields.find(f=>f[0]===choice.value);
   chart.append(el("h3",name+" by recorded day"));
   bars(chart,nutrientSeries(n.days,choice.value,end).map(r=>({label:r.date+(r.today?" (today)":"")+(r.status==="unlogged"?"":r.confirmed?" · marked done":" · not marked done"),value:r.value,text:r.status==="unlogged"?"No entries":r.status==="known"?number(r.value)+" "+unit:r.status==="partial"?number(r.subtotal)+" "+unit+" known; total unknown":"Not available"})));
  };choice.onchange=draw;draw();
 }else if(n.overview.loggedDays)p(host,"Calorie and macro tracking is off. You can change this in the food diary.");
 if(n.overview.loggedDays){const s=section(host,"Food history","A day without entries is not a day without food.");const d=details(s,"View daily food entries");for(const row of n.days){const line=el("div");line.append(el("h3",row.date));p(line,row.entries?row.entries+" food entries":"No entries");if(row.entries)p(line,row.confirmed?"Day marked done":"Day not marked done");
  if(row.summary){const v=row.summary.nutrients.kcal;p(line,v.total!==null?number(v.total)+" kcal":v.missingItems===row.summary.entryCount?"Calories not available":number(v.knownSubtotal)+" kcal from known entries; total unknown");}d.append(line);}}
 if(n.habits.done||n.habits.skip||n.habits["not-recorded"]){const s=section(host,"Nutrition habits","Check-ins are not food totals or a measure of adherence.");if(n.habits.done)p(s,n.habits.done+" marked done");if(n.habits.skip)p(s,n.habits.skip+" marked skipped");if(n.habits["not-recorded"])p(s,n.habits["not-recorded"]+" scheduled check-ins without a record");}
}
export function renderUnifiedProgress(host,periods,controls,renderGuides=()=>{}){
 const nav=el("div");nav.className="progress-subnav";nav.setAttribute("role","group");nav.setAttribute("aria-label","Progress views");host.append(nav);
 const rangeLabel=el("label","Date range"),range=el("select");range.id="unified-progress-range";rangeLabel.htmlFor=range.id;
 for(const [value,label] of [[7,"Last 7 days"],[30,"Last 30 days"],[90,"Last 90 days"],["all","All saved training"]]){const o=el("option",label);o.value=String(value);range.append(o);}host.append(rangeLabel,range);
 const panel=el("div");panel.id="unified-progress-panel";host.append(panel);
 const filter=/^#progress\/(BFIT-\d{5})$/.exec(location.hash)?.[1]??null;
 if(filter){const context=el("section");context.setAttribute("aria-label","Exercise history navigation");p(context,"You opened an exercise from the library. Training shows that exercise; Basics and Nutrition show your usual summaries.");link(context,"Show all progress","./index.html#progress");host.insertBefore(context,panel);}
 let selected=filter?"Training":"Basics";if(filter&&periods[90])range.value="90";let previousRange=range.value;const buttons=["Basics","Training","Nutrition"].map(label=>{const b=el("button",label);b.type="button";b.dataset.progressView=label;b.onclick=()=>{selected=label;draw();};nav.append(b);return b;});
 function draw(){const all=range.querySelector('option[value="all"]');all.hidden=selected!=="Training";all.disabled=selected!=="Training";if(selected!=="Training"&&range.value==="all")range.value=previousRange;if(range.value!=="all")previousRange=range.value;for(const b of buttons)b.setAttribute("aria-pressed",String(b.dataset.progressView===selected));panel.replaceChildren();const data=periods[range.value];
  if(!data){p(panel,"Progress records are unavailable. Check your saved records before retrying.");return;}
  p(panel,data.days==="all"?"All saved training through "+data.end:data.start+" to "+data.end);
  if(selected==="Basics"){trainingBasics(panel,data.training);nutritionBasics(panel,data.nutrition);const s=section(panel,"Training guides","Guide visits, check-ins and practice records have different meanings. Review them separately in Training.");const b=el("button","View guide progress");b.type="button";b.className="action secondary-action";b.onclick=()=>{selected="Training";draw();buttons[1].focus();};s.append(b);}
  else if(selected==="Training"){renderTraining(panel,data.training,data.catalog,filter);if(!filter)renderGuides(panel);}
  else renderNutrition(panel,data.nutrition,data.end);
 }
 range.onchange=draw;draw();
}
