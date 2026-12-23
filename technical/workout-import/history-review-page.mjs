// Isolated review UI. No account, entitlement, native workout or persistence writes.
import {beginHistoricalImport,previewHistoricalImportAction,confirmHistoricalImportAction,historicalImportProgress,exportHistoricalCheckpoint,restoreHistoricalCheckpoint,restartHistoricalReview} from './history-import-workflow.mjs';
import {clarificationExamples,previewTypedClarification} from './history-typed-clarification.mjs';
import {historicalExerciseSuggestions} from './history-exercise-mapping.mjs';
import {previewBoxNotation} from './history-conflict-review.mjs';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const add=(parent,tag,text,cls)=>{const e=node(tag,text,cls);parent.append(e);return e;};
const btn=(parent,text,fn,secondary=false)=>{const b=add(parent,'button',text,secondary?'secondary':undefined);b.type='button';b.addEventListener('click',()=>{try{fn()}catch(e){status(e.message)}});return b;};
const field=(p,label,tag='input')=>{const l=add(p,'label',label),el=add(l,tag);return el;};
const opts=(p,label,items)=>{const e=field(p,label,'select');for(const [v,t] of items){const o=add(e,'option',t);o.value=v;}return e;};
const check=(p,text,checked=false)=>{const l=add(p,'label',undefined,'check'),c=add(l,'input');c.type='checkbox';c.checked=checked;l.append(document.createTextNode(text));return c;};
const status=t=>{$('status').textContent=t};
const labels={'box-notation':'Box jump notation','load-unit':'Missing weight units','rep-segments':'Split repetitions','warmup-role':'Warm-up or working set','exercise-label':'Exercise names','missing-year':'Missing year','ordinal-height-in':'Set number : height in inches','reps-height-in':'Repetitions : height in inches','lb':'Pounds (lb)','kg':'Kilograms (kg)','one-set-segments':'One set with a break','separate-sets':'Separate sets','warmup':'Warm-up','working':'Working set','unknown':'Not sure','hold':'Keep unresolved'};
let catalog,state,pending=null,groupPage=0;const limit=25;
const getCatalog=async()=>{if(!catalog){const r=await fetch('../../exercise-library/catalog.json',{credentials:'same-origin'});if(!r.ok)throw Error('Exercise library unavailable');catalog=await r.json();}return catalog;};
const read=async(file,max)=>{if(!file||file.size<1||file.size>max)throw Error('Choose a nonempty file within the size limit');return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());};
async function start(){try{const f=$('history-file').files[0];if(f&&!/\.txt$/i.test(f.name))throw Error('Choose a .txt file');const typed=$('history-text').value; if(f&&typed.trim())throw Error('Choose a file or paste notes, not both');const text=f?await read(f,500000):typed;state=beginHistoricalImport(text,await getCatalog());if(state.status==='HOLD')throw Error(state.reason??'No reviewable text');$('intake').hidden=true;render();status('Review started. Nothing has been saved to workout history.');}catch(e){status(e.message)}}
$('start').addEventListener('click',start);
$('resume').addEventListener('click',async()=>{try{const f=$('resume-file').files[0];state=restoreHistoricalCheckpoint(await read(f,5000000),await getCatalog());$('intake').hidden=true;render();status('Review restored. Check your previous decisions before continuing.')}catch(e){status(e.message)}});
$('download').addEventListener('click',()=>{try{const data=exportHistoricalCheckpoint(state);const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=node('a');a.href=url;a.download='bfit-history-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Review checkpoint requested. Keep the downloaded file private.')}catch(e){status(e.message)}});
function displayGroup(parent,groups,draw){
 if(!groups.length){add(parent,'p','No groups in this stage.');return;}
 const g=opts(parent,'Choose a group to review',groups.map((x,i)=>[String(i),x.title+' ('+x.members.length+' entries)']));
 g.value=String(Math.min(groupPage,groups.length-1));g.onchange=()=>{groupPage=+g.value;render()};
 draw(parent,groups[+g.value]);
}
function scopeFields(parent,g){const scope=opts(parent,'Apply to',[['remaining','All remaining matches'],['one','One entry'],['selected','Selected entries']]);const details=add(parent,'details');add(details,'summary','Original entries and individual exceptions');const selected=[];const shown=g.members.slice(0,limit);for(const m of shown){const c=check(details,'Line '+m.line+': '+m.raw);selected.push([m.line,c]);}if(g.members.length>limit)add(details,'p','Showing first '+limit+' entries. Bulk applies to all remaining matches; choose individual line below.','muted');const single=opts(details,'Single entry',g.members.map(m=>[String(m.line),'Line '+m.line+': '+m.raw.slice(0,80)]));return ()=>({scope:scope.value,...(scope.value==='one'?{line:+single.value}:scope.value==='selected'?{lines:selected.filter(x=>x[1].checked).map(x=>x[0])}:{})});}
function showPreview(type,args,extra=null){
 pending=previewHistoricalImportAction(state,{expectedRevision:state.revision,type,args});
 const p=$('confirmation');p.replaceChildren();p.hidden=false;
 const h=add(p,'h2','Check before applying');h.id='confirmation-title';h.tabIndex=-1;
 const affected=pending.affected;
 if(type==='conflict'||type==='clarification'){
  add(p,'p',affected.length+' entries will change. Prior individual decisions remain unchanged unless explicitly selected.');
  const group=state.conflicts.groups.find(g=>g.key===args.groupKey);
  for(const d of affected.slice(0,limit)){
   const row=state.conflicts.review.rows[d.line-1];let meaning=labels[d.choice]??d.choice;
   if(group.type==='box-notation'&&d.choice!=='hold'){const v=previewBoxNotation(row,d.choice);meaning=v.reps===null?'Set '+v.ordinal+' at '+v.height.value+' inches; reps unknown':v.reps+' reps at '+v.height.value+' inches';}
   add(p,'div',row.raw+' → '+meaning,'row');
  }
 }else if(type==='mapping'){add(p,'p',affected.length+' headings will be mapped.');for(const d of affected.slice(0,limit))add(p,'div',d.original+' → '+d.canonicalName,'row');}
 else if(type==='build-draft'){add(p,'p',affected.sessions.length+' session drafts · '+affected.held.length+' held rows · '+affected.unselectedLines.length+' unselected rows. Nothing is saved.');}
 else add(p,'p','Continue to the next review stage.');
 if(Array.isArray(affected)&&affected.length>limit)add(p,'p','Showing '+limit+' of '+affected.length+' affected entries.','muted');
 const actions=add(p,'div',undefined,'actions');
 btn(actions,'Apply and continue',()=>{state=confirmHistoricalImportAction(state,pending,{}, {confirmed:true});pending=null;render();status('Review updated. No workout records saved.')});
 btn(actions,'Cancel',()=>{pending=null;p.hidden=true;status('No changes applied.')},true);
 h.focus();p.scrollIntoView({block:'nearest'});
}
function conflicts(parent){
 const groups=state.conflicts.groups.filter(g=>!['exercise-label','missing-year'].includes(g.type)).map(g=>({...g,title:(labels[g.type]??g.type)+' · '+(g.scope??'')}));
 add(parent,'h2','Clarify your notation');add(parent,'p','Review similar entries together. Exercise names and dates are checked in the next step.');
 displayGroup(parent,groups,(p,g)=>{
  const done=state.conflicts.decisions.filter(d=>d.groupKey===g.key).length;add(p,'p',done+' of '+g.members.length+' entries reviewed.','muted');
  const choice=opts(p,'Choose the meaning',g.options.map(v=>[v,labels[v]??v]));const scope=scopeFields(p,g);
  btn(p,'Preview selection',()=>showPreview('conflict',{groupKey:g.key,choice:choice.value,...scope()}));
  const typed=field(p,'Or explain what you meant','textarea');typed.maxLength=500;typed.placeholder='Describe your notation in your own words';
  const examples=add(p,'details');add(examples,'summary','Examples you can use');
  for(const e of clarificationExamples(g.type))btn(examples,e.text,()=>{typed.value=e.text;typed.focus()},true);
  btn(p,'Preview my explanation',()=>{const a={groupKey:g.key,text:typed.value,...scope()};const v=previewTypedClarification(state.conflicts,a);if(v.status==='MANUAL_REVIEW'){status('BFIT could not interpret that explanation. Your text is still here; choose a meaning above or revise it.');return;}showPreview('clarification',a)},true);
 });
 btn(parent,'Continue to exercises',()=>showPreview('begin-mapping',{}));
}
function mapping(parent){
 add(parent,'h2','Match your exercises');add(parent,'p','Choose the actual exercise you performed. Different equipment stays separate.');const groups=state.mapping.groups.map(g=>({...g,title:g.sourceHeading}));
 displayGroup(parent,groups,(p,g)=>{
  add(p,'p',state.mapping.mappings.filter(m=>g.members.some(x=>x.line===m.line)).length+' of '+g.members.length+' mapped.','muted');
  const q=field(p,'Search the BFIT exercise library');q.value=g.query;const choices=opts(p,'Select exercise',[]);const detail=add(p,'p','','muted');
  let matches=[];function update(){matches=historicalExerciseSuggestions(state.mapping.index,q.value);choices.replaceChildren();const blank=add(choices,'option','Choose an exercise');blank.value='';for(const m of matches){const o=add(choices,'option',m.name+' · '+m.match.replaceAll('-',' '));o.value=m.id;}detail.textContent='';}
  q.oninput=update;choices.onchange=()=>{detail.textContent=matches.find(m=>m.id===choices.value)?.equipment??''};update();
  const scope=scopeFields(p,g);btn(p,'Preview mapping',()=>showPreview('mapping',{groupKey:g.key,exerciseId:choices.value,...scope()}));
 });
 const dates=add(parent,'details');add(dates,'summary','Confirm workout dates');const dateInputs={};
 for(const r of state.conflicts.review.rows.filter(r=>r.kind==='date-candidate')){const d=field(dates,'Line '+r.line+': '+r.raw);d.type='date';dateInputs[r.line]=d;}
 const results=add(parent,'details');add(results,'summary','Select results and confirm resistance basis');const rows=state.conflicts.review.rows.filter(r=>['set-candidate','warmup-candidate','box-notation-candidate'].includes(r.kind));const selections={},basis={};
 const selectAll=check(results,'Select all candidate results (held items remain excluded)');
 selectAll.onchange=()=>Object.values(selections).forEach(c=>{c.checked=selectAll.checked});
 for(const r of rows){const box=add(results,'div',undefined,'row');selections[r.line]=check(box,'Line '+r.line+': '+r.raw);if(r.observation?.load)basis[r.line]=opts(box,'Resistance basis',[['','Not confirmed'],['combined','Total combined load'],['per-implement','Per dumbbell / implement'],['per-side','Per side'],['machine-display','Machine display']]);}
 btn(parent,'Preview historical workouts',()=>showPreview('build-draft',{approvedLines:Object.keys(selections).filter(l=>selections[l].checked).map(Number),dateByLine:Object.fromEntries(Object.entries(dateInputs).filter(([,e])=>e.value).map(([l,e])=>[l,e.value])),loadBasisByLine:Object.fromEntries(Object.entries(basis).filter(([,e])=>e.value).map(([l,e])=>[l,e.value]))}));
 btn(parent,'Return to notation review',()=>{if(window.confirm('Returning discards later exercise mappings. Continue?')){state=restartHistoricalReview(state,'conflicts');groupPage=0;render();}},true);
}
function draft(parent){
 add(parent,'h2','Review your historical workouts');const d=state.draft;add(parent,'p',d.sessions.length+' session drafts · '+d.held.length+' held rows · '+d.unselectedLines.length+' unselected rows.');
 const sections=add(parent,'details');add(sections,'summary','View session drafts');for(const s of d.sessions){add(sections,'h3',s.date+' · '+s.entries.length+' entries');for(const e of s.entries)add(sections,'div','Line '+e.sourceLine+' · '+(state.mapping.index.all.get(e.exerciseId)?.name??e.exerciseId)+' · '+(e.reps===null?'Reps unknown':e.reps+' reps')+(e.load?' · '+e.load.amount+' '+e.load.unit:''),'row');}
 const held=add(parent,'details');add(held,'summary','Held and unselected results');for(const h of d.held)add(held,'div','Line '+h.line+': '+h.reasons.join(', '),'row');for(const l of d.unselectedLines)add(held,'div','Line '+l+': not selected','row');
 add(parent,'p','Existing workout history is not connected in this candidate. Duplicate comparison and saving are unavailable.','muted');
 btn(parent,'Return to exercise and date review',()=>{if(window.confirm('Reopen the draft for changes?')){state=restartHistoricalReview(state,'mapping');render()}},true);
}
function render(){
 $('progress').hidden=false;$('review').hidden=false;$('checkpoint').hidden=false;$('confirmation').hidden=true;pending=null;
 const p=historicalImportProgress(state),steps={conflicts:'1 of 3 · Notation',mapping:'2 of 3 · Exercises and results',draft:'3 of 3 · Review draft'};
 $('progress').textContent=(steps[state.stage]??'Review')+' · '+p.candidateRows+' candidate results · '+p.conflictDecisions+' notation decisions · '+p.mappedHeadings+' mapped headings';
 const main=$('review');main.replaceChildren();
 if(state.stage==='conflicts')conflicts(main);else if(state.stage==='mapping')mapping(main);else if(state.stage==='draft')draft(main);else add(main,'p','This checkpoint requires an existing history connection that is not available here.');
 const raw=add(main,'details');add(raw,'summary','Unclassified source lines ('+p.unclassifiedLines.length+')');for(const l of p.unclassifiedLines.slice(0,limit))add(raw,'div','Line '+l+': '+state.conflicts.review.rows[l-1].raw,'source');if(p.unclassifiedLines.length>limit)add(raw,'p','First '+limit+' shown. All original lines are retained in your review checkpoint.','muted');
}
