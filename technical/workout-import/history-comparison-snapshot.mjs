// Bounded comparison-only snapshot; no identity or persistence authority.
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=10000;
const role=x=>['unknown','working','warmup'].includes(x);
export function validateHistoricalComparisonSnapshot(x){
 if(x?.schema!==1||!Number.isSafeInteger(x.historyRevision)||x.historyRevision<0||!Array.isArray(x.existing)||x.existing.length>10000)throw Error('Invalid history comparison snapshot');
 let total=0;const ids=new Set();
 const existing=x.existing.map(s=>{
  if(typeof s.id!=='string'||!s.id.trim()||s.id.length>120||ids.has(s.id)||!validDate(s.date)||!Array.isArray(s.entries)||!s.entries.length||s.entries.length>10000)throw Error('Invalid comparison workout');
  ids.add(s.id);total+=s.entries.length;if(total>50000)throw Error('Comparison result limit exceeded');
  return {id:s.id,date:s.date,entries:s.entries.map(e=>{
   if(!/^BFIT-\d{5,}$/.test(e.exerciseId)||!(e.reps===null||positive(e.reps))||!role(e.role)||!(e.sideBasis===null||['per-leg','per-arm','per-side'].includes(e.sideBasis)))throw Error('Invalid comparison result');
   if(e.sideReps!==null&&(!positive(e.sideReps?.left)||!positive(e.sideReps?.right)))throw Error('Invalid side repetitions');
   if(e.repSegments!==null&&(!Array.isArray(e.repSegments)||!e.repSegments.length||e.repSegments.length>20||!e.repSegments.every(positive)))throw Error('Invalid repetition segments');
   if(e.load!==null&&(!Number.isFinite(e.load?.amount)||e.load.amount<0||e.load.amount>10000||!['lb','kg'].includes(e.load.unit)||!['combined','per-implement','per-side','machine-display'].includes(e.load.basis)))throw Error('Invalid comparison resistance');
   if(e.height!==null&&(!Number.isFinite(e.height?.value)||e.height.value<=0||e.height.value>10000||!['in','cm','m'].includes(e.height.unit)))throw Error('Invalid comparison height');
   if(e.reps===null&&e.sideReps===null&&e.height===null)throw Error('Comparison result missing measurement');
   return {exerciseId:e.exerciseId,reps:e.reps,sideReps:e.sideReps,repSegments:e.repSegments,sideBasis:e.sideBasis,load:e.load?{amount:e.load.amount,unit:e.load.unit,basis:e.load.basis}:null,height:e.height?{value:e.height.value,unit:e.height.unit}:null,role:e.role};
  })};
 });
 return {schema:1,historyRevision:x.historyRevision,existing};
}
