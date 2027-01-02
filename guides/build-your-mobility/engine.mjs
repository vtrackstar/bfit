// Development draft: goal-specific progression, independent of Gamer Fit state.
// Stable movement keys link selection and history; side-specific practice is tracked separately.
export const movements=[
{key:'reach',area:'shoulders',name:'Reach overhead',side:true,steps:['Sit on a stable chair or stand comfortably. Raise the assigned arm a short distance in front of you, then lower it. Use the other hand to assist lightly if needed.','Sit or stand tall. Raise the assigned arm forward and upward as far as comfortable, then lower it. Let your shoulder blade move naturally without leaning back.','Hold your arm near the end of your comfortable reach for 3 seconds, then lower slowly.','Take about 4 seconds to raise your arm and another 4 seconds to lower it.']},
{key:'turn',area:'upper-back',name:'Turn your chest',side:true,steps:['Sit on a stable chair with feet planted and hands on thighs. Turn your chest a little toward the assigned side, then return to center.','Sit with feet planted, cross your arms comfortably and turn your chest toward the assigned side while your hips face forward, then return to center.','Pause for 3 seconds at a comfortable turn, then return.','Return slowly over 4 seconds without leaning.']},
{key:'hip-in',area:'hips',name:'Turn thigh inward',side:true,steps:['Sit on a sturdy chair, knees bent and feet on the floor. Move the working foot a little outward while keeping the working thigh facing forward; do not force it with your other foot.','Sit on a sturdy chair with knees bent. Keep the assigned thigh facing forward and unweight that foot slightly. Move it outward and back without twisting or forcing the knee.','Hold foot outward for 3 seconds, without forcing the knee.','Return your foot over 4 seconds.']},
{key:'hip-out',area:'hips',name:'Turn thigh outward',side:true,steps:['Sit on a sturdy chair, knees bent and feet on the floor. Move the working foot a little inward while keeping the working thigh facing forward; do not force it with your other foot.','Sit on a sturdy chair with knees bent. Keep the assigned thigh facing forward and unweight that foot slightly. Move it inward and back without twisting or forcing the knee.','Hold foot inward for 3 seconds, then return.','Return your foot over 4 seconds.']},
{key:'knee-lift',area:'hips',name:'Lift your knee',side:true,steps:['Sit upright on a stable chair, both feet planted. Support the underside of the assigned thigh with your hands as you lift the knee a little, then lower the foot.','Sit upright on a stable chair, both feet planted. Lift the assigned knee without using your hands or leaning back, then lower the foot.','Hold knee lifted for 3 seconds, then lower.','Lower your knee over 4 seconds.']},
{key:'side-shift',area:'lateral',name:'Shift weight sideways',side:true,steps:['Hold sturdy support and shift toward one leg, bending that knee slightly.','Hold a fixed counter with feet comfortably apart. Shift weight toward the assigned leg, bend that knee a little and return to center smoothly.','Hold the comfortable side shift for 3 seconds.','Return to center over 4 seconds.']},
{key:'ankle',area:'ankles',name:'Move knee forward over foot',side:true,steps:['Face a wall with hands supported; shift front knee forward slightly, heel down.','Move knee forward and back through comfortable range.','Pause at a comfortable forward position for 3 seconds.','Return slowly over 4 seconds.']},
{key:'foot',area:'ankles',name:'Notice foot pressure',side:false,steps:['Sit on a stable chair with both feet planted. Notice pressure beneath your heels and the balls of your feet. Gently shift pressure forward and back with both feet remaining on the floor; one cycle is one repetition.','Stand on a level, non-slip surface holding a fixed support. Shift weight gently forward and back without lifting your feet; one cycle is one repetition.','With support, pause at a comfortable pressure shift for 3 seconds.','Shift back slowly without losing balance.']},
{key:'hinge',area:'hamstrings',name:'Move hips backward',side:false,steps:['Stand near a wall behind you; soften knees and move hips back a little.','Touch hips gently to wall and stand again.','Pause briefly before standing, keeping balance.','Move hips backward slowly over 4 seconds.']},
{key:'hand',area:'hands',name:'Open and close your hand',side:true,steps:['Rest forearm on a table and gently open fingers.','Open and close your hand and touch thumb to each fingertip.','Pause with fingers comfortably spread for 3 seconds.','Close fingers slowly without squeezing hard.']},
{key:'neck',area:'neck',name:'Turn your head',side:true,steps:['Sit supported and turn head a small comfortable amount.','Turn head comfortably and return without forcing.','Pause briefly at a comfortable turn.','Return slowly without forcing.']},
{key:'chair',area:'knees',name:'Stand from a chair',side:false,steps:['Use a sturdy chair and hands as needed to stand and sit.','Stand and sit with the assistance you need.','Pause just before sitting if comfortable and safe.','Sit slowly over 4 seconds using support as needed.']},

{key:'calf-raise',area:'ankles',name:'Supported calf raise',side:false,strength:true,steps:['Hold a sturdy counter with both hands. Rise a small distance onto the balls of both feet, then lower.','Rise onto both forefeet to a comfortable height and lower with control; keep support.','Pause at the top for 3 seconds and lower slowly.','Lower over 4 seconds while keeping your balance.']},
{key:'lateral-strength',area:'lateral',name:'Supported lateral lunge',side:true,strength:true,steps:['Hold a fixed counter. Take a comfortable wide stance and shift a small distance toward the working leg.','Bend the working knee as hips move back, then push through that foot to return. Use support throughout.','Pause for 3 seconds in a comfortable shallow lunge, then return.','Lower over 4 seconds and return smoothly. Do not chase depth.']},
{key:'hinge-strength',area:'hamstrings',name:'Romanian deadlift practice',side:false,strength:true,steps:['Practice an unloaded hip hinge: soften knees, move hips back, then stand.','Hinge with empty hands or two light dumbbells if already familiar with lifting. Keep weights close to thighs.','Pause briefly where you can maintain control, then stand.','Lower over 4 seconds with manageable resistance. Stop before losing control.']},
{key:'knee-strength',area:'hips',name:'Standing supported knee lift',side:true,strength:true,steps:['Hold a sturdy counter, shift weight onto the other leg and lift the working knee slightly.','Stand beside a fixed counter and hold it for balance. Lift the assigned knee to a comfortable height without leaning back, then lower the foot slowly.','Hold the knee up for 3 seconds while breathing normally.','Lower over 4 seconds. Maintain hand support as needed.']},
{key:'wall-slide',area:'shoulders',name:'Wall slide',side:false,strength:true,steps:['Face a wall with forearms resting against it at a comfortable height. Slide upward a small distance and return.','Slide forearms upward and down through comfortable range, letting shoulder blades move.','Pause for 3 seconds at a comfortable height, then return.','Slide down slowly over 4 seconds without forcing the shoulders.']},
{key:'wrist-load',area:'hands',name:'Supported wall hand pressure',side:false,strength:true,steps:['Place palms on a wall at a comfortable height and stand close. Gently shift a little weight toward your hands.','Stand close to a stable wall with palms at a comfortable height. Gently shift a little weight toward your hands, then return. Keep both feet grounded and choose a comfortable wrist angle.','Hold light pressure for 3 seconds, then release.','Gradually release pressure over 4 seconds. Avoid painful wrist positions.']}

];
// Each coaching tuple supplies purpose, expected sensation, easier option and stop signal, in that order.
export const coaching={
  "reach": [
    "Practice reaching a shelf or raising an arm overhead.",
    "Muscular effort around the shoulder or a mild stretch along the side of your body.",
    "Raise the arm only partway; sit if standing is difficult.",
    "Shoulder pinching or sharp pain."
  ],
  "turn": [
    "Practice turning your chest to look or reach to the side.",
    "Gentle effort around your ribs or upper back.",
    "Keep hands on thighs and turn a shorter distance.",
    "Sharp back or rib pain."
  ],
  "hip-in": [
    "Practice turning the thigh inward without twisting the knee.",
    "Effort around the hip; a stretch is optional.",
    "Move the working foot outward a shorter distance.",
    "Groin pinching or knee pain."
  ],
  "hip-out": [
    "Practice turning the thigh outward, as when preparing to sit cross-legged.",
    "Effort around the hip or buttock.",
    "Move the working foot inward a shorter distance.",
    "Groin pinching or knee pain."
  ],
  "knee-lift": [
    "Practice lifting the thigh for stairs or stepping over an object.",
    "Effort at the front of the hip or thigh.",
    "Lift less high or support the thigh with your hands.",
    "Sharp groin pain or pinching."
  ],
  "side-shift": [
    "Practice moving your weight toward one leg.",
    "Pressure under the working foot and effort in the thigh or hip.",
    "Use both hands on support and shift less.",
    "Sharp groin or knee pain, or loss of balance."
  ],
  "ankle": [
    "Practice moving your shin forward over your foot.",
    "A mild calf stretch or effort around the ankle.",
    "Move the knee a shorter distance with the heel down.",
    "Pinching at the front of the ankle or sharp pain."
  ],
  "foot": [
    "Notice how pressure changes under your feet.",
    "Changing pressure under the heel and forefoot.",
    "Stay seated with both feet planted.",
    "New numbness, dizziness or loss of balance."
  ],
  "hinge": [
    "Practice bending at the hips for reaching toward the floor.",
    "Mild tension behind the thighs or effort around the hips.",
    "Stand closer to the wall and move a shorter distance.",
    "Sharp back or leg pain."
  ],
  "hand": [
    "Practice opening your fingers and coordinating your thumb.",
    "Light muscular effort in the hand or forearm.",
    "Move fewer fingers at once or use a smaller motion.",
    "Pain, tingling or locking."
  ],
  "neck": [
    "Practice turning your head to look to the side.",
    "Gentle movement or mild tension around the neck.",
    "Turn a shorter distance without pulling with your hands.",
    "Dizziness, new headache, radiating symptoms or sharp pain."
  ],
  "chair": [
    "Practice standing up and sitting down with control.",
    "Effort in the thighs and buttocks.",
    "Use a higher stable seat or hand support.",
    "Sharp pain, dizziness or loss of balance."
  ],
  "calf-raise": [
    "Build strength for rising onto your toes and controlling the descent.",
    "Effort in the calves.",
    "Rise a shorter distance with both hands supported.",
    "Sharp calf, heel or ankle pain."
  ],
  "lateral-strength": [
    "Build strength while lowering sideways and pushing back to the middle.",
    "Effort in the working thigh and hip; the other inner thigh may feel a mild stretch.",
    "Use a narrower stance and shallower bend.",
    "Sharp groin or knee pain, or instability."
  ],
  "hinge-strength": [
    "Build strength through the hip hinge, including controlled lowering.",
    "Effort in the buttocks and back of the thighs.",
    "Use no weights and shorten the hinge.",
    "Sharp back or leg pain."
  ],
  "knee-strength": [
    "Build control of the raised thigh while standing.",
    "Effort at the front of the lifted hip and in the supporting leg.",
    "Lift less high and keep both hands on support.",
    "Groin pinching or loss of balance."
  ],
  "wall-slide": [
    "Practice overhead movement with light wall support.",
    "Gentle effort around the shoulders and upper back.",
    "Slide a shorter distance.",
    "Shoulder pinching or sharp pain."
  ],
  "wrist-load": [
    "Gradually practice accepting light pressure through your hands.",
    "Light pressure in the palms and muscular effort around the forearms.",
    "Stand closer to the wall and shift less weight.",
    "Wrist pain, tingling or numbness."
  ]
};
export const modes=['general','targeted','control','complement'];
export const identity=item=>item.key+':'+item.side;
// Time budget is an estimate: fixed per-item overhead plus repetition time according to the control level.
export const estimateSeconds=item=>(movements.find(m=>m.key===item.key)?.strength?90:45)+item.reps*(item.level===3?8:item.level===2?7:4);
export function buildPlan({mode='general',area='hips',difficulty='active',minutes=10,side='both',flexible=false,existing=[],previous=[],strength=false,movement='all',now=new Date().toISOString()}={}){
 if(!modes.includes(mode))throw Error('Unknown mode');
 // General movement practice uses a fixed cross-area roster; strength work is opt-in outside that mode.
 let list=mode==='general'?['foot','hinge','reach','turn','ankle','knee-lift'].map(k=>movements.find(m=>m.key===k)):movements.filter(m=>m.area===area&&(!m.strength||strength));
 if(mode!=='general'&&movement!=='all')list=list.filter(m=>m.key===movement);
 if(mode!=='general'&&strength&&movement==='all')list=[...list.filter(m=>m.strength),...list.filter(m=>!m.strength)];
 // Existing exercises are excluded by movement key to avoid adding duplicate practice.
 if(mode==='complement')list=list.filter(m=>!existing.includes(m.key));
 // Difficulty is a requested control goal; newly selected strength movements still start at level zero.
 const level=({assisted:0,active:1,hold:2,return:3,awareness:0,maintain:1}[difficulty]??1);
 const budget=Math.max(5,Math.min(25,Number(minutes)||10))*60;
 let spent=0,plan=[];
 for(const m of list){
 // Keep a bilateral movement as a single item and unilateral sides as distinct history identities.
 const sides=m.side?(side==='both'?['left','right']:[side==='left'?'left':'right']):['both'];
 const group=sides.map(s=>{
 // Rebuild from prior state only when both movement key and side match.
 const prior=previous.find(i=>i.key===m.key&&i.side===s);
 const controlOnly=flexible||mode==='control';
 if(!prior)return {key:m.key,side:s,level:m.strength?0:level,reps:4,streak:0,paused:false,maintain:difficulty==='maintain',goalDifficulty:difficulty,goalLevel:level,controlOnly,history:[]};
 const last=prior.history.at(-1);
 const gap=last?(Date.parse(now)-Date.parse(last.date))/86400000:0;
 // Retain achieved maintenance unless the goal changes; gaps and changed practice conditions reset progression credit.
 const changedGoal=prior.goalDifficulty!=null&&prior.goalDifficulty!==difficulty; const maintain=difficulty==='maintain'||(!changedGoal&&!!prior.maintain); return {...prior,budgetDeferred:false,maintain,goalDifficulty:difficulty,goalLevel:level,controlOnly,streak:gap>=7||prior.maintain!==maintain||prior.controlOnly!==controlOnly||changedGoal?0:prior.streak,recheck:prior.recheck||gap>=14};
 });
 // Include a whole selected movement group only if its estimated cost fits; do not silently drop one assigned side.
 const cost=group.reduce((a,i)=>a+(i.paused?0:estimateSeconds(i)),0);
 if(spent+cost>budget)continue;
 plan.push(...group);spent+=cost;
 }
 return plan;
}
export function feedback(item,result,recovered=true,goalMet=false,date=new Date().toISOString()){
 // A paused movement cannot progress from ordinary feedback; resumption uses the session-level confirmation path.
 if(item.paused)return item;
 if(!['pain','comfortable','challenging','help','uncontrolled'].includes(result))throw Error('Unknown feedback');
 // Same-date repeat feedback does not earn extra progression credit; pain can still interrupt the session.
 if(item.history.some(h=>h.date.slice(0,10)===date.slice(0,10))&&result!=='pain')return item;
 // Record the level and reps practiced before any next-session adjustment.
 const next={...item,recheck:false,history:[...item.history,{date,result,recovered,level:item.level,reps:item.reps}]};
 if(result==='pain'){next.paused=true;next.streak=0;return next;}
 // An achieved goal becomes maintenance only after comfortable, recovered practice.
 if(goalMet&&result==='comfortable'&&recovered){next.maintain=true;next.streak=0;return next;}
 // Reduce control demand first, then repetitions at the lowest level; never progress on poor control.
 if(result==='help'||result==='uncontrolled'){next.level=Math.max(0,item.level-1);if(item.level===0)next.reps=Math.max(2,item.reps-1);next.streak=0;return next;}
 if(result!=='comfortable'||!recovered||item.maintain){next.streak=0;return next;}
 const last=item.history.at(-1);
 const gap=last?(Date.parse(date)-Date.parse(last.date))/86400000:0;
 // After a longer gap or explicit recheck, the return exposure does not count toward the next advancement.
 if(gap>=14||item.recheck){next.streak=0;return next;}
 if(gap>=7){next.streak=0;return next;}
 next.streak=item.streak+1;
 // Two qualifying exposures trigger one level or repetition change; the streak resets after the adjustment.
 if(next.streak>=2){
 if(item.level===0||item.level===1||(item.level===2&&item.goalLevel===3)){next.level=item.level+1;}
 else if(item.reps<8){next.reps=item.reps+1;}
 next.streak=0;
 }
 return next;
}
// Session-level gate: an interrupted practice cannot award progression to another item.
export function sessionFeedback(plan,hold,index,result,recovered=false,goalMet=false,date=new Date().toISOString()){
 if(hold)return {plan,hold,accepted:false};
 const item=plan[index];if(!item)return {plan,hold:null,accepted:false};
 const updated=feedback(item,result==='unsure'?'pain':result,recovered,goalMet,date);
 if(result!=='pain'&&result!=='unsure')return {plan:plan.map((p,i)=>i===index?updated:p),hold:null,accepted:updated!==item};
 // Symptom interruption restores same-day starting dose across the roster and marks that day's history as interrupted.
 const day=date.slice(0,10),next=plan.map((p,i)=>{
  const q=i===index?updated:p,first=q.history.find(h=>h.date.slice(0,10)===day);
  return {...q,streak:0,recheck:true,...(first?{level:first.level,reps:first.reps,maintain:false}:{}),history:q.history.map(h=>h.date.slice(0,10)===day?{...h,interrupted:true}:h)};
 });
 return {plan:next,hold:{date,key:item.key,side:item.side,reason:result},accepted:true};
}
// Candidate budget guard: preserve practice credit and the current roster; never block symptom reporting.
export function budgetedSessionFeedback(plan,hold,index,result,recovered=false,goalMet=false,date=new Date().toISOString(),budgetSeconds=null){
 const q=sessionFeedback(plan,hold,index,result,recovered,goalMet,date);
 if(!q.accepted||q.hold)return q;
 const old=plan[index],next=q.plan[index];
 // Defer only an advancement that would exceed the session time budget, retaining the recorded practice.
 const advanced=next.level>old.level||next.reps>old.reps;
 const total=q.plan.reduce((a,i)=>a+(i.paused?0:estimateSeconds(i)),0);
 if(advanced&&Number.isFinite(budgetSeconds)&&budgetSeconds>0&&total>budgetSeconds){
  return {...q,budgetDeferred:true,plan:q.plan.map((i,j)=>j===index?{...i,level:old.level,reps:old.reps,streak:Math.min(1,old.streak),budgetDeferred:true}:i)};
 }
 return {...q,plan:q.plan.map((i,j)=>j===index?{...i,budgetDeferred:false}:i)};
}
// External safety interruption applies the same day-level rollback to every movement, not just the selected item.
export function interruptSession(plan,hold,date=new Date().toISOString()){
 if(hold)return {plan,hold,accepted:false};
 const day=date.slice(0,10);
 return {plan:plan.map(p=>{const first=p.history.find(h=>h.date.slice(0,10)===day);return {...p,streak:0,recheck:true,...(first?{level:first.level,reps:first.reps,maintain:false}:{}),history:p.history.map(h=>h.date.slice(0,10)===day?{...h,interrupted:true}:h)};}),hold:{date,reason:'shared-safety'},accepted:true};
}
export function resumeSession(plan,hold,confirmation,date=new Date().toISOString()){
 // Resume requires both confirmations and a later calendar date; the next practice is deliberately easier and rechecked.
 if(!hold||confirmation?.advice!==true||confirmation?.safeNow!==true||date.slice(0,10)<=hold.date.slice(0,10))return {plan,hold,accepted:false};
 return {plan:plan.map(p=>({...p,paused:false,budgetDeferred:false,streak:0,recheck:true,level:Math.max(0,p.level-1),reps:Math.max(2,Math.min(p.reps,4))})),hold:null,accepted:true};
}
// Hold and slow-return instructions build on the active movement instruction; control-only practice must not seek extra range.
export function instruction(item){const m=movements.find(m=>m.key===item.key);if(!m)return '';const base=item.level>=2?m.steps[1]+' '+m.steps[item.level]:m.steps[item.level];return base+(item.controlOnly?' Stay within your familiar comfortable range; do not aim for extra depth.':'');}
export function needsRecheck(item,now=new Date().toISOString()){const last=item.history.at(-1);return !!item.recheck||!!last&&(Date.parse(now)-Date.parse(last.date))/86400000>=14;}

