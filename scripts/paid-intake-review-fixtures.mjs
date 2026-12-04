// Offline synthetic intake contract fixture only, not a production parser, prescription or payment gate.
// Read the exact staged draft form field definitions so form/fixture drift is visible.
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../docs/paid-catalog-preview/build-draft-forms.gs',import.meta.url),'utf8');
const match=source.match(/const BFitForms = ([\s\S]*?);\nfunction buildBFitDraftForms/);
if(!match)throw Error('Missing form definitions');
const fields=JSON.parse(match[1]);
const common=["goal_text.primary","goal_text.success","priority","experience","existing_training","calendar","equipment","recent_recovery"];
function reviewFixture(raw,fields,common){
 const result=(state,issues=[])=>({state,issues,mayPrescribe:false,mayInvitePayment:false,secondaryUseAllowed:false});
 if(!raw||!fields.some(p=>p.key===raw.product))return result("clarify",["product"]);
 const safety=raw.safety||{};
 if(["Yes","Unsure"].includes(safety.urgent))return result("urgent_guidance");
 if(["Yes","Unsure"].includes(safety.pain_or_uncertainty)||["Yes","Unsure"].includes(safety.restrictions)||["Yes","Unsure"].includes(safety.followup))return result("hold_healthcare");
 if(raw.age_eligibility==="No")return result("ineligible_adult_pilot");
 if(["No","Unsure"].includes(raw.us_eligibility))return result("ineligible_us_pilot");
 if(raw.us_eligibility!=="Yes")return result("clarify_eligibility");
 if(safety.urgent!=="No"||raw.age_eligibility!=="Yes"||safety.pain_or_uncertainty!=="No"||safety.restrictions!=="No"||safety.followup!=="No")return result("clarify_safety");
 const answers=raw.answers||{};
 const p=fields.find(x=>x.key===raw.product);
 const meaningful=v=>typeof v==="string"&&v.trim().length>0;
 const whole=answers.mobility_goal==="Whole body";
 const skip=new Set(raw.product==="mobility"&&whole?["mobility_task","mobility_side","mobility_ability"]:[]);
 const missing=common.filter(k=>!meaningful(answers[k]));
 for(const [id,title,options,required] of p.fields){
  if(skip.has(id)){if(meaningful(answers[id]))missing.push("stale:"+id);continue;}
  if(required&&!meaningful(answers[id]))missing.push(id);
  else if(meaningful(answers[id])&&options&&!options.includes(answers[id]))missing.push("invalid:"+id);
 }
 if(!["None","Occasional","Regular","Competitive training","Unsure"].includes(answers.experience))missing.push("invalid:experience");
 if(answers.experience==="Competitive training"&&!meaningful(answers.phase))missing.push("phase");
 for(const other of fields.filter(x=>x.key!==raw.product))for(const [id] of other.fields)if(meaningful(answers[id]))missing.push("other_branch:"+id);
 if(missing.length)return result("clarify",missing);
 if(raw.coachFit==="no_added_value")return result("close_free_alternative");
 if(raw.coachFit==="not_suitable")return result("hold_coach_review");
 return result("human_review_required");
}
function testReview(fields,common,review){
 let n=0;
 function check(v,msg){if(!v)throw Error(msg);n++}
 for(const p of fields){
  const a=Object.fromEntries(common.map(k=>[k,"Fictional answer; coach clarification may be needed"]));a.experience="Regular";
  for(const [id,title,options,required] of p.fields)if(required)a[id]=options?options[0]:"Fictional answer";
  if(p.key==="mobility"){delete a.mobility_task;delete a.mobility_side;delete a.mobility_ability;}
  const b={product:p.key,age_eligibility:"Yes",us_eligibility:"Yes",safety:{urgent:"No",pain_or_uncertainty:"No",restrictions:"No",followup:"No"},answers:a};
  const call=patch=>review({...b,...patch},fields,common);
  const good=call({});
  check(good.state==="human_review_required"&&!good.mayPrescribe&&!good.mayInvitePayment,p.key+" manual");
  check(call({safety:{urgent:"Yes"}}).state==="urgent_guidance",p.key+" urgent");
  check(call({safety:{...b.safety,urgent:"Unsure"}}).state==="urgent_guidance",p.key+" urgent uncertain");
  check(call({safety:{...b.safety,pain_or_uncertainty:"Yes"}}).state==="hold_healthcare",p.key+" pain");
  check(call({safety:{...b.safety,restrictions:"Unsure"}}).state==="hold_healthcare",p.key+" restrictions");
  check(call({safety:{...b.safety,followup:"Yes"}}).state==="hold_healthcare",p.key+" recheck");
  check(call({age_eligibility:"No"}).state==="ineligible_adult_pilot",p.key+" age");
  check(call({us_eligibility:"No"}).state==="ineligible_us_pilot",p.key+" non-US");
  check(call({us_eligibility:"Unsure"}).state==="ineligible_us_pilot",p.key+" US unsure");
  check(call({us_eligibility:undefined}).state==="clarify_eligibility",p.key+" US missing");
  check(call({safety:{...b.safety,followup:undefined}}).state==="clarify_safety",p.key+" missing safety");
  check(call({answers:{...a,calendar:" "}}).state==="clarify",p.key+" missing schedule");
  check(call({answers:{...a,experience:"Competitive training",phase:""}}).state==="clarify",p.key+" missing phase");
  check(call({coachFit:"no_added_value"}).state==="close_free_alternative",p.key+" no value");
  check(call({secondary_use_permission:false}).state==="human_review_required"&&!call({secondary_use_permission:false}).secondaryUseAllowed,p.key+" no consent");
  check(call({answers:{...a,[fields.find(x=>x.key!==p.key).fields[0][0]]:"stale"}}).state==="clarify",p.key+" other branch");
  if(p.key==="mobility"){
    check(call({answers:{...a,mobility_task:"stale"}}).state==="clarify","whole-body stale");
    check(call({answers:{...a,mobility_goal:"Overhead reach"}}).state==="clarify","target missing");
    check(call({answers:{...a,mobility_goal:"Overhead reach",mobility_task:"Reach shelf",mobility_side:"Both",mobility_ability:"Familiar movement"}}).state==="human_review_required","target complete");
  }
 }
 return n;
}
console.log(testReview(fields,common,reviewFixture)+' synthetic manual intake checks passed');
