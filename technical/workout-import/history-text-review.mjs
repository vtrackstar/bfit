import {inventoryHistoricalText} from './history-text-inventory.mjs';
// Review-only lexical candidates. All associations and units require explicit approval.
const aliases=new Map(Object.entries({
 'pull up':'Pull-up','pull ups':'Pull-up','pulls up':'Pull-up',
 'db bench press':'Dumbbell bench press','dumbbell bench press':'Dumbbell bench press',
 'barbell bench press':'Barbell bench press','bar bench press':'Barbell bench press',
 'cable seated row':'Seated cable row','cable seated rows':'Seated cable row','seated cable row':'Seated cable row','seated cable rows':'Seated cable row',
 'incline machine press':'Incline machine chest press','inclined chest press':'Incline chest press (equipment unresolved)','machine incline press':'Incline machine chest press','incline chest press machine':'Incline machine chest press',
 'db curls':'Dumbbell curl','db bicep curl':'Dumbbell curl','db bicep curls':'Dumbbell curl','bicep curls':'Biceps curl (equipment unresolved)','bicep curl':'Biceps curl (equipment unresolved)',
 'cable triceps pull downs':'Cable triceps pushdown','cable tricep pull downs':'Cable triceps pushdown',
 'db cleans':'Dumbbell clean','db reverse lunges':'Dumbbell reverse lunge','db lunges':'Dumbbell lunge (direction unresolved)','db walking lunges':'Dumbbell walking lunge',
 'db goblet squat':'Dumbbell goblet squat','db goblet squats':'Dumbbell goblet squat','goblet squat':'Goblet squat','barbell squat':'Barbell squat','split squat':'Split squat','rdl':'Romanian deadlift',
 'hip abduction':'Hip abduction','hip adduction':'Hip adduction','box jumps':'Box jump','jump box':'Box jump','skull crushers':'Skull crusher (equipment unresolved)','skullcrushers':'Skull crusher (equipment unresolved)','db skullcrushers':'Dumbbell skull crusher',
 'nordic curls':'Nordic curl','reverse nordic curls':'Reverse Nordic curl','glute bridges':'Glute bridge','leg curl':'Leg curl','leg extension':'Leg extension','hack squat machine':'Machine hack squat'
}));
const normalize=s=>s.toLowerCase().replace(/[-–]/g,' ').replace(/\s+/g,' ').trim();
const tidy=s=>s.trim().replace(/^[◦•⁃]\s*/,'').trim();
const n='(\\d+(?:\\.\\d+)?)',u='(lb|lbs|pounds?|kg)?';
const prefix='(?:set\\s+)?(first|second|third|fourth|last|\\d+(?:st|nd|rd|th)?)\\s*(?:set\\s*)?';
const grouped=new RegExp('^(\\d+)\\s+sets?\\s+of\\s+(\\d+)\\s+(?:reps?\\s+)?(?:at|on|with)\\s+'+n+'\\s*'+u+'$','i');
const ordered=new RegExp('^'+prefix+'(?:of\\s+)?(\\d+)\\s*(?:reps?\\s*)?(?:at|on|with)\\s+'+n+'\\s*'+u+'$','i');
const repOnly=new RegExp('^'+prefix+':\\s*(\\d+)(?:\\s*reps?)?$','i');
const split=new RegExp('^'+prefix+':\\s*(\\d+(?:/\\d+)+)(?:\\s*reps?)?$','i');
const sides=new RegExp('^'+prefix+':\\s*R\\s*[-:]\\s*(\\d+)\\s+L\\s*[-:]\\s*(\\d+)$','i');
const loadLine=new RegExp('^weight\\s*:?\\s*'+n+'\\s*'+u+'$','i');
const bounded=(v,max)=>Number.isSafeInteger(v)&&v>=1&&v<=max;
function load(v,unit){const amount=Number(v);return Number.isFinite(amount)&&amount>=0&&amount<=10000?{amount,unit:unit?(/^kg$/i.test(unit)?'kg':'lb'):null,basis:null}:null;}
function observation(text,context){
 if(!/set/i.test(text))return null;
 let m=/^(\d+)\s+sets?\s+(?:of|for)\s+(\d+)\s*(?:reps?)?(?:\s+(?:each|per)\s+(leg|arm|side))?$/i.exec(text);
 if(m&&bounded(+m[1],100)&&bounded(+m[2],1000))return {count:+m[1],reps:+m[2],sideBasis:m[3]?'per-'+m[3].toLowerCase():null,load:context};
 m=/^(first|second|third|fourth|last|\d+(?:st|nd|rd|th)?)\s*set\s+at\s+(\d+(?:\.\d+)?)\s*(lb|lbs|pounds?|kg)?\s*:\s*(\d+)\s*(?:reps?)?$/i.exec(text);
 if(m&&bounded(+m[4],1000)&&load(m[2],m[3]))return {ordinal:m[1],count:1,reps:+m[4],load:load(m[2],m[3])};
 m=grouped.exec(text);
 if(m&&bounded(+m[1],100)&&bounded(+m[2],1000)&&load(m[3],m[4]))return {count:+m[1],reps:+m[2],load:load(m[3],m[4])};
 m=ordered.exec(text);if(m&&bounded(+m[2],1000)&&load(m[3],m[4]))return {ordinal:m[1],count:1,reps:+m[2],load:load(m[3],m[4])};
 m=repOnly.exec(text);if(m&&bounded(+m[2],1000))return {ordinal:m[1],count:1,reps:+m[2],load:context};
 m=split.exec(text);if(m){const parts=m[2].split('/').map(Number);if(parts.length<=20&&parts.every(v=>bounded(v,1000))&&parts.reduce((a,b)=>a+b,0)<=1000)return {ordinal:m[1],count:1,repSegments:parts,reps:null,load:context,flags:['segment-meaning-review']};}
 m=sides.exec(text);if(m&&bounded(+m[2],1000)&&bounded(+m[3],1000))return {ordinal:m[1],count:1,sideReps:{right:+m[2],left:+m[3]},reps:null,load:context};
 return null;
}
export function reviewHistoricalText(text,{exerciseLookup=null}={}){
 const inventory=inventoryHistoricalText(text);if(inventory.status==='HOLD')return inventory;
 const dates=new Map(inventory.candidates.map(d=>[d.line,d]));const rows=[];let dateLine=null,exerciseLine=null,context=null,contextLine=null;
 for(const src of inventory.source){
  const value=tidy(src.raw);let row={...src,kind:'unclassified',dateLine,exerciseLine,requiresReview:true};
  if(dates.has(src.line)){
   dateLine=src.line;exerciseLine=null;context=null;contextLine=null;row={...row,kind:'date-candidate',dateLine,exerciseLine:null,date:dates.get(src.line)};
  }else if(!value){row.kind='blank';}
  else{
   const head=/^([^()]+?)(?:\s*\(([^()]*)\))?:?$/.exec(value);const recognized=head&&typeof exerciseLookup==='function'?exerciseLookup(head[1]):null;
   const label=head?(aliases.get(normalize(head[1]))??recognized?.label):null;
   if(label){
    exerciseLine=src.line;context=null;contextLine=null;
    const q=head[2]?/^(\d+(?:\.\d+)?)(?:[’']?s)?\s*(lb|lbs|pounds?|kg)?$/i.exec(head[2].trim()):null;
    if(q){context=load(q[1],q[2]);if(context)contextLine=src.line;}
    row={...row,kind:'exercise-candidate',exerciseLine,label,qualifier:head[2]??null,libraryId:null,loadContext:context,catalogMatch:recognized?.match??null};
   }
   else if(/^(?:upper body(?: day| workout)?|lower body(?: day| workout)?|leg day|pool edition|home gym workout)$/i.test(value)){exerciseLine=null;context=null;contextLine=null;row.kind='session-label';row.exerciseLine=null;}
   else if(/^(?:try|stay|stick|go (?:back|up|to|for)|up to|work on|let[’']s|might need|add)\b/i.test(value)||/^\(/.test(value)){row.kind='note-candidate';}
   else if(exerciseLine!==null){
    const boxHeading=normalize(rows[exerciseLine-1]?.label??'')==='box jump';
    if(boxHeading&&/^height for each set\s*:?$/i.test(value)){row.kind='note-candidate';rows.push(row);continue;}
    const pair=boxHeading?/^(\d{1,2})\s*:\s*(\d{1,3})(?:\s+((?:difficult|hard|easy|work on|try|felt)\b.*))?$/i.exec(value):null;
    if(pair&&+pair[1]>0&&+pair[2]>0&&+pair[2]<=250){
     row.kind='box-notation-candidate';row.pair={first:+pair[1],second:+pair[2]};row.trailingNote=pair[3]??null;
     rows.push(row);continue;
    }
    const m=loadLine.exec(value),obs=boxHeading&&/^(?:set\s+)?(?:first|second|third|fourth|last|\d+(?:st|nd|rd|th)?)\s*(?:set\s*)?:\s*\d+$/i.test(value)?null:observation(value,context);
    const w=/^warm[ -]?up(?:\s+set)?\s*(?:at|:)?\s*(\d+(?:\.\d+)?)\s*(lb|lbs|pounds?|kg)?\s*:\s*(\d+)\s*(?:reps?)?$/i.exec(value);
    if(w&&load(w[1],w[2])&&bounded(+w[3],1000)){
     row.kind='warmup-candidate';row.observation={count:1,reps:+w[3],load:load(w[1],w[2]),provenance:'imported-unverified'};
    }else
    if(m&&load(m[1],m[2])){context=load(m[1],m[2]);contextLine=src.line;row.kind='load-context-candidate';row.load=context;}
    else if(obs){row.kind='set-candidate';row.observation={...obs,provenance:'imported-unverified',loadContextLine:obs.load&&obs.load===context?contextLine:null};}
    else { // An unknown line can change exercise or load context; fail closed for subsequent associations.
     exerciseLine=null;context=null;contextLine=null;row.exerciseLine=null;
    }
   }
  }
  rows.push(row);
 }
 return {...inventory,rows,requiresReview:true};
}
