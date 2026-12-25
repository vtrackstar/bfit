// Isolated review UI. Optional private checkpoint persistence; no account, entitlement or native workout writes.
import {beginHistoricalImport,previewHistoricalImportAction,confirmHistoricalImportAction,historicalImportProgress,exportHistoricalCheckpoint,restoreHistoricalCheckpoint,restartHistoricalReview} from './history-import-workflow.mjs';
import {clarificationExamples,previewTypedClarification} from './history-typed-clarification.mjs';
import {historicalExerciseSuggestions} from './history-exercise-mapping.mjs';
import {previewBoxNotation} from './history-conflict-review.mjs';
import {previewDuplicateMerge} from './history-duplicate-review.mjs';
import {validateHistoricalComparisonSnapshot} from './history-comparison-snapshot.mjs';
import {readLocalHistoricalReview,saveLocalHistoricalReview,discardLocalHistoricalReview} from './history-local-review-store.mjs';
import {readRehearsalHistoricalLedger,appendRehearsalHistoricalLedger} from './history-ledger-rehearsal-store.mjs';
import {historicalLedgerComparison,historicalContinuationAvailability} from './history-ledger-candidate.mjs';
import {previewIntegratedHistoricalSave,buildIntegratedHistoricalViews} from './history-integration-candidate.mjs';
const $=id=>document.getElementById(id);
const connectedMode=document.documentElement.dataset.bfitHistoryMode==="connected";
let connectedAvailability=null,connectedBusy=false;
async function connectedCall(action,args={}){
 const r=await fetch("/bfit/api/connected-history",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,args})});
 if(!r.ok)throw Error("Account history unavailable. Sign in or review current Plus access and permissions.");
 return r.json();
}
async function connectedSummary(){
 if(!$("connected-summary"))return;
 try{const v=await connectedCall("summary");if(v.status!=="history-ready")throw Error("hold");$("connected-counts").textContent=v.progress.sessions+" imported workouts · "+v.progress.recordedDays+" training days · "+v.progress.results+" recorded results";}catch{$("connected-counts").textContent="Account history unavailable. No changes made.";}
}

const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const add=(parent,tag,text,cls)=>{const e=node(tag,text,cls);parent.append(e);return e;};
const btn=(parent,text,fn,secondary=false)=>{const b=add(parent,'button',text,secondary?'secondary':undefined);b.type='button';b.addEventListener('click',()=>{try{fn()}catch(e){status(e.message)}});return b;};
let fieldId=0;
const field=(p,label,tag='input')=>{const l=add(p,'label',label),el=add(p,tag);el.id='history-field-'+(++fieldId);l.htmlFor=el.id;return el;};
const opts=(p,label,items)=>{const e=field(p,label,'select');for(const [v,t] of items){const o=add(e,'option',t);o.value=v;}return e;};
const check=(p,text,checked=false)=>{const l=add(p,'label',undefined,'check'),c=add(l,'input');c.type='checkbox';c.checked=checked;l.append(document.createTextNode(text));return c;};
const status=t=>{$('status').textContent=t};
const comparisonContext=()=>comparison?{historyRevision:comparison.historyRevision,existing:comparison.existing}:{};
const labels={'box-notation':'Box jump notation','load-unit':'Missing weight units','rep-segments':'Split repetitions','warmup-role':'Warm-up or working set','exercise-label':'Exercise names','missing-year':'Missing year','ordinal-height-in':'Set number : height in inches','reps-height-in':'Repetitions : height in inches','lb':'Pounds (lb)','kg':'Kilograms (kg)','one-set-segments':'One set with a break','separate-sets':'Separate sets','warmup':'Warm-up','working':'Working set','unknown':'Not sure','hold':'Keep unresolved'};
let catalog,state,pending=null,groupPage=0,comparison=null,rehearsalLedger=null,rehearsalBusy=false,rehearsalSaved=false;const limit=25;
let draftEdits={dates:{},basis:{},selected:{}};
function restoreEdits(s,raw){const out={dates:{},basis:{},selected:{}};if(s.stage!=='mapping'||!raw||typeof raw!=='object')return out;for(const r of s.conflicts.review.rows){const l=r.line;if(r.kind==='date-candidate'&&typeof raw.dates?.[l]==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.dates[l]))out.dates[l]=raw.dates[l];if(['set-candidate','warmup-candidate','box-notation-candidate'].includes(r.kind)){if(typeof raw.selected?.[l]==='boolean')out.selected[l]=raw.selected[l];if(r.observation?.load&&['combined','per-implement','per-side','machine-display'].includes(raw.basis?.[l]))out.basis[l]=raw.basis[l];}}return out;}
let localVersion=0,localHasDraft=false,localEnabled=false,localAvailable=false,localBusy=false,localQueue=Promise.resolve();
const localStatus=t=>{$('local-status').textContent=t};
function localControls(){
 $('local-resume').hidden=!(localAvailable&&localHasDraft&&!state);
 $('local-enable').hidden=!(localAvailable&&state?.status==='REVIEW_REQUIRED'&&!rehearsalSaved&&!localEnabled&&!localHasDraft);
 $('local-discard').hidden=!(localAvailable&&(localHasDraft||localEnabled));
 for(const id of ['local-resume','local-enable','local-discard'])$(id).disabled=localBusy;
}
async function inspectLocal(){
 try{const r=await readLocalHistoricalReview();localVersion=r.version;localHasDraft=r.payload!==null;localAvailable=true;localStatus(localHasDraft?'A private review is saved in this browser. Resume it or delete it before saving another.':'No review saved here. Local recovery is optional.');}
 catch{localAvailable=false;localStatus('Local storage is unavailable. You can still download a review checkpoint.');}
 localControls();
}
function checkpointPayload(){
 return JSON.stringify({...JSON.parse(exportHistoricalCheckpoint(state)),uiEdits:state.stage==='mapping'?draftEdits:undefined,comparisonMode:state.stage==='duplicates'?(connectedMode?'connected':rehearsalLedger?'rehearsal':'snapshot'):undefined});
}
function queueLocalSave(){
 localControls();
 if(!localEnabled||state?.status!=='REVIEW_REQUIRED')return localQueue;
 let data;
 try{data=checkpointPayload()}catch(e){localStatus('Review could not be prepared for storage: '+e.message);return localQueue;}
 localStatus('Saving review on this device…');
 localQueue=localQueue.then(async()=>{
  if(!localEnabled)return;
  try{const next=await saveLocalHistoricalReview(data,localVersion);localVersion=next.version;localHasDraft=true;localStatus('Review saved on this device. No workout history has been saved.');}
  catch(e){localEnabled=false;localAvailable=false;localStatus('Automatic recovery stopped: '+e.message+' Download a review checkpoint to keep your current changes.');}
  finally{localControls();}
 });
 return localQueue;
}
$('local-enable').onclick=async()=>{if(!state||localBusy||localHasDraft)return;localBusy=true;localControls();try{localEnabled=true;await queueLocalSave();}finally{localBusy=false;localControls();}};
$('local-resume').onclick=async()=>{
 if(localBusy||state)return;localBusy=true;localControls();
 try{
  const r=await readLocalHistoricalReview();if(!r.payload)throw Error('Saved review no longer exists');
  const restored=await restoreReviewPayload(r.payload);
  state=restored.state;comparison=restored.comparison;rehearsalLedger=restored.ledger;draftEdits=restored.edits;localVersion=r.version;localHasDraft=true;localEnabled=true;$('intake').hidden=true;render();localStatus('Saved review resumed. Your notes remain on this device.');
 }catch(e){localStatus('Could not resume saved review: '+e.message+' The stored copy was not deleted.');}
 finally{localBusy=false;localControls();}
};
$('local-discard').onclick=async()=>{
 if(localBusy||!window.confirm('Delete the saved review from this browser? Open review changes remain in memory. Downloaded copies are not deleted.'))return;
 localBusy=true;localControls();localEnabled=false;
 try{await localQueue;const r=await discardLocalHistoricalReview(localVersion);localVersion=r.version;localHasDraft=false;localStatus('Saved review deleted from this browser. Automatic recovery is off.');}
 catch(e){localAvailable=false;localStatus('Could not delete saved review: '+e.message+' Reload to check the current saved copy.');}
 finally{localBusy=false;localControls();}
};
if(connectedMode){$('local-review').hidden=true;void connectedSummary();}else void inspectLocal();
const getCatalog=async()=>{if(!catalog){const r=await fetch('../../exercise-library/catalog.json',{credentials:'same-origin'});if(!r.ok)throw Error('Exercise library unavailable');catalog=await r.json();}return catalog;};
const read=async(file,max)=>{if(!file||file.size<1||file.size>max)throw Error('Choose a nonempty file within the size limit');return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());};
async function restoreReviewPayload(serialized){
 const cp=JSON.parse(serialized),cat=await getCatalog();
 const at=cp.events?.findIndex(e=>e.type==='begin-duplicates')??-1;
 let restored,context=null,ledger=null;
 if(at>=0&&$('restart-duplicates').checked){
  // User explicitly requested discarding duplicate decisions, not earlier review.
  restored=restoreHistoricalCheckpoint(JSON.stringify({...cp,events:cp.events.slice(0,at)}),cat);
 }else if(at>=0){
  if(connectedMode){const r=await connectedCall('compare',{sourceText:cp.sourceText});context=r.context;connectedAvailability=r.availability;}
  else if(cp.comparisonMode==='rehearsal'){
   if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('Local rehearsal recovery is unavailable here');
   ledger=await readRehearsalHistoricalLedger();context=historicalLedgerComparison(ledger);
  }else if(cp.comparisonMode==='snapshot'){
   const file=$('resume-comparison').files[0];
   if(!file)throw Error('Select the original comparison snapshot in resume options, or explicitly restart duplicate review');
   context=validateHistoricalComparisonSnapshot(JSON.parse(await read(file,5000000)));
  }else throw Error('Older duplicate checkpoint: explicitly restart duplicate review');
  restored=restoreHistoricalCheckpoint(serialized,cat,context);
 }else restored=restoreHistoricalCheckpoint(serialized,cat);
 return {state:restored,comparison:context,ledger,edits:restoreEdits(restored,cp.uiEdits)};
}

async function start(){try{const f=$('history-file').files[0];if(f&&!/\.txt$/i.test(f.name))throw Error('Choose a .txt file');const typed=$('history-text').value; if(f&&typed.trim())throw Error('Choose a file or paste notes, not both');const text=f?await read(f,500000):typed;state=beginHistoricalImport(text,await getCatalog());draftEdits={dates:{},basis:{},selected:{}};if(state.status==='HOLD')throw Error(state.reason??'No reviewable text');$('intake').hidden=true;render();status('Review started. Nothing has been saved to workout history.');}catch(e){status(e.message)}}
$('start').addEventListener('click',start);
$('resume').addEventListener('click',async()=>{try{const f=$('resume-file').files[0];const serialized=await read(f,5000000);const restored=await restoreReviewPayload(serialized);state=restored.state;comparison=restored.comparison;rehearsalLedger=restored.ledger;draftEdits=restored.edits;$('intake').hidden=true;render();status('Review restored. Check your previous decisions before continuing.')}catch(e){status(e.message)}});
$('download').addEventListener('click',()=>{try{const data=checkpointPayload();if(new TextEncoder().encode(data).length>5000000)throw Error('Review file exceeds the checkpoint size limit');const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=node('a');a.href=url;a.download='bfit-history-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Review checkpoint requested. Keep the downloaded file private.')}catch(e){status(e.message)}});
function displayGroup(parent,groups,draw){
 if(!groups.length){add(parent,'p','No groups in this stage.');return;}
 const g=opts(parent,'Choose a group to review',groups.map((x,i)=>[String(i),x.title+' ('+x.members.length+' entries)']));
 g.value=String(Math.min(groupPage,groups.length-1));g.onchange=()=>{groupPage=+g.value;render()};
 draw(parent,groups[+g.value]);
}
function scopeFields(parent,g){const scope=opts(parent,'Apply to',[['remaining','All remaining matches'],['one','One entry'],['selected','Selected entries']]);const details=add(parent,'details');add(details,'summary','Original entries and individual exceptions');const selected=[];for(const m of g.members){const c=check(details,'Line '+m.line+': '+m.raw);selected.push([m.line,c]);}const single=opts(details,'Single entry',g.members.map(m=>[String(m.line),'Line '+m.line+': '+m.raw.slice(0,80)]));return ()=>({scope:scope.value,...(scope.value==='one'?{line:+single.value}:scope.value==='selected'?{lines:selected.filter(x=>x[1].checked).map(x=>x[0])}:{})});}
function showPreview(type,args,extra=null){
 pending=previewHistoricalImportAction(state,{expectedRevision:state.revision,type,args},comparisonContext());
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
 }else if(type==='manual-correction'){const r=affected.corrected;add(p,'p','Original line '+r.line+': '+affected.original,'source');add(p,'p','New classification: '+r.kind.replaceAll('-',' '));if(r.label)add(p,'p','Exercise label: '+r.label);if(r.observation){const o=r.observation;add(p,'p',o.count+' sets · '+(o.reps===null?'Reps not recorded':o.reps+' reps')+' · '+o.manualRole+(o.load?' · '+o.load.amount+' '+o.load.unit+' ('+o.load.basis+')':'')+(o.height?' · '+o.height.value+' '+o.height.unit+' height':''));add(p,'p','Date line '+r.dateLine+' · exercise heading line '+r.exerciseLine);}add(p,'p','The original source text remains unchanged.');}else if(type==='mapping'){add(p,'p',affected.length+' headings will be mapped.');for(const d of affected.slice(0,limit))add(p,'div',d.original+' → '+d.canonicalName,'row');}
 else if(type==='build-draft'){add(p,'p',affected.sessions.length+' session drafts · '+affected.held.length+' held rows · '+affected.unselectedLines.length+' unselected rows. Nothing is saved.');}
 else if(type==='begin-duplicates'){add(p,'p',affected.groups.length+' possible matches against the selected comparison file · '+affected.incomingPairs.length+' repeated incoming pairs. This is not a live history check.');}
 else if(type==='incoming-duplicate'){add(p,'p','Repeated incoming workouts: '+affected.kept.length+' retained, '+affected.excluded.length+' excluded, '+affected.held.length+' held. Existing history conflicts still require review.');for(const [label,lines] of [['Retain',affected.kept],['Exclude',affected.excluded],['Hold',affected.held]])for(const line of lines)add(p,'div',label+' source date line '+line,'row');}
 else if(type==='duplicate'){add(p,'p',affected.length+' workout decisions will change. No existing workouts are edited.');for(const d of affected)add(p,'div','Source date line '+d.sourceDateLine+' → '+(duplicateLabels[d.choice]??d.choice),'row');}
 else add(p,'p','Continue to the next review stage.');
 if(Array.isArray(affected)&&affected.length>limit&&type!=='duplicate'){const all=add(p,'details');add(all,'summary','Inspect all '+affected.length+' affected entries');for(const d of affected){const row=state.conflicts.review.rows[d.line-1];add(all,'div','Line '+d.line+': '+(row?.raw??d.original??'')+' → '+(d.canonicalName??labels[d.choice]??d.choice),'row');}}
 const actions=add(p,'div',undefined,'actions');
 btn(actions,'Apply and continue',()=>{state=confirmHistoricalImportAction(state,pending,comparisonContext(), {confirmed:true});pending=null;render();status('Review updated. No workout records saved.')});
 btn(actions,'Cancel',()=>{pending=null;p.hidden=true;status('No changes applied.')},true);
 h.focus();p.scrollIntoView({block:'nearest'});
}
function manualReview(parent){
 const panel=add(parent,'details');add(panel,'summary','Correct an unclassified line manually');
 add(panel,'p','Use the source-line search below to find the line number. Only enter results you can confirm. Do not guess missing values.');
 const line=field(panel,'Source line number');line.type='number';line.min='1';line.max=String(state.conflicts.review.rows.length);
 const form=add(panel,'div');
 btn(panel,'Load source line for correction',()=>{
  form.replaceChildren();
  const r=state.conflicts.review.rows[Number(line.value)-1];if(!r||!(r.kind==='unclassified'||r.manualOriginal?.kind==='unclassified'))throw Error('Choose an unclassified or manually corrected line');
  add(form,'p','Line '+r.line+': '+r.raw,'source');
  const kind=opts(form,'Classify this line',[['note','Note only'],['exercise','Exercise heading'],['result','Recorded result'],...(r.manualOriginal?[['restore','Restore original classification']]:[])]);
  const extra=add(form,'div');
  const dates=state.conflicts.review.rows.filter(x=>x.kind==='date-candidate'&&x.line<r.line);
  const date=dates.at(-1);
  function fields(){
   extra.replaceChildren();
   if(kind.value==='note'||kind.value==='restore'){btn(extra,'Preview manual correction',()=>showPreview('manual-correction',{line:r.line,kind:kind.value}));return;}
   if(!date){add(extra,'p','No preceding date heading. Leave this line unclassified until a valid date can be confirmed.');return;}
   add(extra,'p','Source date heading: line '+date.line+' · '+date.raw,'source');
   if(kind.value==='exercise'){
    const label=field(extra,'Exercise name as performed');label.value=r.manualConfirmed&&r.label?r.label:'';
    btn(extra,'Preview manual correction',()=>showPreview('manual-correction',{line:r.line,kind:'exercise',dateLine:date.line,label:label.value}));return;
   }
   const headings=state.conflicts.review.rows.filter(x=>x.kind==='exercise-candidate'&&x.dateLine===date.line&&x.line<r.line);
   const heading=opts(extra,'Exercise heading',[['','Choose the actual exercise'],...headings.map(x=>[String(x.line),'Line '+x.line+': '+x.raw])]);
   const sets=field(extra,'Number of identical sets');sets.type='number';sets.min='1';sets.max='100';sets.value='1';
   const reps=field(extra,'Repetitions per set (blank if not recorded)');reps.type='number';reps.min='1';reps.max='1000';
   const side=opts(extra,'Repetition convention',[['','Total / unspecified'],['per-leg','Per leg'],['per-arm','Per arm'],['per-side','Per side']]);
   const role=opts(extra,'Set role',[['unknown','Not recorded'],['working','Working'],['warmup','Warm-up']]);
   const load=field(extra,'Recorded resistance (optional)');load.type='number';load.min='0';load.step='any';
   const unit=opts(extra,'Resistance unit',[['','Choose unit'],['lb','Pounds'],['kg','Kilograms']]);
   const basis=opts(extra,'Resistance basis',[['','Choose convention'],['combined','Total combined'],['per-implement','Per dumbbell / implement'],['per-side','Per side'],['machine-display','Machine display']]);
   const height=field(extra,'Recorded height (optional)');height.type='number';height.min='0';height.step='any';
   const heightUnit=opts(extra,'Height unit',[['','Choose unit'],['in','Inches'],['cm','Centimeters'],['m','Meters']]);
   btn(extra,'Preview manual correction',()=>showPreview('manual-correction',{line:r.line,kind:'result',dateLine:date.line,exerciseLine:Number(heading.value),count:Number(sets.value),reps:reps.value===''?null:Number(reps.value),sideBasis:side.value||null,role:role.value,load:load.value===''?null:{amount:Number(load.value),unit:unit.value,basis:basis.value},height:height.value===''?null:{value:Number(height.value),unit:heightUnit.value}}));
  }
  kind.onchange=fields;fields();
 });
 const corrected=state.conflicts.review.rows.filter(r=>r.manualConfirmed);
 if(corrected.length){const history=add(panel,'details');add(history,'summary','Manually corrected lines ('+corrected.length+')');for(const r of corrected)add(history,'p','Line '+r.line+' · '+r.kind.replaceAll('-',' ')+' · '+r.raw,'source');}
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
 manualReview(parent);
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
 const dates=add(parent,'details');add(dates,'summary','Confirm workout dates');const dateInputs={},dateSelections={};
 const dateRows=state.conflicts.review.rows.filter(r=>r.kind==='date-candidate');
 const fullDates=dateRows.filter(r=>r.date.year!==null&&r.date.flags.length===0);
 const dateISO=(year,m,d)=>String(year).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
 const setDate=(line,value)=>{dateInputs[line].value=value;draftEdits.dates[line]=dateInputs[line].value;};
 add(dates,'p','Confirm the dates as written, or select yearless entries that share the same year. Review unusual date notation individually.','muted');
 btn(dates,'Confirm all clear four-digit dates',()=>{let n=0;for(const r of fullDates){if(!dateInputs[r.line].value){setDate(r.line,dateISO(r.date.year,r.date.month,r.date.day));n++;}}status(n+' clear dates filled. Existing corrections were kept.');void queueLocalSave();},true);
 const year=field(dates,'Year for selected yearless dates');year.type='number';year.min='1900';year.max='2100';year.placeholder='e.g. 2024';
 btn(dates,'Fill year for selected dates',()=>{const y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2100)throw Error('Enter a year between 1900 and 2100');let n=0;for(const r of dateRows){if(dateSelections[r.line]?.checked&&!dateInputs[r.line].value){const iso=dateISO(y,r.date.month,r.date.day);const d=new Date(iso);if(!Number.isNaN(+d)&&d.toISOString().slice(0,10)===iso){setDate(r.line,iso);n++;}}}status(n+' selected dates filled. Invalid or previously confirmed dates were left unchanged.');void queueLocalSave();},true);
 for(const r of dateRows){
  const box=add(dates,'div',undefined,'row');
  if(r.date.flags.includes('year-missing')&&!r.date.flags.includes('invalid-calendar-date'))dateSelections[r.line]=check(box,'Include this date in the selected-year rule');
  const d=field(box,'Line '+r.line+': '+r.raw);d.type='date';d.value=draftEdits.dates[r.line]??'';d.onchange=()=>{draftEdits.dates[r.line]=d.value;void queueLocalSave();};dateInputs[r.line]=d;
  if(r.date.flags.length)add(box,'p','Needs review: '+r.date.flags.join(', ').replaceAll('-',' '),'muted');
 }
 const results=add(parent,'details');add(results,'summary','Select results and confirm resistance basis');const rows=state.conflicts.review.rows.filter(r=>['set-candidate','warmup-candidate','box-notation-candidate'].includes(r.kind));const selections={},basis={};
 const selectAll=check(results,'Select all candidate results (held items remain excluded)',rows.length>0&&rows.every(r=>draftEdits.selected[r.line]));
 const basisChoices=[['','Not confirmed'],['combined','Total combined load'],['per-implement','Per dumbbell / implement'],['per-side','Per side'],['machine-display','Machine display']];
 const loadGroups=new Map();
 for(const r of rows.filter(r=>r.observation?.load&&!r.observation.load.basis)){const heading=state.conflicts.review.rows[r.exerciseLine-1]?.raw??'Unknown exercise';if(!loadGroups.has(heading))loadGroups.set(heading,[]);loadGroups.get(heading).push(r.line);}
 if(loadGroups.size){
  const group=opts(results,'Resistance basis for similar exercise entries',[['','Choose exercise heading'],...[...loadGroups].map(([h,ls])=>[h,h+' ('+ls.length+' results)'])]);
  const bulk=opts(results,'Resistance basis to apply',basisChoices);
  btn(results,'Fill remaining resistance basis for this exercise',()=>{if(!loadGroups.has(group.value)||!bulk.value)throw Error('Choose an exercise heading and resistance basis');let n=0;for(const l of loadGroups.get(group.value)){if(!basis[l].value){basis[l].value=bulk.value;draftEdits.basis[l]=bulk.value;n++;}}status(n+' resistance bases filled. Individual corrections were kept.');void queueLocalSave();},true);
 }
 selectAll.onchange=()=>{for(const [l,c] of Object.entries(selections)){c.checked=selectAll.checked;draftEdits.selected[l]=c.checked}void queueLocalSave();};
 for(const r of rows){const box=add(results,'div',undefined,'row');const cb=check(box,'Line '+r.line+': '+r.raw,!!draftEdits.selected[r.line]);selections[r.line]=cb;cb.onchange=()=>{draftEdits.selected[r.line]=cb.checked;selectAll.checked=rows.every(r=>draftEdits.selected[r.line]);selectAll.indeterminate=!selectAll.checked&&rows.some(r=>draftEdits.selected[r.line]);void queueLocalSave();};if(r.observation?.load?.basis)add(box,'p','Confirmed resistance basis: '+r.observation.load.basis,'muted');else if(r.observation?.load){const b=opts(box,'Resistance basis',basisChoices);b.value=draftEdits.basis[r.line]??'';b.onchange=()=>{draftEdits.basis[r.line]=b.value;void queueLocalSave();};basis[r.line]=b;}}
 if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
  const resume=add(results,'button','Select only previously unresolved results (rehearsal)');resume.type='button';resume.className='secondary';
  resume.onclick=async()=>{resume.disabled=true;try{
   const ledger=await readRehearsalHistoricalLedger(),availability=historicalContinuationAvailability(ledger,state.sourceText);
   if(!availability.root)throw Error('No earlier rehearsal import of this exact source');
   const allowed=new Set(availability.availableLines);
   for(const [l,cb] of Object.entries(selections)){cb.checked=allowed.has(+l);draftEdits.selected[l]=cb.checked;}
   selectAll.checked=rows.length>0&&rows.every(r=>draftEdits.selected[r.line]);selectAll.indeterminate=!selectAll.checked&&rows.some(r=>draftEdits.selected[r.line]);
   status(Object.values(selections).filter(cb=>cb.checked).length+' previously unresolved candidate lines selected. '+availability.acceptedLines.length+' already imported source lines excluded. Confirm dates, exercises and resistance before proceeding.');void queueLocalSave();
  }catch(e){status(e.message)}finally{resume.disabled=false}};
 }
 btn(parent,'Preview historical workouts',()=>showPreview('build-draft',{approvedLines:Object.keys(selections).filter(l=>selections[l].checked).map(Number),dateByLine:Object.fromEntries(Object.entries(dateInputs).filter(([,e])=>e.value).map(([l,e])=>[l,e.value])),loadBasisByLine:Object.fromEntries(Object.entries(basis).filter(([,e])=>e.value).map(([l,e])=>[l,e.value]))}));
 btn(parent,'Return to notation review',()=>{if(window.confirm('Returning discards later exercise mappings. Continue?')){state=restartHistoricalReview(state,'conflicts');draftEdits={dates:{},basis:{},selected:{}};groupPage=0;render();}},true);
}
function draft(parent){
 add(parent,'h2','Review your historical workouts');const d=state.draft;add(parent,'p',d.sessions.length+' session drafts · '+d.held.length+' held rows · '+d.unselectedLines.length+' unselected rows.');
 const sections=add(parent,'details');add(sections,'summary','View session drafts');for(const s of d.sessions){add(sections,'h3',s.date+' · '+s.entries.length+' entries');for(const e of s.entries)add(sections,'div','Line '+e.sourceLine+' · '+(state.mapping.index.all.get(e.exerciseId)?.name??e.exerciseId)+' · '+(e.reps===null?'Reps unknown':e.reps+' reps')+(e.load?' · '+e.load.amount+' '+e.load.unit:''),'row');}
 const held=add(parent,'details');add(held,'summary','Held and unselected results');for(const h of d.held)add(held,'div','Line '+h.line+': '+h.reasons.join(', '),'row');for(const l of d.unselectedLines)add(held,'div','Line '+l+': not selected','row');
 if(connectedMode){
  add(parent,'p','Compare these workouts with your account history before saving.');
  const b=add(parent,'button','Compare with my training history');b.type='button';b.onclick=async()=>{b.disabled=true;try{const r=await connectedCall('compare',{sourceText:state.sourceText});if(r.status!=="comparison-ready")throw Error("Comparison unavailable");comparison=r.context;connectedAvailability=r.availability;showPreview('begin-duplicates',{historyRevision:comparison.historyRevision});}catch(e){status(e.message)}finally{b.disabled=false}};
  btn(parent,'Return to exercise and date review',()=>{if(window.confirm('Reopen the draft for changes?')){state=restartHistoricalReview(state,'mapping');render()}},true);return;
 }
 add(parent,'p','Live history is not connected in this candidate. You can test duplicate review against a comparison snapshot; nothing will be saved.','muted');
 const comparisonPanel=add(parent,'details');add(comparisonPanel,'summary','Compare with a history snapshot (review only)');
 add(comparisonPanel,'p','Use a compatible comparison JSON file. This is a development review, not a live account connection.');
 const file=field(comparisonPanel,'Choose comparison snapshot');file.type='file';file.accept='.json,application/json';
 const load=add(comparisonPanel,'button','Load comparison and preview');load.type='button';load.addEventListener('click',async()=>{try{const raw=await read(file.files[0],5000000);rehearsalLedger=null;comparison=validateHistoricalComparisonSnapshot(JSON.parse(raw));showPreview('begin-duplicates',{historyRevision:comparison.historyRevision});}catch(e){status(e.message)}});

 // A localhost-only rehearsal is deliberately separate from the uploaded snapshot path.
 if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
  const rehearsal=add(parent,'details');add(rehearsal,'summary','Test final import (local rehearsal only)');
  add(rehearsal,'p','This writes reviewed results into a separate development database on this browser. It does not save to BFIT, an account or a subscription. Use synthetic test data only.');
  const start=add(rehearsal,'button','Compare with rehearsal history');start.type='button';
  start.onclick=async()=>{start.disabled=true;try{rehearsalLedger=await readRehearsalHistoricalLedger();comparison=historicalLedgerComparison(rehearsalLedger);showPreview('begin-duplicates',{historyRevision:comparison.historyRevision});}catch(e){rehearsalLedger=null;comparison=null;status(e.message)}finally{start.disabled=false}};
 }
 btn(parent,'Return to exercise and date review',()=>{if(window.confirm('Reopen the draft for changes?')){state=restartHistoricalReview(state,'mapping');render()}},true);
}
const duplicateLabels={'keep-existing':'Keep existing workout','keep-both':'Keep both workouts','review-merge':'Review differences (no merge yet)','hold':'Decide later'};
function describeEntry(e){
 const name=state.mapping.index.all.get(e.exerciseId)?.name??e.exerciseId;
 const reps=e.sideReps?'Left '+e.sideReps.left+' / right '+e.sideReps.right:e.reps===null?'Reps unknown':e.reps+' reps';
 return name+' · '+reps+(e.load?' · '+e.load.amount+' '+e.load.unit+' ('+e.load.basis+')':'')+(e.height?' · '+e.height.value+' '+e.height.unit+' height':'');
}
function duplicatePage(parent){
 const d=state.duplicates,p=historicalImportProgress(state).duplicateSummary;
 add(parent,'h2','Review possible duplicate workouts');add(parent,'p',connectedMode?'Compared with your current account training history.':rehearsalLedger?'Development rehearsal database only — no live BFIT records are connected.':'Comparison snapshot only — no live workout records are connected.');
 add(parent,'p',p.ready.length+' ready for later review · '+p.excluded.length+' keep existing · '+p.held.length+' undecided · '+p.mergeReview.length+' merge review · '+p.incomingReview.length+' repeated incoming sessions held · '+p.incomingExcluded.length+' incoming duplicates excluded.');
 const groups=d.groups.map(g=>({...g,title:d.draft.sessions.find(s=>s.sourceDateLine===g.sourceDateLine).date+' · '+g.kind.replaceAll('-',' '),members:g.matches}));
 displayGroup(parent,groups,(box,g)=>{
  const source=d.draft.sessions.find(s=>s.sourceDateLine===g.sourceDateLine);
  const current=d.decisions.find(x=>x.sourceDateLine===g.sourceDateLine);
  add(box,'p','Current decision: '+(duplicateLabels[current?.choice]??'Not reviewed'),'muted');
  const compare=add(box,'div',undefined,'actions');
  const incoming=add(compare,'section');add(incoming,'h3','Incoming workout');add(incoming,'p',source.date);for(const e of source.entries)add(incoming,'div',describeEntry(e),'row');
  const old=add(compare,'section');add(old,'h3','Existing snapshot workout');
  for(const match of g.matches){const s=d.existing.find(x=>x.id===match.existingId);add(old,'p',s.date+' · '+match.kind.replaceAll('-',' '));for(const e of s.entries)add(old,'div',describeEntry(e),'row');}
  const choice=opts(box,'Choose duplicate action',g.options.map(v=>[v,duplicateLabels[v]]));choice.value=current?.choice??'hold';
  const bulk=check(box,'Apply to all remaining exact matches');bulk.disabled=g.kind!=='same-date-exact-facts';choice.onchange=()=>{bulk.disabled=g.kind!=='same-date-exact-facts'||choice.value==='review-merge';if(bulk.disabled)bulk.checked=false};
  btn(box,'Preview duplicate decision',()=>showPreview('duplicate',{sourceDateLine:g.sourceDateLine,choice:choice.value,scope:bulk.checked?'remaining-similar':'one'}));
  if(g.matches.length===1)btn(box,'Compare unmatched sets',()=>{const m=previewDuplicateMerge(d,g.sourceDateLine,g.matches[0].existingId);const panel=add(box,'section',undefined,'source');add(panel,'h3','Differences only — merge not enabled');add(panel,'p',m.matches.length+' matched sets');for(const x of m.incomingOnly)add(panel,'div','Incoming only: '+describeEntry(x.entry),'row');for(const x of m.existingOnly)add(panel,'div','Existing only: '+describeEntry(x.entry),'row');},true);
 });
 if(d.incomingGroups.length){const x=add(parent,'details');add(x,'summary','Repeated workouts inside this import');add(x,'p','These workouts have identical recorded facts on the same date. Retain all if they were separate sessions, or explicitly choose one. Existing-history conflicts remain separate.');
 for(const g of d.incomingGroups){
  const box=add(x,'section',undefined,'row');add(box,'h3',g.date+' · '+g.sourceDateLines.length+' matching source sessions');
  const current=d.incomingDecisions.find(z=>z.groupId===g.groupId);
  const choice=opts(box,'Incoming duplicate action for line '+g.groupId,[['hold','Decide later'],['keep-all','Keep all source sessions'],['keep-one','Keep one source session']]);choice.value=current?.choice??'hold';
  const keep=opts(box,'Source session to retain',[...g.sourceDateLines.map(l=>[String(l),'Source date line '+l])]);if(current?.choice==='keep-one')keep.value=String(current.kept[0]);keep.disabled=choice.value!=='keep-one';choice.onchange=()=>{keep.disabled=choice.value!=='keep-one'};
  btn(box,'Preview repeated-session decision',()=>showPreview('incoming-duplicate',{groupId:g.groupId,choice:choice.value,...(choice.value==='keep-one'?{keepLine:Number(keep.value)}:{})}));
 }
}
 if(connectedMode){
  add(parent,'p','Review and confirm before adding historical results. Existing native workout completion totals stay separate.','muted');
  if(connectedAvailability?.root){add(parent,'p',connectedAvailability.availableLines.length+' potentially recoverable source lines.');if(connectedAvailability.availableLines.length)btn(parent,'Review continuation of earlier import',()=>void showConnectedSave(parent,true));}
  else btn(parent,'Review final import',()=>void showConnectedSave(parent));
 }else add(parent,'p','No production workout records have been saved. Merging and production import remain disabled.','muted');
 if(rehearsalLedger){const a=historicalContinuationAvailability(rehearsalLedger,state.sourceText);if(a.root){add(parent,'p',a.acceptedLines.length+' already imported source lines · '+a.availableLines.length+' potentially recoverable source lines. Only previously unresolved lines can be appended.');if(a.availableLines.length)btn(parent,'Review continuation of earlier rehearsal import',()=>showRehearsalSave(parent,true));}else btn(parent,'Review final rehearsal import',()=>showRehearsalSave(parent));}
 btn(parent,'Return to historical draft',()=>{state=restartHistoricalReview(state,'draft',comparisonContext());comparison=null;rehearsalLedger=null;groupPage=0;render()},true);
}
async function showConnectedSave(parent,continuation=false){
 if(connectedBusy)return;connectedBusy=true;parent.inert=true;
 const current=state,checkpoint=exportHistoricalCheckpoint(state),p=$('confirmation');p.replaceChildren();p.hidden=false;
 try{
  const r=await connectedCall('preview',{checkpoint,batchId:'import-'+crypto.randomUUID(),continuation});
  if(r.status!=='review-ready'||state!==current)throw Error('Review changed');
  const ticket=r.ticket,plan=ticket.review;
  add(p,'h2','Confirm historical import');add(p,'p',plan.sessionCount+' workouts · '+plan.resultCount+' results · '+plan.omissions.length+' omitted source lines.');
  const detail=add(p,'details');add(detail,'summary','Inspect workouts and omitted lines');
  for(const s of plan.sessions){add(detail,'h3',s.date+' · '+s.entries.length+' results');for(const e of s.entries)add(detail,'div',describeEntry(e),'row');}
  for(const o of plan.omissions)add(detail,'div','Source line '+o.line+' · '+o.kind,'row');
  const ack=plan.requiresPartialAcknowledgment?check(p,'I acknowledge the omitted source lines'):null;
  const save=add(p,'button','Save reviewed workouts');save.type='button';save.disabled=!!ack;
  const cancel=btn(p,'Cancel save',()=>{p.hidden=true;parent.inert=false;connectedBusy=false},true);
  if(ack)ack.onchange=()=>{save.disabled=!ack.checked};
  save.onclick=async()=>{
   save.disabled=true;cancel.disabled=true;
   try{
    const result=await connectedCall('save',{checkpoint,ticket,confirmed:true,acknowledgePartial:ack?.checked===true});
    let verified=result.status==='saved';
    if(result.status==='commit-review-required'&&result.receipt){const observed=await connectedCall('verify',{receipt:result.receipt});verified=observed.status==='saved-batch-verified';}
    if(!verified)throw Error('Save needs review. Check your account history before attempting another import.');
    rehearsalSaved=true;$('checkpoint').hidden=true;p.replaceChildren();
    add(p,'h2','Historical workouts saved');add(p,'p',plan.resultCount+' reviewed results saved to your account.');status('Account history verified.');await connectedSummary();
    btn(p,'Return to Train',()=>{location.href='/bfit/app/app/index.html#train'},true);
   }catch(e){status(e.message);p.replaceChildren();add(p,'p','Check account history before starting a new review. No automatic retry.');btn(p,'Return to Train',()=>{location.href='/bfit/app/app/index.html#train'},true);await connectedSummary();}
   finally{connectedBusy=false;}
  };
 }catch(e){status(e.message);p.hidden=true;parent.inert=false;connectedBusy=false;}
}
function showRehearsalSave(parent,continuation=false){
 if(!rehearsalLedger||rehearsalBusy||!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('Rehearsal only');
 const currentState=state,ledger=rehearsalLedger;
 const preview=previewIntegratedHistoricalSave(currentState,ledger,{batchId:'import-'+crypto.randomUUID(),continuation});
 const plan=preview.plan,p=$('confirmation');p.replaceChildren();p.hidden=false;pending=null;
 const h=add(p,'h2','Confirm rehearsal import');h.id='confirmation-title';h.tabIndex=-1;
 add(p,'p',plan.sessionCount+(continuation?' source sessions affected · ':' reviewed workouts · ')+plan.resultCount+' results · '+plan.omissions.length+' omitted source lines.');if(continuation)add(p,'p','Previously accepted results remain unchanged; added results extend their original source sessions.');
 add(p,'p','This is an isolated local development save, not a production import.');
 const summary=add(p,'details');add(summary,'summary','Inspect workouts and omitted lines');for(const s of plan.sessions){add(summary,'h3',s.date+' · '+s.entries.length+' results');for(const e of s.entries)add(summary,'div',describeEntry(e),'row');}for(const o of plan.omissions)add(summary,'div','Source line '+o.line+' · '+o.kind,'row');
 const ack=plan.requiresPartialAcknowledgment?check(p,'I acknowledge that unresolved or excluded source lines will not be included in the imported results'):null;
 const save=add(p,'button','Save reviewed workouts to rehearsal');save.type='button';save.disabled=!!ack;if(ack)ack.onchange=()=>{save.disabled=!ack.checked||rehearsalBusy};
 const cancel=btn(p,'Cancel rehearsal save',()=>{p.hidden=true},true);
 save.onclick=async()=>{
  if(rehearsalBusy||state!==currentState||rehearsalLedger!==ledger||!p.isConnected||p.hidden)return;
  rehearsalBusy=true;save.disabled=true;cancel.disabled=true;
  // Freeze other review controls while the transaction is pending.
  parent.inert=true;
  let committed;
  try{committed=await appendRehearsalHistoricalLedger(plan,currentState.catalog,{confirmed:true,acknowledgePartial:ack?.checked===true},{rehearsal:true});}
  catch(e){status('Rehearsal save failed: '+e.message);parent.inert=false;rehearsalBusy=false;save.disabled=!!ack&&!ack.checked;cancel.disabled=false;return;}
  rehearsalLedger=committed;comparison=historicalLedgerComparison(committed);rehearsalSaved=true;$('checkpoint').hidden=true;localEnabled=false;await localQueue;if(localHasDraft){localStatus('Rehearsal saved. An earlier review checkpoint remains; delete it when no longer needed.');}localControls();p.replaceChildren();
  add(p,'h2','Rehearsal import saved');add(p,'p',plan.sessionCount+(continuation?' source sessions affected and ':' workouts and ')+plan.resultCount+' results committed to the isolated database.');
  add(p,'p','No live BFIT or account records were changed.');
  try{
   const dates=committed.batches.flatMap(b=>b.sessions.map(s=>s.date)).sort();
   const v=buildIntegratedHistoricalViews(committed,currentState.catalog,{start:dates[0],end:dates.at(-1)});
   add(p,'h3','Historical Progress preview');add(p,'p',v.progress.sessions+' imported sessions · '+v.progress.recordedDays+' training days · '+v.progress.results+' recorded results.');
   const sections=add(p,'details');add(sections,'summary','Report appendix preview');for(const t of v.report.tables){add(sections,'h3',t.name);add(sections,'p',t.description);add(sections,'p',t.totalRows+' rows');} 
  }catch(e){add(p,'p','Saved successfully; report preview unavailable: '+e.message);}
  status('Rehearsal commit verified. Production unchanged.');rehearsalBusy=false;
  btn(p,'Return to historical draft',()=>{parent.inert=false;rehearsalSaved=false;state=restartHistoricalReview(currentState,'draft');comparison=null;rehearsalLedger=null;groupPage=0;render()},true);
 };
 h.focus();p.scrollIntoView({block:'nearest'});
}
function render(){
 $('progress').hidden=false;$('review').hidden=false;$('checkpoint').hidden=false;$('confirmation').hidden=true;pending=null;
 const p=historicalImportProgress(state),steps={conflicts:'1 of 3 · Notation',mapping:'2 of 3 · Exercises and results',draft:'3 of 3 · Review draft',duplicates:'Optional · Duplicate comparison'};
 $('progress').textContent=(steps[state.stage]??'Review')+' · '+p.candidateRows+' candidate results · '+p.conflictDecisions+' notation decisions · '+p.mappedHeadings+' mapped headings';
 const main=$('review');main.replaceChildren();
 if(state.stage==='conflicts')conflicts(main);else if(state.stage==='mapping')mapping(main);else if(state.stage==='draft')draft(main);else if(state.stage==='duplicates')duplicatePage(main);
 const raw=add(main,'details');add(raw,'summary','Unclassified source lines ('+p.unclassifiedLines.length+')');const query=field(raw,'Search unclassified source text');query.placeholder='Search notes or line number';const list=add(raw,'div');const nav=add(raw,'div',undefined,'actions');let page=0;const prev=btn(nav,'Previous',()=>{page--;drawRaw()},true),next=btn(nav,'Next',()=>{page++;drawRaw()},true);function drawRaw(){const q=query.value.trim().toLowerCase();const hits=p.unclassifiedLines.filter(l=>!q||String(l)===q||state.conflicts.review.rows[l-1].raw.toLowerCase().includes(q));page=Math.max(0,Math.min(page,Math.ceil(hits.length/limit)-1));list.replaceChildren();add(list,'p',hits.length?('Showing '+(page*limit+1)+'–'+Math.min((page+1)*limit,hits.length)+' of '+hits.length):'No matching lines.','muted');for(const l of hits.slice(page*limit,(page+1)*limit))add(list,'div','Line '+l+': '+state.conflicts.review.rows[l-1].raw,'source');prev.disabled=page===0;next.disabled=(page+1)*limit>=hits.length;}query.oninput=()=>{page=0;drawRaw()};drawRaw();void queueLocalSave();
}
