// Pure, local running/timer planning candidate. No scheduling, persistence,
// execution, performance logging or audio permission side effects.
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const fail=message=>{throw new Error(message);};
function range(value,label){
 if(!Array.isArray(value)||value.length!==2||!int(value[0],1,86400)||!int(value[1],value[0],86400))fail(label+" needs positive whole-second minimum and maximum.");
 return value;
}
function draw(min,max,random){
 if(min===max)return min;
 const value=random();
 if(!Number.isFinite(value)||value<0||value>=1)fail("Invalid random source.");
 return min+Math.floor(value*(max-min+1));
}
function split(total,count,[min,max],random){
 const result=[];
 for(let left=count;left>0;left--){
  const next=draw(Math.max(min,total-(left-1)*max),Math.min(max,total-(left-1)*min),random);
  result.push(next);total-=next;
 }
 return result;
}
const timed=(label,seconds,effort)=>({label,target:{value:seconds,unit:"s"},effort});
export function generateFartlek({totalSeconds,easySeconds,fastSeconds,maxFastSeconds=null}={},random=Math.random){
 if(!int(totalSeconds,3,86400))fail("Choose a main effort duration in whole seconds.");
 const easy=range(easySeconds,"Easy effort"),fast=range(fastSeconds,"Faster effort");
 if(maxFastSeconds!==null&&!int(maxFastSeconds,1,totalSeconds))fail("Choose a valid maximum faster-effort time.");
 if(typeof random!=="function")fail("Invalid random source.");
 const feasible=[];
 // Start AND finish easy. Enumerate feasible alternation counts, then choose
 // a feasible fast-time total and partition both totals without truncation.
 // A 201-segment cap bounds UI/storage work, not a training recommendation.
 for(let n=1;n<=100;n++){
  const low=Math.max(n*fast[0],totalSeconds-(n+1)*easy[1]);
  const high=Math.min(n*fast[1],totalSeconds-(n+1)*easy[0],maxFastSeconds??totalSeconds);
  if(low<=high)feasible.push({n,low,high});
 }
 if(!feasible.length)fail("These ranges cannot fit the selected duration and faster-effort limit. Adjust the ranges or total time.");
 const {n,low,high}=feasible[draw(0,feasible.length-1,random)];
 const fastTotal=draw(low,high,random);
 const e=split(totalSeconds-fastTotal,n+1,easy,random),f=split(fastTotal,n,fast,random);
 const segments=[];
 for(let i=0;i<n;i++)segments.push(timed("Easy",e[i],"easy"),timed("Faster",f[i],"faster"));
 segments.push(timed("Easy",e[n],"easy"));
 return {mode:"random-fartlek",totalSeconds,fastSeconds:fastTotal,segments};
}
function target(value,label){
 if(!value||!Number.isFinite(value.value)||value.value<=0||!["s","m","km","mi","yd"].includes(value.unit)||value.value>(value.unit==="s"?86400:1000000))fail(label+" needs a positive duration or distance with a supported unit.");
 if(value.unit==="s"&&!Number.isSafeInteger(value.value))fail(label+" needs whole seconds.");
 return {value:value.value,unit:value.unit};
}
const phase=(label,quantity,effort="easy")=>({label,target:target(quantity,label),effort});
function repeats(rounds){
 if(!int(rounds,1,100))fail("Choose 1–100 rounds.");
 return rounds;
}
function safeLabel(value){
 if(typeof value!=="string"||!value.trim()||value.trim().length>120||/[\u0000-\u001f\u007f]/.test(value))fail("Enter a short station name.");
 return value.trim();
}
export function buildRunningSession({warmup=null,main,cooldown=null}={},random=Math.random){
 if(!main||typeof main!=="object")fail("Choose a main running effort.");
 let segments=[],generated=null;
 switch(main.mode){
 case "continuous":segments=[phase("Main effort",main.target,"self-directed")];break;
 case "fixed-intervals":
 case "run-walk":{
  const walk=main.mode==="run-walk",n=repeats(main.rounds);
  const work=phase(walk?"Run":"Work",main.work,walk?"run":"work");
  const recovery=phase(walk?"Walk":"Easy recovery",main.recovery,walk?"walk":"easy");
  for(let i=0;i<n;i++){
   segments.push({...work,target:{...work.target},round:i+1});
   if(i<n-1||main.includeFinalRecovery===true)segments.push({...recovery,target:{...recovery.target},round:i+1});
  }
  break;
 }
 case "custom-circuit":{
  const n=repeats(main.rounds);
  if(!Array.isArray(main.stations)||main.stations.length<1||main.stations.length>30||n*main.stations.length>201)fail("Choose 1–30 stations and at most 201 main-effort segments.");
  const stations=main.stations.map(s=>phase(safeLabel(s.label),s.target,"self-directed"));
  for(let i=0;i<n;i++)for(const station of stations)segments.push({...station,target:{...station.target},round:i+1});
  break;
 }
 case "random-fartlek":generated=generateFartlek(main,random);segments=generated.segments;break;
 default:fail("Unsupported running format.");
 }
 const timeline=[...(warmup?[{...phase("Warm-up",warmup),section:"warmup"}]:[]),...segments.map(s=>({...s,section:"main"})),...(cooldown?[{...phase("Cool-down",cooldown),section:"cooldown"}]:[])];
 const knownTimeSeconds=timeline.filter(s=>s.target.unit==="s").reduce((sum,s)=>sum+s.target.value,0);
 if(knownTimeSeconds>86400)fail("Total timed portions exceed 24 hours.");
 return {schema:"bfit-running-timeline-candidate-v1",mode:main.mode,sections:{warmup:!!warmup,cooldown:!!cooldown},segments:timeline,mainFastSeconds:generated?.fastSeconds??null,totalSeconds:timeline.every(s=>s.target.unit==="s")?knownTimeSeconds:null,knownTimeSeconds,executionAuthorized:false,saveAuthorized:false};
}
