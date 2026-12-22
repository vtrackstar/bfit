// Native HTML, existing design tokens, no new persistence or analytics writer.
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const section=(host,title,description)=>{const s=el("section");s.append(el("h2",title));if(description)s.append(el("p",description));host.append(s);return s;};
const p=(host,text)=>host.append(el("p",text));
const link=(host,text,href)=>{const a=el("a",text);a.className="action secondary-action";a.href=href;host.append(a);};
const details=(host,label)=>{const d=el("details");d.append(el("summary",label));host.append(d);return d;};
const number=x=>Number(x.toFixed(1)).toLocaleString("en-US");
const problem=(host,name,status)=>p(host,status==="review-required"?name+" records need review. Nothing has been changed.": "No "+name.toLowerCase()+" records saved yet.");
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
 if(n.overview.loggedDays)p(s,n.overview.loggedDays+" of "+n.overview.days+" days with food entries");
 if(n.habits.done)p(s,n.habits.done+" habit check-in"+(n.habits.done===1?"":"s")+" marked done");
 if(!n.overview.loggedDays&&!n.habits.done)p(s,"No food or completed habit check-ins in this period.");
 link(s,"Open nutrition","../nutrition/full-session-preview.html");
}
function renderTraining(host,t,catalog){
 trainingBasics(host,t);if(t.status!=="ready")return;
 if(t.active||t.nativeSets||t.typedResults||t.skipped){
  const s=section(host,"Recorded workout details");
  if(t.active)p(s,t.active+" in-progress workout"+(t.active===1?"":"s"));
  if(t.nativeSets)p(s,t.nativeSets+" recorded repetition sets");
  if(t.typedResults)p(s,t.typedResults+" recorded structured results");
  if(t.skipped)p(s,t.skipped+" skipped work items");
  if(t.unmeasured)p(s,t.unmeasured+" structured results without a numeric measurement");
 }
 if(t.programs.length){const s=section(host,"By program");for(const g of t.programs){const a=el("div");a.append(el("h3",g.name));p(a,[g.completed?g.completed+" completed":null,g.partial?g.partial+" partial":null,g.active?g.active+" in progress":null].filter(Boolean).join(" · "));s.append(a);}}
 if(t.exercises.length){
  const s=section(host,"Exercise history","Actual recorded repetitions and loads. Different load units, implement bases and sides remain separate.");
  for(const g of t.exercises){const d=details(s,g.name+" · "+g.sets+" sets");p(d,g.reps+" recorded repetitions");if(g.match!=="matched")p(d,"Library reference not confirmed: "+g.match.replaceAll("-"," ")+".");
   if(g.last)p(d,"Latest set: "+g.last.reps+" reps"+(g.last.load!==null?" at "+g.last.load+" "+g.last.unit+" ("+g.last.basis+", "+g.last.side+")":""));
   for(const l of g.loads)p(d,"Highest logged load in this period: "+number(l.highest)+" "+l.unit+" · "+l.basis+" · "+l.side+"; load × repetitions: "+number(l.volume)+" "+l.unit+"·reps ("+l.sets+" sets)");
  }
 }
 if(t.nativeSets){
  const s=section(host,"Primary muscle references","Counts of matched resistance sets that reference each primary muscle. A set can reference several muscles; these are not percentages or estimates of muscle growth.");
  if(catalog!=="ready")p(s,"Exercise metadata is unavailable. No muscle attribution has been inferred.");
  else if(t.muscles.length){const d=details(s,"View muscle references");for(const m of t.muscles)p(d,m.name+": "+m.sets+" set"+(m.sets===1?"":"s"));}
  else p(s,"No eligible primary-muscle references in this period.");
  p(s,(t.coverage.matched??0)+" of "+t.nativeSets+" repetition sets have a unique exact library-name or alias match. Unmatched, ambiguous and changed exercise identities are excluded from muscle counts.");
 }
 if(t.typed.length){
  const s=section(host,"Recent timed, distance and other structured results","Actual results are shown in their original units, not combined into one score.");
  const d=details(s,"View recent results");for(const e of t.typed){p(d,e.date+" · "+e.name+" · "+e.measure+": "+(e.values.length?e.values.map(q=>q.label+" "+number(q.value)+" "+q.unit).join(" · "):"Recorded without measurement"));}
  if(t.typedResults>t.typed.length)p(d,"Open your workout history to see the remaining results.");
 }
}
function renderNutrition(host,n){
 nutritionBasics(host,n);if(n.status!=="ready")return;
 if(n.overview.metrics){const s=section(host,"Average logged amounts","Each average uses only logged days with all values available for that nutrient. It is not total daily intake.");
  for(const [key,label,unit] of [["kcal","Calories","kcal"],["protein_g","Protein","g"],["carbs_g","Carbs","g"],["fat_g","Fat","g"]]){const m=n.overview.metrics[key];p(s,label+": "+(m.average===null?"Not available":number(m.average)+" "+unit)+" ("+m.days+" of "+n.overview.loggedDays+" logged days with known values)");}
 }else if(n.overview.loggedDays)p(host,"Calorie and macro tracking is off. You can change this in the food diary.");
 if(n.overview.loggedDays){const s=section(host,"Food history","A day without entries is not a day without food.");const d=details(s,"View daily food entries");for(const row of n.days){const line=el("div");line.append(el("h3",row.date));p(line,row.entries?row.entries+" food entries":"No entries");
  if(row.summary){const v=row.summary.nutrients.kcal;p(line,v.total!==null?number(v.total)+" kcal":v.missingItems===row.summary.entryCount?"Calories not available":number(v.knownSubtotal)+" kcal from known entries; total unknown");}d.append(line);}}
 if(n.habits.done||n.habits.skip||n.habits["not-recorded"]){const s=section(host,"Nutrition habits","Check-ins are not food totals or a measure of adherence.");if(n.habits.done)p(s,n.habits.done+" marked done");if(n.habits.skip)p(s,n.habits.skip+" marked skipped");if(n.habits["not-recorded"])p(s,n.habits["not-recorded"]+" scheduled check-ins without a record");}
}
export function renderUnifiedProgress(host,periods,controls,renderGuides=()=>{}){
 const nav=el("div");nav.className="progress-subnav";nav.setAttribute("role","group");nav.setAttribute("aria-label","Progress views");host.append(nav);
 const rangeLabel=el("label","Date range"),range=el("select");range.id="unified-progress-range";rangeLabel.htmlFor=range.id;
 for(const [value,label] of [[7,"Last 7 days"],[30,"Last 30 days"]]){const o=el("option",label);o.value=String(value);range.append(o);}host.append(rangeLabel,range);
 const panel=el("div");panel.id="unified-progress-panel";host.append(panel);
 let selected="Basics";const buttons=["Basics","Training","Nutrition"].map(label=>{const b=el("button",label);b.type="button";b.dataset.progressView=label;b.onclick=()=>{selected=label;draw();};nav.append(b);return b;});
 function draw(){for(const b of buttons)b.setAttribute("aria-pressed",String(b.dataset.progressView===selected));panel.replaceChildren();const data=periods[range.value];
  if(!data){p(panel,"Progress records are unavailable. Check your saved records before retrying.");return;}
  p(panel,data.start+" to "+data.end);
  if(selected==="Basics"){trainingBasics(panel,data.training);nutritionBasics(panel,data.nutrition);const s=section(panel,"Training guides","Guide visits, check-ins and practice records have different meanings. Review them separately in Training.");const b=el("button","View guide progress");b.type="button";b.className="action secondary-action";b.onclick=()=>{selected="Training";draw();buttons[1].focus();};s.append(b);}
  else if(selected==="Training"){renderTraining(panel,data.training,data.catalog);renderGuides(panel);}
  else renderNutrition(panel,data.nutrition);
 }
 range.onchange=draw;draw();
}
