
(function(){
'use strict';
var key='bfit-50plus-v1',ledgerSource='keep-moving',ledger=null,storedRaw=null,conflict=false;
try{ledger=window.BFitSafetyLedger.createStore(localStorage);}catch(e){}
function safetyStatus(){return ledger?ledger.inspect(ledgerSource):{ok:false,blocked:true};}
function foreignConcern(q){return !q.ok||q.active.some(function(h){return h.source!==ledgerSource;});}
function localReviewRequired(){return state.reviewRequired===true||state.confidence==='review';}
function preserveReview(){var q=safetyStatus();if(q.ok&&q.active.some(function(h){return h.source===ledgerSource;}))return true;var result=ledger&&ledger.report(ledgerSource,'broad');return !!(result&&result.ok);}
var mobilityNames={none:'Usual warm-up or activity',seated:'Seated mobility',supported:'Supported mobility',whole:'Whole-body mobility'};
var mobilityMoves={
 seated:['Sit tall, feet flat, in a sturdy nonrolling chair. Slowly raise one arm forward and up only as high as comfortable, lower it, then switch arms. Avoid leaning back.','Open your arms gently to the sides, then return them to your lap. Keep your shoulders relaxed.','Sit upright and lift one knee a little, lower it under control, and repeat on the other side. Support your thigh with your hands if needed.','With your heel resting on the floor, lift and lower your toes; repeat on the other side.'],
 supported:['Stand facing a sturdy counter with both hands supported. Move one foot into a small split stance, keeping your feet apart for stability. Return and switch feet.','With hands on the counter, gently bend one knee forward while keeping its heel down, return, then switch sides.','Sit in a sturdy chair and gently open your chest by drawing your shoulders back, then relax.'],
 whole:['Stand near a sturdy counter, feet comfortably apart. Reach one arm forward and up as far as comfortable, lower it slowly, then switch arms. Avoid leaning back.','Open your arms gently to the sides and bring them back.','Take a short step forward with support available, return to your starting position, then switch sides.','Stand tall and slowly raise and lower both heels using the counter for support if needed.']
};
var mobilityRefs={"seated":[["BFIT-00229","Active Overhead Reach"],["BFIT-00245","Seated arm opening"],["BFIT-00231","Seated Knee Lift"],["BFIT-00246","Seated toe raise"]],"supported":[["BFIT-00247","Counter-supported split-stance step"],["BFIT-00016","Ankle Circles and Rocks"],["BFIT-00248","Seated shoulder-blade squeeze"]],"whole":[["BFIT-00229","Active Overhead Reach"],["BFIT-00249","Standing arm opening"],["BFIT-00250","Supported forward step and return"],["BFIT-00003","Standing Calf Raise"]]};
function reviewRequired(){return conflict||localReviewRequired()||safetyStatus().blocked;}
function mobilityChoice(){if(reviewRequired())return 'none';return state.confidence==='support'&&state.mobilityStyle==='whole'?'supported':state.mobilityStyle;}
function mobilityInstructions(){
 var choice=mobilityChoice();
 if(choice==='none')return '<p>Keep your usual warm-up or activity. If you want to try a gentle routine later, choose one above.</p>';
 return '<h3>'+mobilityNames[choice]+'</h3><p>Start with one or two movements during your usual warm-up, about 3–5 minutes including easy movement and rests. Try up to 5 comfortable repetitions of each chosen movement; alternate sides where appropriate. On an already planned gentle-movement day, you can try the movements in order for about 5–10 minutes, or stop sooner. Keep your separate balance practice and stay within your available time. Keep the range small if needed. Breathe normally and do not force a stretch.</p><ol class="ex-list">'+mobilityMoves[choice].map(function(m,i){var ref=mobilityRefs[choice][i];return '<li>'+m+(ref?' <a href="../../../exercise-library/#'+ref[0]+'" target="_blank" rel="noopener noreferrer">'+ref[1]+' (exercise library)</a>':'')+'</li>';}).join('')+'</ol><p>If the same movement feels comfortable, gradually explore a little more range or repeat the routine on another day. Keeping your current ability is a useful goal. Stop your workout if a movement hurts or you are unsure about symptoms. Contact a healthcare professional before returning to affected exercise. If you have osteoporosis, recent surgery or a condition that affects movement, follow your healthcare professional’s exercise advice.</p>';
}
function renderMobility(){
 var e=el('mobilityRoutine');if(!e)return;
 if(reviewRequired()){e.innerHTML='<div class="notice warn">Discuss a suitable starting routine with a healthcare professional before trying new movements. If you feel dizzy now, stop exercising and seek medical guidance.</div>';return;}
 e.innerHTML=(state.confidence==='support'&&state.mobilityStyle==='whole'?'<p class="notice">Your answers indicate you sometimes need support. Start with the supported option; keep both hands supported for standing practice.</p>':'')+mobilityInstructions();
}
var allowedGoals=['balance','floor','reach','stairs','carry','stamina'];
var allowedTry=['walking','cycling','swimming','dance','golf','pickleball','group','pilates','tai-chi'];
var names={walking:'Walking',cycling:'Cycling',swimming:'Swimming or water walking',dance:'Dancing or low-impact aerobics',golf:'Golf',pickleball:'Pickleball',group:'Group fitness',pilates:'Reformer Pilates','tai-chi':'Tai chi or gentle yoga'};
var goals={
 balance:{name:'Staying steady',why:'Practices controlled shifting of weight and taking steps, which contribute to balance and coordination.',start:'Near a sturdy counter, try slow weight shifts with hands supported.',next:'Progress to small supported steps in several directions. Keep the support you need; feeling more confident alone is not a reason to remove it.'},
 floor:{name:'Bending down and getting up',why:'Combines leg strength, hip movement, and a practiced strategy for getting to or from the floor.',start:'Practice comfortable sit-to-stands and a supported hip hinge.',next:'With appropriate support, learn a half-kneeling transition or assisted floor-to-stand technique. Seek professional guidance if needed.'},
 reach:{name:'Reaching overhead',why:'Practices shoulder movement, positioning, and strength for reaching comfortably.',start:'Try wall slides or comfortable unloaded overhead reaching.',next:'Progress to light, controlled overhead resistance if your shoulders tolerate it.'},
 stairs:{name:'Climbing stairs',why:'Uses leg strength, one-leg control, calf strength, and endurance.',start:'Practice sit-to-stands, calf raises, and low step-ups while holding a railing.',next:'Slowly increase step repetitions or height only when control is good.'},
 carry:{name:'Carrying bags and groceries',why:'Trains gripping, carrying, and keeping your body steady while walking.',start:'Carry one light bag a short distance on level ground.',next:'Try farmer carries with two light loads or a suitcase carry with one, increasing gradually.'},
 stamina:{name:'Walking longer',why:'Improves heart and lung endurance and comfort during longer outings.',start:'Begin with a comfortable walk and a planned turnaround point.',next:'Add a few minutes when the usual walk starts to feel easier.'}
};
var strength={
 machines:{intro:'Machines guide the movement and let you adjust resistance. Ask gym staff to show you how to set the seat, handles, and weight.',items:['Leg press or sit-to-stand from a bench','Seated row','Chest press','Calf raise','Comfortable shoulder press or substitute']},
 dumbbells:{intro:'Handheld weights give you plenty of options. Choose dumbbells or other loads you can move comfortably while staying steady.',items:['Sit-to-stand or goblet squat to a chair','Supported one-arm row','Light floor or incline press','Calf raise with support','Light farmer carry']},
 home:{intro:'A stable chair, wall, and optional resistance band can provide a useful starting strength routine.',items:['Sit-to-stand from a stable chair','Band row or supported pull','Wall push-up','Supported calf raise','Short, controlled carry with a light bag']}
};
var schedule={
 2:[['Tue','strength'],['Sat','combo']],
 3:[['Mon','strength'],['Wed','cardio'],['Sat','combo']],
 4:[['Mon','strength'],['Tue','cardio'],['Thu','strength'],['Sat','explore']],
 5:[['Mon','strength'],['Tue','cardio'],['Wed','balance'],['Fri','strength'],['Sat','explore']],
 6:[['Mon','strength'],['Tue','cardio'],['Wed','balance'],['Thu','strength'],['Fri','cardio'],['Sat','explore']],
 7:[['Mon','strength'],['Tue','cardio'],['Wed','balance'],['Thu','strength'],['Fri','cardio'],['Sat','explore'],['Sun','recovery']]
};
function el(id){return document.getElementById(id);}
function choose(selector){return Array.from(document.querySelectorAll(selector+':checked')).map(function(e){return e.value;});}
function validValue(value,values,fallback){return values.indexOf(String(value))!==-1?String(value):fallback;}
function defaultState(){return {level:'new',ageGroup:'50-64',days:'4',minutes:'20',confidence:'steady',reviewRequired:false,mobilityStyle:'none',mainCardio:'walking',strengthStyle:'machines',activities:['walking'],goals:[],tries:[],reviews:{}};}
var state=defaultState();

function recordNotice(message,original){
 let panel=document.getElementById('record-notice');
 if(!panel){
  panel=document.createElement('section');panel.id='record-notice';panel.setAttribute('role','alert');panel.tabIndex=-1;
  const heading=document.createElement('h2');heading.textContent='Check your saved record';
  panel.append(heading,document.createElement('p'));document.getElementById('main').prepend(panel);
 }
 panel.querySelector('p').textContent=message;
 if(typeof original==='string'&&!panel.querySelector('button')){
  const button=document.createElement('button');button.type='button';button.textContent='Download original record';
  button.onclick=()=>{const link=document.createElement('a'),url=URL.createObjectURL(new Blob([original],{type:'text/plain;charset=utf-8'}));link.href=url;link.download='keep-moving-original.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1500)};
  panel.append(button);
 }
}

function check(ok){if(!ok)throw Error('Unsupported record');}
function fields(obj,keys){check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k)));}
function list(v,allowed,max){check(Array.isArray(v)&&new Set(v).size===v.length&&v.length<=max&&v.every(x=>allowed.includes(x)));}
function readAnswers(o){
 fields(o,Object.keys(defaultState()));check(Object.keys(o).length);
 const n=normalize(o);
 for(const k of ['level','ageGroup','days','minutes','confidence','mobilityStyle','strengthStyle']){
  if(k in o)check((typeof o[k]==='string'||(['minutes','days'].includes(k)&&Number.isInteger(o[k])))&&String(o[k])===n[k]);
 }
 if('reviewRequired' in o)check(typeof o.reviewRequired==='boolean');
 if('mainCardio' in o)check(['walking','cycling','swimming','dance'].includes(o.mainCardio));
 for(const k of ['activities','tries','goals'])if(k in o)list(o[k],k==='goals'?allowedGoals:allowedTry,3);
 if(!('activities' in o)&&o.tries)check(o.tries.every(x=>n.activities.includes(x)));
 if('reviews' in o){
  fields(o.reviews,['1','2','3','4']);
  for(const r of Object.values(o.reviews)){
   fields(r,['checks','sessions','rating','movement']);
   if('checks' in r)list(r.checks,['tried','strength','schedule','confidence'],4);
   if('sessions' in r)list(r.sessions,['strength','cardio','balance','mobility','explore'],5);
   if('rating' in r)check(['','1','2','3','4','5'].includes(r.rating));
   if('movement' in r)check(['','easier','same','harder','not-tried'].includes(r.movement));
  }
 }
 return n;
}
function lockChoices(damaged=false){
 conflict=true;
 const message=damaged?'Training and saving are paused. The saved record could not be opened. Keep a private copy before seeking help.':'Saving is paused. Another tab changed your choices or browser storage is unavailable. Reload to check the saved version before continuing.';
 recordNotice(message,damaged?storedRaw:null);
 if(el('saveStatus'))el('saveStatus').textContent=message;
 document.querySelectorAll('main input,main select,#saveReview,#savePlan,#printPlan,#confirmSafetyReturn').forEach(x=>x.disabled=true);
 if(damaged&&el('backup'))el('backup').disabled=true;
}
try{storedRaw=localStorage.getItem(key);if(storedRaw!==null)state=readAnswers(JSON.parse(storedRaw));}catch(e){lockChoices(storedRaw!==null);}
function cardioOptions(selected){return selected.filter(function(id){return ['walking','cycling','swimming','dance'].includes(id);});}
function preferredCardio(selected,preferred){
 var options=cardioOptions(selected);
 return options.includes(preferred)?preferred:options[0]||'walking';
}
function normalize(s){
 var d=defaultState();
 var selected=Array.isArray(s.activities)?s.activities:[s.mainCardio||'walking'].concat(Array.isArray(s.tries)?s.tries:[]);
 selected=selected.filter(function(x,i,a){return allowedTry.indexOf(x)!==-1&&a.indexOf(x)===i;}).slice(0,3);
 if(!selected.length)selected=['walking'];
 var cardio=preferredCardio(selected,s.mainCardio);
 return {level:validValue(s.level,['new','returning','active'],d.level),ageGroup:validValue(s.ageGroup,['50-64','65-plus'],d.ageGroup),days:validValue(s.days,['2','3','4','5','6','7'],d.days),minutes:validValue(s.minutes,['10','20','30','45'],d.minutes),confidence:validValue(s.confidence,['steady','support','review'],d.confidence),reviewRequired:s.reviewRequired===true||s.confidence==='review',mobilityStyle:validValue(s.mobilityStyle,['none','seated','supported','whole'],'none'),mainCardio:cardio,strengthStyle:validValue(s.strengthStyle,['machines','dumbbells','home'],d.strengthStyle),activities:selected,goals:Array.isArray(s.goals)?s.goals.filter(function(g,i,a){return allowedGoals.indexOf(g)!==-1 && a.indexOf(g)===i;}).slice(0,3):d.goals,tries:selected.filter(function(x){return x!==cardio;}),reviews:s.reviews&&typeof s.reviews==='object'&&!Array.isArray(s.reviews)?s.reviews:{}};
}
function apply(){
 ['level','ageGroup','days','minutes','confidence','strengthStyle','mobilityStyle'].forEach(function(k){if(el(k))el(k).value=state[k];});
 document.querySelectorAll('[data-goal]').forEach(function(x){x.checked=state.goals.indexOf(x.value)!==-1;});
 document.querySelectorAll('[data-activity]').forEach(function(x){x.checked=state.activities.indexOf(x.value)!==-1;});
}
function persist(){
 if(conflict)return false;
 try{
  if(localStorage.getItem(key)!==storedRaw)throw Error('Changed');
  const raw=JSON.stringify(state);localStorage.setItem(key,raw);
  if(localStorage.getItem(key)!==raw)throw Error('Unconfirmed');
  storedRaw=raw;return true;
 }catch(e){lockChoices();return false;}
}
function update(readOnly){
 ['level','ageGroup','days','minutes','confidence','strengthStyle','mobilityStyle'].forEach(function(k){if(el(k))state[k]=el(k).value;});
 if(state.confidence==='review')state.reviewRequired=true;
 if(!conflict&&localReviewRequired()&&(el('confidence')||el('weekPlan')))preserveReview();
 var health=safetyStatus();if(el('sharedSafetyNote')){el('sharedSafetyNote').hidden=!foreignConcern(health);el('sharedSafetyNote').textContent=health.ok?'Another BFit guide has a safety concern. Stop training and follow professional advice. Confirm an appropriate return in the guide where you reported it.':'Safety records cannot be checked. Reload with browser storage available before starting a personalized routine.';}
 if(el('returnSafety'))el('returnSafety').hidden=foreignConcern(health)||conflict||!localReviewRequired()&&!health.blocked;
 var note=el('sharedSafetyNote'),originPanel=el('keepMovingOriginReturn');if(!originPanel&&note?.ownerDocument){originPanel=document.createElement('div');originPanel.id='keepMovingOriginReturn';note.after(originPanel);}if(originPanel){originPanel.replaceChildren();globalThis.BFitSafetyLedger?.mountOriginReturn?.(originPanel,ledger,ledgerSource,function(){update();});}
 if(document.querySelector('[data-goal]'))state.goals=choose('[data-goal]');
 if(document.querySelector('[data-activity]')){
   state.activities=state.activities.filter(function(x){return !!document.querySelector('[data-activity][value="'+x+'"]:checked');});
   document.querySelectorAll('[data-activity]:checked').forEach(function(x){if(state.activities.indexOf(x.value)===-1)state.activities.push(x.value);});
   if(!state.activities.length){state.activities=['walking'];document.querySelector('[data-activity][value="walking"]').checked=true;}
   var options=cardioOptions(state.activities);
   state.mainCardio=preferredCardio(state.activities,state.mainCardio);
   if(el('preferredCardio')){
     el('preferredCardio').replaceChildren(...options.map(function(id){return new Option(names[id],id);}));
     el('preferredCardio').value=state.mainCardio;
     el('preferredCardioField').hidden=options.length<2;
   }
   state.tries=state.activities.filter(function(x){return x!==state.mainCardio;});
   if(el('activityMessage'))el('activityMessage').textContent=state.activities.length+' of 3 activities selected. '+(!options.length?'Walking will be suggested for cardio.':'You can change your main cardio choice above when you select more than one.');
 }
 if(el('ageAdvice'))el('ageAdvice').textContent=state.ageGroup==='65-plus'?'For adults 65 and older, CDC guidance includes aerobic activity, strength, and balance practice each week. Start at a level that fits you.':'For adults 50–64, regular aerobic activity and strength training are recommended. Balance work can help at any age.';
 if(el('safetyNote'))el('safetyNote').hidden=!reviewRequired();
 if(el('movementSafety'))el('movementSafety').hidden=!reviewRequired();
 if(el('goalMessage'))el('goalMessage').textContent=state.goals.length+' of 3 priorities selected.';
 if(el('selectionSummary'))el('selectionSummary').textContent='Activity: '+(names[state.mainCardio]||'Walking')+' · Priorities: '+(state.goals.length?state.goals.map(function(x){return goals[x].name;}).join(', '):'None chosen yet')+'. Change these on page 2 if you want.';
 const saved=readOnly===true||persist();renderGoals();renderStrength();renderMobility();renderPlan();return saved;
}
function renderGoals(){
 if(!el('goalResults'))return;
 var clinicianFirst=reviewRequired();
 el('goalResults').innerHTML=state.goals.map(function(id){var g=goals[id];
  if(clinicianFirst)return '<article class="goal-result"><h3>'+g.name+'</h3><p>'+g.why+'</p><p class="tip"><strong>Talk through this first:</strong> Ask a healthcare professional which supported movements are safe for you before starting.</p></article>';
  return '<article class="goal-result"><h3>'+g.name+'</h3><p>'+g.why+'</p><p><strong>Try first:</strong> '+g.start+'</p><p class="tip"><strong>When ready:</strong> '+g.next+'</p></article>';
 }).join('')||'<p class="hint">Select a priority to see exercises that connect to everyday life.</p>';
}
// Presentation only: reuse the existing fall-risk, safety and stale-record gates.
var keepFocusExit=null;
function enterKeepFocus(){
 if(reviewRequired())return false;
 var main=el('main'),work=el('first-workout'),cards=Array.from(work.querySelectorAll('.move-card'));
 if(keepFocusExit)keepFocusExit(false);
 var bar=document.createElement('div');bar.className='bfit-focus-bar';bar.dataset.focusOnly='flex';bar.innerHTML='<button type="button" class="bfit-focus-back" id="focus-keep-overview">Overview</button><p id="focus-keep-context">Prepare</p>';
 var chooser=document.createElement('div');chooser.id='focus-keep-choice';chooser.dataset.focusOnly='';chooser.innerHTML='<p class="bfit-focus-dose">Choose one or two movements for a short visit. Start with one set of 6–10 comfortable reps for strength, or a short supported balance hold. Rest as needed. Leave time for balance practice.</p><label for="focus-keep-movement">Choose a movement</label><select id="focus-keep-movement"></select>';
 cards.forEach(function(card,i){var o=document.createElement('option');o.value=String(i);o.textContent=card.querySelector('h3').textContent.replace(/^\\d+\\.\\s*/,'');chooser.querySelector('select').append(o);});
 var review=document.createElement('div');review.dataset.focusOnly='';review.dataset.keepStageOnly='review';review.innerHTML='<h3>Finish when you feel ready</h3><p>Rest and recover. A short visit or full rest is fine. This guide saves your routine choices, not individual exercise completion.</p><a class="btn primary" href="../progress/">Open my weekly check-in</a>';
 var stop=document.createElement('div');stop.dataset.focusOnly='';stop.dataset.keepStageOnly='stop';stop.className='notice warn';stop.hidden=true;stop.innerHTML='<h3>Stop exercising now</h3><p>Stop for pain, dizziness or uncertainty. Seek emergency care for emergency symptoms. Recent or repeated falls or unexplained dizziness require professional guidance before new exercise. Seek appropriate advice before returning to affected exercise.</p><p>Review your starting-point answers; this screen does not create a completed workout record.</p><a class="btn" href="../activities/#start">Review my starting point</a>';
 var nav=document.createElement('div');nav.className='bfit-focus-steps';nav.dataset.focusOnly='flex';nav.innerHTML='<button id="focus-keep-next" type="button" class="btn primary">Choose movements</button><button id="focus-keep-prepare" type="button" class="btn">Review warm-up</button><button id="focus-keep-stop" type="button" class="btn">Stop and review safety</button>';
 work.prepend(bar);work.querySelector('.movement-cards').before(chooser);work.append(review,stop,nav);
 var stage='prepare';
 function paint(move){if(reviewRequired()){leave(false);return;}main.dataset.focusView=stage==='review'?'review':'exercise';work.dataset.keepStage=stage;el('focus-keep-context').textContent=stage==='prepare'?'Warm-up':stage==='exercise'?'Choose your movement':stage==='stop'?'Safety guidance':'Review';cards.forEach(function(card,i){card.toggleAttribute('data-focus-current',stage==='exercise'&&i===Number(el('focus-keep-movement').value));});stop.hidden=stage!=='stop';stop.style.display=stage==='stop'?'block':'';nav.hidden=stage==='stop';el('focus-keep-next').textContent=stage==='prepare'?'Choose movements':stage==='exercise'?'Finish and review':'Back to overview';el('focus-keep-prepare').hidden=stage==='prepare'||stage==='stop';if(move){work.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}}
 function leave(move){delete main.dataset.focusView;delete work.dataset.keepStage;cards.forEach(function(card){delete card.dataset.focusCurrent;});[bar,chooser,review,stop,nav].forEach(function(node){node.remove();});keepFocusExit=null;if(move){var a=el('journey-plan-start');a.focus({preventScroll:true});a.scrollIntoView({block:'center'});}}
 keepFocusExit=leave;el('focus-keep-overview').onclick=function(){leave(true);};el('focus-keep-movement').onchange=function(){paint(true);};el('focus-keep-next').onclick=function(){if(stage==='review'){leave(true);return;}stage=stage==='prepare'?'exercise':'review';paint(true);};el('focus-keep-prepare').onclick=function(){stage='prepare';paint(true);};el('focus-keep-stop').onclick=function(){stage='stop';paint(true);};paint(true);return true;
}
window.addEventListener('popstate',function(){if(keepFocusExit)keepFocusExit(false);});
function refreshJourney(){
 var a=el('journey-plan-start');if(!a)return;
 if(reviewRequired()&&keepFocusExit)keepFocusExit(false);
 var held=reviewRequired();
 el('journey-plan-title').textContent=held?'Review safety before exercising':'Your first strength session';
 el('journey-plan-summary').textContent=held?'Training paused. Follow professional guidance and review your saved safety information.':state.days+' activity days · About '+state.minutes+' minutes selected · Start with a comfortable warm-up';
 a.textContent=held?'Review safety guidance':'Open first strength session';
 a.href=held?'#build':'#first-workout';
}
document.addEventListener('click',function(e){
 var a=e.target.closest('a[data-keep-moving-jump],#journey-plan-start');if(!a)return;
 if(a.id==='journey-plan-start'){refreshJourney();}
 if(!a.hash||a.pathname!==location.pathname)return;
 var t=document.getElementById(a.hash.slice(1));if(!t)return;
 e.preventDefault();if(location.hash!==a.hash)history.pushState(null,'',a.hash);
 if(a.id==='journey-plan-start'&&a.hash==='#first-workout'&&enterKeepFocus())return;
 t.focus({preventScroll:true});t.scrollIntoView({block:'start',behavior:'instant'});
});
function renderStrength(){
 refreshJourney();
 if(!el('strengthRoutine'))return;
 var suggestion=el('firstMovementSuggestion');
 if(reviewRequired()){
  suggestion.textContent='Check with your clinician about which movements and support to use for your first session.';
 } else {
  var third=state.goals.includes('reach')?'a comfortable overhead reach':state.goals.includes('stairs')&&state.confidence==='steady'?'a low step-up with a secure railing':'a heel raise holding a sturdy counter';
  suggestion.textContent='Unsure what to pick? Start with standing up from a sturdy chair and a wall push-up. If you have time and the support you need, try '+third+'. You can swap any of these for a movement below that suits you.';
 }
 if(reviewRequired()){
  el('strengthIntro').textContent='With recent or repeated falls, or unexplained dizziness, your first step is a healthcare review before starting a new exercise program.';
  el('strengthRoutine').innerHTML='<div class="notice warn"><strong>Discuss a supported starting point first.</strong> Ask which seated or supported movements fit your situation. Examples to discuss are seated marching, ankle movements, and sitting down and standing up with help. Follow that guidance before trying standing balance or floor drills.</div>';
  return;
 }
 var s=strength[state.strengthStyle];
 el('strengthIntro').textContent=s.intro;
 el('strengthRoutine').innerHTML='<h3>Simple full-body starting session</h3><ol class="ex-list">'+s.items.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ol><p class="hint">Try these exercises on your strength days. Add a supported goal-specific drill from your priorities when appropriate. Start with a manageable amount of work that lets you move steadily and breathe comfortably. When the same exercise feels easier and you recover normally, try a few more controlled repetitions or a slightly longer carry. Once you can repeat that comfortably, try a little more resistance if it fits your goal. Change one thing at a time. If balance, control or recovery worsens, repeat or use an easier version.</p>';
}
function timeFor(type){
 var m=Number(state.minutes);
 if(state.level==='new') m=Math.min(m,20);
 if(state.level==='returning')m=Math.min(m,30);
 if(type==='balance')return '5–10 minutes';
 if(type==='combo')return Math.max(10,m)+' minutes total, with shorter portions of each activity';
 if(type==='explore')return 'A comfortable introductory session; shorter than '+m+' minutes is fine';
 if(type==='recovery')return 'As little or as much gentle movement as feels comfortable';
 return 'About '+m+' minutes as tolerated';
}
function renderPlan(){
 if(!el('weekPlan'))return;
 var cardioChosen=state.activities.some(function(x){return ['walking','cycling','swimming','dance'].indexOf(x)!==-1;});
 var main=names[state.mainCardio];
 var secondary=state.tries.length?names[state.tries[0]]:main;
 if(reviewRequired()){
   var health=safetyStatus();if(conflict&&!health.blocked){el('planSummary').textContent='Review the saved record notice above before continuing.';el('weekPlan').replaceChildren();el('planExerciseDetails').replaceChildren();return;}if(foreignConcern(health)||conflict){el('planSummary').innerHTML='<h3>Training paused for safety</h3><p>Stop your workout and follow healthcare advice. Resolve the recorded safety concern in the guide where you reported it, or reload if saved records changed.</p>';el('weekPlan').innerHTML='<article class="day"><strong>Review safety before returning</strong><p>Seek emergency care for emergency symptoms. You can still read the guide.</p></article>';el('planExerciseDetails').innerHTML='<h3>Wait for a suitable return</h3><p>Choose a starting routine only after appropriate advice.</p>';return;}
   var requested=state.activities.map(function(x){return names[x];}).join(', ');
   el('planSummary').innerHTML='<h3>Your next step: discuss a safe starting plan</h3><p>You reported recent or repeated falls or unexplained dizziness. Start with a healthcare professional or physical therapist who can help you choose safe activity. If you feel dizzy now, stop exercising and seek medical guidance.</p><p><strong>Activities you might enjoy later:</strong> '+requested+'.</p>';
   el('weekPlan').innerHTML='<article class="day"><span class="day-name">First</span><strong>Ask about your falls or dizziness</strong><p>Bring up any recent falls, faintness, medications, and activities that feel unsafe. A professional can advise whether an evaluation or supervision is needed.</p></article><article class="day"><span class="day-name">After guidance</span><strong>Ask about seated or supported options</strong><p>Examples to discuss: seated marching, ankle movements, gentle sit-to-stands with help, or supported weight shifts. Follow the specific recommendations you receive.</p></article>';
   el('planExerciseDetails').innerHTML='<h3>Wait for a safe starting plan</h3><p>After a professional has evaluated the falls or dizziness, return to this guide and select exercises that fit their recommendations.</p>';
   return;
 }
 var cards=schedule[Number(state.days)]||schedule[4];
 var count=cards.filter(function(x){return x[1]==='strength'||x[1]==='combo';}).length;
 var strengthDay=0;
 var html=cards.map(function(p){
 var kind=p[1],title='',desc='';
 if(kind==='strength'){title='Full-body strength + supported balance';desc='Follow your chosen strength exercises. '+timeFor(kind)+'.';}
 if(kind==='combo'){title='Full-body strength + '+main.toLowerCase();desc='Split the time between simple resistance exercises, safe balance practice, and easy cardio. '+timeFor(kind)+'.';}
 if(kind==='cardio'){title=main;desc='Move at a comfortable pace. If it becomes moderate exercise, you should still be able to talk. '+timeFor(kind)+'.';}
 if(kind==='balance'){title='Gentle movement + balance';desc='Try supported steps, ankle movement, or a relaxed walk. '+timeFor(kind)+'.';}
 if(kind==='explore'){title=state.tries.length?'Try '+secondary:'Enjoy '+main.toLowerCase();desc=state.tries.length?'Choose a beginner or supported version. Start with a short session and learn the movements first. '+timeFor(kind)+'.':'Repeat an enjoyable activity, or try a new one when you feel ready. '+timeFor(kind)+'.';if(state.confidence==='support'&&state.tries[0]==='pickleball'){title='Explore pickleball safely';desc='Ask about a beginner lesson and discuss quick stops and turns before playing. Choose supported or lower-impact movement today if you feel unsteady.';}}
 if(kind==='recovery'){title='Recovery movement';desc='An easy walk, gentle mobility, or rest depending on how you feel. '+timeFor(kind)+'.';}
 if((kind==='strength'||kind==='combo')&&mobilityChoice()!=='none')desc+=' Use one or two movements from '+mobilityNames[mobilityChoice()]+' during your usual warm-up, within this time.';
 if(kind==='balance'&&mobilityChoice()!=='none')desc+=' If time remains after supported balance practice, try one or two movements from '+mobilityNames[mobilityChoice()]+'.';
 if(kind==='recovery'&&mobilityChoice()!=='none')desc+=' If you choose to move today, try '+mobilityNames[mobilityChoice()]+' for up to 5–10 comfortable minutes, or less.';
 // Water selections are retained for planning and review, not a self-guided water prescription.
 var waterDay=((kind==='cardio'||kind==='combo')&&state.mainCardio==='swimming')||(kind==='explore'&&(state.tries.length?state.tries[0]:state.mainCardio)==='swimming');
 if(waterDay){
  title=kind==='combo'?'Full-body strength + supervised water activity':'Supervised water activity';
  desc=(kind==='combo'?'Complete suitable land-based strength and supported balance practice within your available time. Arrange any water activity separately. ':'')+'Swimming is excluded from self-guided use. Follow your supervisor’s instructions; record actual activity afterward. The time available is not a swimming target.';
 }
 var priorityTip='';
 if((kind==='strength'||kind==='combo') && state.goals.length){
   var choices=state.goals.filter(function(id,i){return i%count===strengthDay;});
   if(!choices.length)choices=[state.goals[strengthDay%state.goals.length]];
   if(choices.length>1)priorityTip='<p>Choose one of these for today:</p>';
   choices.forEach(function(id){var goal=goals[id];priorityTip+='<p><strong>'+goal.name+':</strong> '+goal.start+'</p>';});
   strengthDay++;
 }
 return '<article class="day"><span class="day-name">'+p[0]+'</span><strong>'+title+'</strong><p>'+desc+'</p>'+priorityTip+'</article>';
 }).join('');
 var caution=state.confidence==='support'?'Use stable support for balance work. Consider seated or supported versions first and ask for professional advice if you are unsure about falling.':'Keep balance practice controlled, with stable support nearby.';

 var note='Your starting schedule includes '+count+' strength sessions and '+state.days+' planned activity days. Build cardio time gradually as your comfort and recovery allow.';
 el('planSummary').innerHTML='<h3>Your starting week</h3><p><strong>'+(cardioChosen?'Cardio you selected:':'Suggested cardio:')+'</strong> '+main+' · <strong>Strength:</strong> '+(state.strengthStyle==='home'?'At home':state.strengthStyle==='machines'?'Gym machines':'Dumbbells or kettlebells')+' · <strong>Time:</strong> '+state.minutes+' minutes available per session.</p><p>'+note+'</p><p><strong>Mobility:</strong> '+mobilityNames[mobilityChoice()]+'; keep it within your selected time. Gentle movement is not automatically moderate cardio.</p><p><strong>Safety:</strong> '+caution+'</p>';
 if(state.activities.includes('swimming')){
  const notice=document.createElement('p');
  notice.textContent='Swimming is excluded from self-guided use. The exercise library requires a capable swimmer, a lifeguarded pool, active supervision and an appropriate buddy. Arrange water activity separately and follow your supervisor’s instructions. This plan does not prescribe water exercise or swimming time.';
  el('planSummary').append(notice);
 }
 el('weekPlan').innerHTML=html;
 var list=strength[state.strengthStyle].items.map(function(x){return '<li>'+x+'</li>';}).join('');
 var priority=state.goals.length?'<p><strong>Your everyday priorities:</strong> '+state.goals.map(function(x){return goals[x].name;}).join(', ')+'</p>':'';
 el('planExerciseDetails').innerHTML='<h3>What to do on strength days</h3><p>Warm up with 3–5 minutes of comfortable marching, shoulder rolls, or ankle movement. Then choose suitable strength movements and try one set of 6–10 comfortable reps per exercise. For a 10-minute session, start with one or two exercises and brief supported balance practice; on a combined day, leave time for easy cardio. Rotate the exercises over the week rather than rushing or exceeding your time. Leave about 2–3 more good reps in reserve. Rest as needed.</p><ol class="ex-list">'+list+'</ol>'+priority+'<p class="hint">For the six basic movement walkthroughs, see <a href="#first-workout">Your first strength session</a> above. Use stable support for balance practice.</p>'+(mobilityChoice()!=='none'?mobilityInstructions():'');
}
function fileDownload(name,content,type){
 var blob=new Blob([content],{type:type}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);
}
function backup(){fileDownload('BFit-50plus-answers.json',JSON.stringify({version:1,answers:state},null,2),'application/json');el('saveStatus').textContent='A copy of your choices was downloaded. Keep it somewhere you can find it.';}
function planText(){
 var summary=el('planSummary').innerText;
 var days=Array.from(el('weekPlan').querySelectorAll('.day')).map(function(e){return e.innerText.replace(/\n+/g,' — ');}).join('\n');
 var priorities=state.goals.map(function(x){return goals[x].name+': '+(reviewRequired()?'Discuss safe exercise options with a healthcare professional':goals[x].start);}).join('\n');
 var exercise=el('planExerciseDetails').innerText;
 return 'BFit 50+ | Keep Moving\n\n'+summary+'\n\nYOUR WEEK\n'+days+'\n\nYOUR EXERCISES / NEXT STEPS\n'+exercise+'\n\nEVERYDAY PRIORITIES\n'+priorities+'\n\nFour-week discovery: Week 1 get comfortable; Week 2 try something new; Week 3 build a little if recovery is good; Week 4 review and keep favorites.\n\nSource: https://vtrackstar.github.io/bfit/guides/50-plus/\n';
}
function updateReview(){
 if(!el('weekReview'))return;
 var w=el('weekReview').value;
 var r=state.reviews[w]||{};
 document.querySelectorAll('#reviewChecks input').forEach(function(e){e.checked=Array.isArray(r.checks)&&r.checks.indexOf(e.value)!==-1;});
 el('confidenceRating').value=validValue(r.rating,['1','2','3','4','5'],'');
 if(el('movementRating'))el('movementRating').value=validValue(r.movement,['easier','same','harder','not-tried'],'');
 el('reviewStatus').textContent=r.checks||r.sessions?'Previously saved for week '+w+'.':'';
 document.querySelectorAll('#sessionChecks input').forEach(function(e){e.checked=Array.isArray(r.sessions)&&r.sessions.indexOf(e.value)!==-1;});
}
document.querySelectorAll('select').forEach(function(e){
 if(e.id==='preferredCardio')e.addEventListener('change',function(){state.mainCardio=e.value;update();});
 else if(['weekReview','confidenceRating','movementRating'].indexOf(e.id)===-1)e.addEventListener('change',update);
});
document.querySelectorAll('[data-goal]').forEach(function(x){x.addEventListener('change',function(){
 if(choose('[data-goal]').length>3){x.checked=false;el('goalMessage').textContent='Choose no more than three priorities.';return;}update();
});});
document.querySelectorAll('[data-activity]').forEach(function(x){x.addEventListener('change',function(){
 if(x.checked&&choose('[data-activity]').length>3){x.checked=false;el('activityMessage').textContent='Choose up to three activities.';return;}
 if(x.checked){state.activities=state.activities.filter(function(a){return a!==x.value;});state.activities.push(x.value);if(cardioOptions([x.value]).length)state.mainCardio=x.value;}
 else state.activities=state.activities.filter(function(a){return a!==x.value;});
 if(!state.activities.length){state.activities=['walking'];document.querySelector('[data-activity][value="walking"]').checked=true;}
 update();
});});
if(el('savePlan'))el('savePlan').addEventListener('click',function(){fileDownload('BFit-50plus-week.txt',planText(),'text/plain;charset=utf-8');el('saveStatus').textContent='Your weekly plan was downloaded.';});
if(el('printPlan'))el('printPlan').addEventListener('click',function(){window.print();});
if(el('backup'))el('backup').addEventListener('click',backup);
if(el('restore'))el('restore').addEventListener('change',function(e){
 var file=e.target.files&&e.target.files[0];if(!file)return;
 if(file.size>100000){el('saveStatus').textContent='This file is too large for a guide backup.';return;}
 var reader=new FileReader();
 reader.onload=function(){try{var o=JSON.parse(reader.result);if(!o||o.version!==1||!o.answers||typeof o.answers!=='object')throw Error('Invalid format');if(conflict)return;
 const restored=readAnswers(o.answers);
 if(storedRaw!==null&&!confirm('Replace the choices and weekly reviews saved here with this backup? Cancel to download your current backup first.')){el('saveStatus').textContent='Restore canceled. Your saved choices are unchanged.';return;}
 if(reviewRequired())restored.reviewRequired=true;
 const before=state;state=restored;
 if(!persist()){state=before;renderGoals();renderStrength();renderMobility();renderPlan();return;}
 apply();update(true);updateReview();el('saveStatus').textContent='Your choices and reviews are restored.';}catch(err){el('saveStatus').textContent='That backup did not work. Try a JSON file downloaded from this guide.';}};
 reader.onerror=()=>{el('saveStatus').textContent='Unable to read the backup. Choose the file again.';};reader.readAsText(file);e.target.value='';
});
if(el('weekReview'))el('weekReview').addEventListener('change',updateReview);
if(el('saveReview'))el('saveReview').addEventListener('click',function(){
 var w=el('weekReview').value,checks=choose('#reviewChecks input'),rating=el('confidenceRating').value,sessions=choose('#sessionChecks input');
 const previous=state.reviews[w];state.reviews[w]={checks:checks,rating:rating,sessions:sessions,movement:el('movementRating')?el('movementRating').value:''};if(!persist()){
  if(previous)state.reviews[w]=previous;else delete state.reviews[w];
  el('reviewStatus').textContent='Save not confirmed. Keep your answers before reloading.';return;
 }
 el('reviewStatus').textContent='Week '+w+' saved in this browser. Download a backup if you want to transfer it.';
});
if(el('printProgress'))el('printProgress').addEventListener('click',function(){window.print();});
if(el('downloadProgress'))el('downloadProgress').addEventListener('click',function(){
 var lines=['BFit Keep Moving | My four-week activity notes'];
 for(var i=1;i<=4;i++){
   var r=state.reviews[i]||{};
   lines.push('Week '+i+': '+(r.sessions||[]).join(', ')+' | Highlights: '+(r.checks||[]).join(', ')+' | Confidence: '+(r.rating||'not rated')+' | Everyday movement: '+(r.movement||'not rated'));
 }
 fileDownload('BFit-50plus-progress.txt',lines.join('\n'),'text/plain;charset=utf-8');
});
if(el('confirmSafetyReturn'))el('confirmSafetyReturn').addEventListener('click',function(){
 if(!reviewRequired())return;
 var health=safetyStatus();if(conflict||foreignConcern(health)){el('returnSafetyStatus').textContent='Resolve the other safety concern in the guide where it was reported or reload your saved choices.';return;}
 if(!el('professionalAdvice').checked||!el('currentSafe').checked||state.confidence==='review'){el('returnSafetyStatus').textContent='Confirm both statements and update your current steadiness answer first. If the concern remains, follow your healthcare professional’s advice.';return;}
 for(var h of health.active){var result=ledger.resolve(ledgerSource,h.id,{advice:true,safeNow:true});if(!result.ok){el('returnSafetyStatus').textContent='Keep training stopped today. Confirm an appropriate return on a later day.';return;}}
 state.reviewRequired=false;el('professionalAdvice').checked=false;el('currentSafe').checked=false;if(!update()){state.reviewRequired=true;el('returnSafetyStatus').textContent='Return was not confirmed. Stay paused and reload.';return;}el('returnSafetyStatus').textContent='Return status recorded. Follow your professional’s activity and support recommendations.';
});
window.addEventListener?.('storage',function(e){if(e.key===key||e.key===null){lockChoices();}if(e.key===key||e.key===null||e.key?.startsWith('bfit-safety-v1:')){var health=safetyStatus();if(el('sharedSafetyNote')){el('sharedSafetyNote').hidden=health.ok&&!health.blocked&&!conflict;el('sharedSafetyNote').textContent='Safety or saved choices changed. Reload to review your current routine.';}if(el('returnSafety'))el('returnSafety').hidden=true;var originPanel=el('keepMovingOriginReturn');if(originPanel){originPanel.replaceChildren();globalThis.BFitSafetyLedger?.mountOriginReturn?.(originPanel,ledger,ledgerSource,function(){update();});}renderGoals();renderStrength();renderMobility();renderPlan();}});
apply();update(true);updateReview();
})();
