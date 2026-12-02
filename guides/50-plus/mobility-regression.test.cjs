function test(source,ledgerCode){
let n=0;
function assert(b,m){n++;if(!b)throw Error(m);}
function setup(saved,mode,otherEvents=null){
 const els={};
 function e(id){return els[id]||(els[id]={id,value:'',hidden:false,innerHTML:'',textContent:'',handlers:{},addEventListener(k,fn){this.handlers[k]=fn;}});}
 const ids=mode==='review'?['weekReview','confidenceRating','movementRating','reviewStatus','saveReview']:['level','ageGroup','days','minutes','confidence','strengthStyle','mobilityStyle','mobilityRoutine','planSummary','weekPlan','planExerciseDetails','returnSafety','professionalAdvice','currentSafe','confirmSafetyReturn','returnSafetyStatus','sharedSafetyNote'];
 ids.forEach(e);if(mode==='review')e('weekReview').value='1';
 const map=new Map(otherEvents||[]);map.set('bfit-50plus-v1',JSON.stringify(saved));const storage={get value(){return map.get('bfit-50plus-v1')},get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const document={getElementById(id){return els[id]||null},querySelector(){return null},querySelectorAll(sel){if(sel==='select')return ids.filter(x=>['weekReview','confidenceRating','movementRating','level','ageGroup','days','minutes','confidence','strengthStyle','mobilityStyle'].includes(x)).map(e);return []}};
 let day='2026-12-02',seq=0;const win={crypto:{randomUUID:()=>('test_50plus_'+String(++seq).padStart(16,'0'))}};class FixedDate extends Date{constructor(...a){super(...(a.length?a:[day+'T12:00:00Z']));}}new Function('globalThis','Date',ledgerCode)(win,FixedDate);new Function('document','localStorage','window',source)(document,storage,win);
 return {els,storage,e,map,ledger:win.BFitSafetyLedger.createStore(storage),nextDay:()=>{day='2026-12-03'}};
}
const base={level:'new',ageGroup:'50-64',days:'4',minutes:'20',confidence:'steady',mainCardio:'walking',strengthStyle:'home',activities:['walking'],goals:[],tries:[],reviews:{}};
for(const days of ['2','3','4','5','6','7'])for(const minutes of ['10','20','30','45'])for(const confidence of ['steady','support','review'])for(const mobilityStyle of ['none','seated','supported','whole'])for(const ageGroup of ['50-64','65-plus'])for(const level of ['new','returning','active']){
 const {els,storage}=setup({...base,days,minutes,confidence,mobilityStyle,ageGroup,level},'plan');
 const {weekPlan,planSummary,planExerciseDetails,mobilityRoutine}=els;
 const expected=confidence==='review'?'none':confidence==='support'&&mobilityStyle==='whole'?'supported':mobilityStyle;
 const label={seated:'Seated mobility',supported:'Supported mobility',whole:'Whole-body mobility'}[expected];
 assert(JSON.parse(storage.value).mobilityStyle===mobilityStyle,'selected choice must persist');
 if(confidence==='review'){
 assert(weekPlan.innerHTML.includes('Ask about your falls or dizziness'),'review safety branch');
 assert(!planExerciseDetails.innerHTML.includes('Try up to 5'),'review has no new mobility exercises');
 assert(!mobilityRoutine.innerHTML.includes('<ol'),'review has no routine');
 }else{
 assert((weekPlan.innerHTML.match(/class="day"/g)||[]).length===Number(days),'day count');
 assert(planSummary.innerHTML.includes('2 strength sessions'),'strength count');
 assert(planSummary.innerHTML.includes('not automatically moderate cardio'),'no cardio inflation');
 if(label){assert(mobilityRoutine.innerHTML.includes(label),'routine label');assert(planExerciseDetails.innerHTML.includes(label),'downloadable plan details');assert(weekPlan.innerHTML.includes('within this time'),'time budget');}
 else assert(!mobilityRoutine.innerHTML.includes('<ol'),'optional default');
 if(confidence==='support'&&mobilityStyle==='whole')assert(!mobilityRoutine.innerHTML.includes('Whole-body mobility'),'supported fallback');
 }
}
for(const bad of [undefined,null,'bogus']){
const x=setup({...base,mobilityStyle:bad},'plan');assert(JSON.parse(x.storage.value).mobilityStyle==='none','legacy/malformed fallback');
}
const hold=setup({...base,confidence:'review',mobilityStyle:'whole'},'plan');hold.els.confidence.value='steady';hold.els.confidence.handlers.change();assert(!hold.els.mobilityRoutine.innerHTML.includes('<ol'),'changing confidence cannot erase concern');assert(JSON.parse(hold.storage.value).reviewRequired===true,'persistent review concern');const reloaded=setup(JSON.parse(hold.storage.value),'plan');assert(!reloaded.els.mobilityRoutine.innerHTML.includes('<ol'),'review concern survives reload');
const shared=setup({...base,confidence:'review',mobilityStyle:'whole'},'plan');assert(shared.ledger.inspect('first-5k').blocked,'fall/dizziness concern shared with personalized guides');shared.els.confidence.value='steady';shared.els.confidence.handlers.change();shared.els.professionalAdvice.checked=true;shared.els.currentSafe.checked=true;shared.els.confirmSafetyReturn.handlers.click();assert(shared.ledger.inspect('first-5k').blocked,'same-day return cannot clear shared hold');shared.nextDay();shared.els.confirmSafetyReturn.handlers.click();assert(!shared.ledger.inspect('first-5k').blocked&&JSON.parse(shared.storage.value).reviewRequired===false,'later advised return clears own shared hold');const external=setup({...base,mobilityStyle:'whole'},'plan');const foreign=external.ledger.report('first-5k','broad');assert(foreign.ok,'foreign report fixture');const reloadedExternal=setup({...base,mobilityStyle:'whole'},'plan',[...external.map]);assert(!reloadedExternal.els.mobilityRoutine.innerHTML.includes('<ol')&&reloadedExternal.els.returnSafety.hidden&&reloadedExternal.els.weekPlan.innerHTML.includes('Review safety'),'foreign concern blocks personalized plan and origin return');
const r=setup({...base,reviews:{1:{rating:'4',checks:[],sessions:['strength']}}},'review');
assert(r.els.confidenceRating.value==='4','legacy review rating');
assert(r.els.movementRating.value==='','legacy review no invented outcome');
r.els.movementRating.value='same';r.els.confidenceRating.value='5';r.els.saveReview.handlers.click();
const result=JSON.parse(r.storage.value).reviews[1];assert(result.movement==='same'&&result.rating==='5','independent outcome persisted');
const restored=setup(JSON.parse(r.storage.value),'review');assert(restored.els.movementRating.value==='same','review reload');
return n;
}
if (typeof module !== 'undefined' && require.main === module) { const fs=require('node:fs'); const path=require('node:path'); const source=fs.readFileSync(path.join(__dirname,'keep-moving.js'),'utf8'); console.log('Keep Moving mobility: '+test(source,fs.readFileSync(path.join(__dirname,'../../shared/safety-ledger.js'),'utf8'))+' assertions passed'); }
