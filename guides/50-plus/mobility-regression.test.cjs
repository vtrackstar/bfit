function test(source){
let n=0;
function assert(b,m){n++;if(!b)throw Error(m);}
function setup(saved,mode){
 const els={};
 function e(id){return els[id]||(els[id]={id,value:'',hidden:false,innerHTML:'',textContent:'',handlers:{},addEventListener(k,fn){this.handlers[k]=fn;}});}
 const ids=mode==='review'?['weekReview','confidenceRating','movementRating','reviewStatus','saveReview']:['level','ageGroup','days','minutes','confidence','strengthStyle','mobilityStyle','mobilityRoutine','planSummary','weekPlan','planExerciseDetails'];
 ids.forEach(e);if(mode==='review')e('weekReview').value='1';
 const storage={value:JSON.stringify(saved),getItem(){return this.value},setItem(k,v){this.value=v}};
 const document={getElementById(id){return els[id]||null},querySelector(){return null},querySelectorAll(sel){if(sel==='select')return ids.filter(x=>['weekReview','confidenceRating','movementRating','level','ageGroup','days','minutes','confidence','strengthStyle','mobilityStyle'].includes(x)).map(e);return []}};
 new Function('document','localStorage','window',source)(document,storage,{});
 return {els,storage,e};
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
const r=setup({...base,reviews:{1:{rating:'4',checks:[],sessions:['strength']}}},'review');
assert(r.els.confidenceRating.value==='4','legacy review rating');
assert(r.els.movementRating.value==='','legacy review no invented outcome');
r.els.movementRating.value='same';r.els.confidenceRating.value='5';r.els.saveReview.handlers.click();
const result=JSON.parse(r.storage.value).reviews[1];assert(result.movement==='same'&&result.rating==='5','independent outcome persisted');
const restored=setup(JSON.parse(r.storage.value),'review');assert(restored.els.movementRating.value==='same','review reload');
return n;
}
if (typeof module !== 'undefined' && require.main === module) { const fs=require('node:fs'); const path=require('node:path'); const source=fs.readFileSync(path.join(__dirname,'keep-moving.js'),'utf8'); console.log('Keep Moving mobility: '+test(source)+' assertions passed'); }
