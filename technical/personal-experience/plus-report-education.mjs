// Shared descriptive metric education for Plus, NOT individualized coaching.
// All user-specific statements are derived from the existing report tables.
// No goals, normative grades, diagnoses, prescriptions or invented data.
const finite=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
const fmt=v=>finite(v)?String(Math.round(v*10000)/10000):"Not available";
const section=(definition,why,limit)=>Object.freeze({definition,why,limit});
export const SECTION_GUIDE=Object.freeze({
 "Training summary":section("A count of the workouts and individual work items you recorded during this period.","Use these counts to compare how much work you recorded over time.","Finishing a workout does not tell you how hard you worked, whether you followed your plan, or how effective it was."),
 "Activity calendar":section("Each calendar day with recorded training or food entries.","See how you spaced your recorded activities throughout the period.","A blank day means nothing was recorded. It does not necessarily mean you rested or missed a workout."),
 "Programs":section("Recorded completed, partial and active attempts grouped by saved program.","Shows where recorded training time and attention are concentrated.","Attempt counts do not measure scheduled-session adherence."),
 "Exercise breakdown":section("Recorded legacy sets and repetitions by exercise or source movement.","Shows which exercises have the most recorded exposure.","Unresolved movements are separate; typed work is counted elsewhere."),
 "Resistance volume":section("Resistance volume is recorded weight multiplied by repetitions, kept separate by exercise, unit and how weight was recorded.","Use it to compare your recorded resistance work when weight is recorded the same way.","It does not measure mechanical work, calories burned or muscle growth (hypertrophy). Do not add volumes with different loading conventions."),
 "Strength comparison":section("Your heaviest recorded weight for the same exercise and number of reps, using the same unit and loading convention.","See whether you lifted more or less weight for the same number of repetitions.","This does not directly measure your maximum strength or explain why your performance changed."),
 "Strength history":section("Recorded daily best loads in each available source series.","Repeated comparable observations show the pattern behind a period best.","Missing dates mean no comparable record. Keep different exercises and test methods separate."),
 "Muscle coverage":section("Recorded sets linked to primary and secondary muscle groups in the exercise library.","See which muscle groups your recorded exercises work.","One set may count toward several muscles. These counts do not measure muscle activation or muscle growth."),
 "Movement patterns":section("Matched legacy sets grouped by the catalog movement-pattern label.","Describes the mix of recorded movement patterns.","Unmatched and typed work are excluded; no prescribed ideal distribution."),
 "Measured work":section("Recorded typed work quantities, with their original measure and unit.","Preserves the specific athletic or conditioning observations you entered.","A quantity is not a comparable test unless its protocol and units are verified."),
 "Athletic results":section("Best recorded result within a comparable source protocol group.","Sprint times and jump heights help document measured performance in that protocol.","No comparison across protocols, distances, units or unknown test conditions."),
 "Nutrition overview":section("Food logging counts and nutrient averages on marked-done days with known values.","Shows what was recorded and how much evidence supports each average.","Not a judgment of nutritional adequacy or evidence that every food was logged."),
 "Nutrition daily":section("Known daily logged nutrient totals and diary completion status.","Day-level totals show the recorded pattern behind period averages.","Partial, hidden or missing totals remain unavailable, not zero."),
 "Habit observations":section("Recorded done, skipped and not-recorded habit events.","Helps you see what habit activity was actually logged.","Not a recovery score, diagnosis or proof of compliance."),
 "Data coverage":section("Source availability and exercise identity resolution counts.","Shows which parts of the report have enough supporting information to interpret.","Unavailable data and omitted sections are not zero or evidence of poor performance.")
});
const definitions={
 "Completed":["Fully completed recorded workout attempts","Shows how often you finished a recorded workout without a skipped item."],
 "Completed with skips":["Completed attempts that contain skipped work","Separates completed sessions with modifications from fully completed sessions."],
 "Active attempts":["Recorded attempts that remain active","Shows unfinished recorded sessions; not a missed session count."],
 "Days with recorded work":["Distinct local calendar days with recorded work","Describes recording frequency and spacing, not compliance with a plan."],
 "Legacy recorded sets":["Number of recorded legacy exercise sets","Describes resistance work exposure, not set quality or effort."],
 "Typed completed work items":["Completed items using structured work measurements","Captures recorded work outside the legacy set count."],
 "Skipped work items":["Recorded items explicitly marked skipped","Shows modifications; the reason or appropriateness is not inferred."],
 "Unmeasured typed work":["Recorded typed work without eligible measured results","Shows where measurement evidence is limited."],
 "Days with food logged":["Distinct days with at least one recorded food entry","Helps distinguish food recording coverage from intake itself."],
 "Logged days marked done":["Logged diary days explicitly marked done","Shows which logged days the member marked finished, not verified completeness."],
 "Recorded food entries":["Count of food diary entries","Describes logging activity, not meal frequency or diet quality."]
};
const nutrientWhy={"Energy (kcal)":"Energy is the recorded energy content of food and drink.","Protein (g)":"Protein provides amino acids used in tissue maintenance and adaptation.","Carbohydrate (g)":"Carbohydrate provides energy for activity.","Fat (g)":"Dietary fat provides energy and supports normal physiological functions.","Fiber (g)":"Fiber is a dietary component relevant to digestive health.","Sodium (mg)":"Sodium is an electrolyte involved in fluid balance and nerve and muscle function."};
function pair(label,a,b,definition,why,{unit="",coverage=null}={}){
 const suffix=unit?" "+unit:"";
 const interpretation=!finite(a)?"Your current value is unavailable.":!finite(b)?"Your recorded value is "+fmt(a)+suffix+". A prior comparable value is unavailable.": "Your recorded value is "+fmt(a)+suffix+" versus "+fmt(b)+suffix+" previously. "+(a===b?"No change in the recorded value.": "The recorded value was "+fmt(Math.abs(a-b))+suffix+(a>b?" higher.":" lower."));
 return {label,definition,why,interpretation,current:finite(a)?a:null,previous:finite(b)?b:null,unit,coverage,chart:finite(a)&&finite(b)?{kind:"pair",values:[a,b],unit}:null};
}
function tableOf(report,name){return report.tables.find(t=>t.name===name);}
export function buildReportEducation(report){
 if(report?.status!=="ready"||report.version!=="comprehensive-performance-v1"||!Array.isArray(report.tables))throw Error("Validated comprehensive report required");
 const sections=report.tables.map(t=>{
  const guide=SECTION_GUIDE[t.name]??report.imported?.education.find(g=>g.name===t.name);if(!guide)throw Error("Missing report section definition");
  const metrics=[];
  if(t.name==="Training summary"||t.name==="Nutrition overview"){
   for(const [label,a,b] of t.rows){
    const d=definitions[label];
    if(d){metrics.push(pair(label,a,b,...d));continue;}
    const nutrient=Object.keys(nutrientWhy).find(k=>label===k+" average on known marked-done days");
    if(nutrient){
     const known=t.rows.find(r=>r[0]===nutrient+" known marked-done days");
     const coverage="Known marked-done days: "+fmt(known?.[1])+" current / "+fmt(known?.[2])+" prior.";
     // No comparative bars when either period lacks verified known days.
     const m=pair(nutrient+" daily average",finite(known?.[1])&&known[1]>0?a:null,finite(known?.[2])&&known[2]>0?b:null,"Mean recorded total on marked-done days with a known value.",nutrientWhy[nutrient],{unit:nutrient.slice(nutrient.lastIndexOf("(")+1,-1),coverage});
     metrics.push(m);
    }
   }
  }else if(t.name==="Strength comparison"){
   for(const r of t.rows){const [name,reps,unit,basis,side,current,prior]=r;
    if(!finite(reps)||reps<1||!finite(current)||!finite(prior)||!["lb","kg"].includes(unit))continue;
    metrics.push(pair(name+" / "+reps+" reps",current,prior,"Best recorded load for "+reps+" repetitions, "+basis+", "+side+".","Compares equivalent recorded sets rather than estimating maximum strength.",{unit,coverage:"Same catalog exercise and loading convention; current "+r[8]+", prior "+r[9]+"."}));
   }
  }else if(t.name==="Athletic results"){
   for(const r of t.rows){const [type,name,program,distance,distanceUnit,best,unit,date,n]=r;
    if(!finite(best)||!finite(n)||n<1)continue;
    metrics.push({label:name+" / "+type,definition:type==="Sprint"?"Best recorded time over "+distance+" "+distanceUnit+" in the source protocol group.":"Best recorded height in the source protocol group.",why:type==="Sprint"?"Time documents speed performance when distance and test conditions match.":"Height documents recorded jumping performance in the same test conditions.",interpretation:"Your best recorded result was "+fmt(best)+" "+unit+" on "+date+".",current:best,previous:null,unit,coverage:program+"; "+n+" eligible observations in this group. No prior protocol-matched comparison is supplied.",chart:null});
   }
  }
  // Each available domain receives a plain-language factual summary. Only
  // comparable source rows above may yield numeric trend statements.
  let interpretation=t.rows.length?"Your report includes "+t.rows.length+" recorded or projected rows for this section.":t.empty;
  if(t.name==="Activity calendar"){
   const known=t.rows.filter(r=>r[1]==="Yes"||r[1]==="No record");
   const logged=t.rows.filter(r=>finite(r[2]));
   interpretation=(known.length?"Training was recorded on "+known.filter(r=>r[1]==="Yes").length+" of "+known.length+" calendar days with known training status.":"Training calendar status is unavailable.")+" "+(logged.length?"Food entries appear on "+logged.filter(r=>r[2]>0).length+" of "+logged.length+" days with known diary status.":"Diary calendar status is unavailable.");
  }
  return {name:t.name,...guide,interpretation,metrics};
 });
 return {version:"descriptive-metric-education-v1",sections,coach:{heading:"Professional coach analysis",description:"A separate review with a coach can help you understand your results in context, discuss technique, and identify changes that may be appropriate for your goals.",status:"Not included in this automated report. No coach has reviewed these results.",fields:["Coach observations and context","Individual priorities and recommendations","Follow-up measures"]}};
}

// Optional imported sections have a separate, ordered schema. The original
// fifteen sections and their native metrics remain independently required.
const importedNames=["Imported history summary","Imported activity calendar","Imported exercise breakdown","Imported resistance work","Imported comparable load history","Imported logged heights","Imported source coverage"];
export function validSections(report){
 const names=report.tables?.map(t=>t.name);
 if(!names||new Set(names).size!==names.length||!Object.keys(SECTION_GUIDE).every(n=>names.slice(0,15).includes(n)))return false;
 if(!report.imported)return names.length===15;
 const {revision,education,start,end}=report.imported;
 return Number.isSafeInteger(revision)&&revision>0&&start===report.period.start&&end===report.period.end&&
  names.length===22&&education.length===7&&importedNames.every((name,i)=>names[15+i]===name&&education[i]?.name===name&&
    ["definition","why","limit"].every(k=>typeof education[i][k]==="string"&&education[i][k].length));
}
