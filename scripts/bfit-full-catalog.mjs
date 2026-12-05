// Source-derived closed staging; no private identifiers or provider writes.
const LEGACY={
  "mobility": [
    "mobility_goal",
    "mobility_task",
    "mobility_side",
    "mobility_ability",
    "mobility_priority",
    "mobility_current",
    "mobility_setup",
    "mobility_frequency_preference",
    "mobility_familiarity"
  ],
  "conditioning": [
    "cond_goal",
    "cond_mode",
    "cond_baseline",
    "cond_week",
    "cond_hard"
  ],
  "weekend_warrior": [
    "ww_priority",
    "ww_access",
    "ww_disrupted",
    "ww_familiar",
    "ww_cardio"
  ],
  "glutes": [
    "gl_goal",
    "gl_current",
    "gl_patterns",
    "gl_access",
    "gl_other"
  ]
};
const PROPOSED={
  "foundation": [
    "Which familiar strength exercises do you know?",
    "How often do you currently strength train?",
    "What makes a routine realistic?"
  ],
  "return-to-fitness": [
    "What was your usual routine before the break?",
    "How long have you been away?",
    "What familiar activities are you comfortably doing now?"
  ],
  "active-after-50": [
    "Which everyday tasks matter most?",
    "What familiar activities do you do comfortably?",
    "What stable support and standing, seated or floor options are available?"
  ],
  "strength": [
    "Which familiar lifts are priorities?",
    "Describe recent working sets, reps, loads and effort if known.",
    "What is your lifting experience?"
  ],
  "physique": [
    "Which muscle groups are priorities?",
    "Describe current weekly sets, reps and effort for those areas.",
    "Which familiar exercise variations work for you?"
  ],
  "endurance": [
    "Which familiar aerobic activity matters?",
    "Describe comfortable recent duration and effort.",
    "How many aerobic days and minutes do you usually do?"
  ],
  "speed": [
    "Which running or sprint task matters?",
    "Describe familiar recent sprint distances, reps, rest and effort.",
    "What surface and space to slow down are available?"
  ],
  "jump": [
    "Which jump task matters?",
    "Describe familiar jump and landing experience and workload.",
    "What surface and space are available?"
  ],
  "agility": [
    "Which stopping, turning or reaction tasks matter?",
    "Describe familiar braking and direction changes.",
    "What space, surface and optional partner or cues are available?"
  ],
  "athleticism": [
    "Rank the athletic qualities you want to develop.",
    "Describe existing speed, jump, lifting and conditioning work.",
    "What practices and games fill your week?"
  ],
  "power": [
    "Which familiar explosive task matters?",
    "What strength and explosive exercises do you know?",
    "Describe recent workload and effort."
  ],
  "hybrid-athlete": [
    "Rank strength and endurance priorities.",
    "Describe current lifting days and workload.",
    "Describe aerobic days, activities, minutes and effort."
  ],
  "horizontal-jumps": [
    "Long jump, triple jump or both?",
    "Describe familiar approach, takeoff, jump and sprint workload.",
    "What facility, technical coach and meet calendar are available?"
  ],
  "vertical-jump-performance": [
    "Which established vertical jump task matters?",
    "Describe weekly jump workload and familiar strength training.",
    "What sport practices and competitions are scheduled?"
  ],
  "short-sprints": [
    "100m, 200m or both?",
    "Describe recent familiar track distances, repetitions and recovery.",
    "What facility, slowing-down space and meet calendar are available?"
  ],
  "400m": [
    "Describe recent sprint and event-specific work.",
    "What interval distances, recovery and effort are familiar?",
    "What track access and meet schedule do you have?"
  ],
  "800m": [
    "Describe recent aerobic, speed and event-specific work.",
    "What is your usual weekly running volume and frequency?",
    "What track access and meet schedule do you have?"
  ],
  "high-jump": [
    "Describe familiar approach and jump experience.",
    "What recent approach and jump workload do you have?",
    "What facility, technical coach and meet calendar are available?"
  ],
  "distance-running": [
    "Which distance and event date are you preparing for?",
    "What is your current weekly running time or distance?",
    "Describe a familiar longer run, effort and running surfaces."
  ],
  "football": [
    "Which position and role do you play?",
    "What practices, games and contact/running workload are scheduled?",
    "What facilities and team strength work are available?"
  ],
  "basketball": [
    "Which position and role do you play?",
    "What practices, games and jump/court workload are scheduled?",
    "What team strength work do you already do?"
  ],
  "soccer": [
    "Which position and role do you play?",
    "What practices, matches and running/direction-change workload are scheduled?",
    "What team strength work do you already do?"
  ],
  "volleyball": [
    "Which position and role do you play?",
    "What practices, matches and jump workload are scheduled?",
    "What team strength work do you already do?"
  ],
  "wrestling": [
    "Which wrestling style and role do you train for?",
    "What mat practices and competitions are scheduled?",
    "Describe familiar strength and conditioning and recovery constraints."
  ]
};
const COMMON=["program_key","order_reference","order_contact","goal_text.primary","existing_training","calendar","equipment","safety.followup"];
function makeRegistry(program,video,legacy,proposed,common){
 if(program.state!=="closed"||video.purchaseEnabled!==false||video.stripe.liveActivation!==false)throw Error("Closed staging only");
 const entries=program.groups.flatMap(g=>g.items.map(x=>{
 const pilot=x.state==="launch-candidate";
 if(pilot!==Boolean(legacy[x.id])||pilot!==Boolean(x.serviceId)||(!pilot&&!proposed[x.id]))throw Error("Route or scope mismatch "+x.id);
 return {key:x.id,name:x.name,kind:"program",family:g.slug,cents:g.priceCents,billing:"one_time",weeks:g.weeks,serviceId:x.serviceId??null,scopeState:x.state,screenFamily:"program-screen",intakeFamily:"program-intake",requiredFields:[...common,...(legacy[x.id]||proposed[x.id].map((_,i)=>"draft_"+x.id.replaceAll("-","_")+"_"+(i+1)))],proposedQuestions:proposed[x.id]||[],template:x.id==="mobility"?"mobility-v0.2":x.id==="conditioning"?"conditioning-v0.1":x.id==="weekend_warrior"?"weekend-warrior-v0.1":g.weeks+"-week-master",detail:"#"+x.id,purchaseEnabled:false,providerWriteAllowed:false};
 }));
 if(entries.length!==28||entries.filter(e=>e.scopeState==="launch-candidate").length!==4||Object.keys(proposed).length!==24)throw Error("Unexpected program catalog");
 for(const [key,name,cents,serviceId] of [["coaching_premium","Premium Individual Coaching",19900,"S10"],["coaching_elite","Elite Individual Coaching",49900,"S11"]])entries.push({key,name,kind:"coaching",family:"coaching",cents,billing:"month",weeks:null,serviceId,scopeState:"inquiry-only",screenFamily:"coaching-inquiry",intakeFamily:"coaching-onboarding",requiredFields:["service_key","contact_verified","goal","existing_training","calendar","equipment","safety_review","terms_review"],detail:"#coaching-options",purchaseEnabled:false,providerWriteAllowed:false});
 for(const family of video.families)for(const pack of family.prices)entries.push({key:pack.sku,name:family.name+" — "+pack.credits+(pack.credits===1?" review":" reviews"),kind:"video",family:family.id,cents:pack.cents,billing:"one_time",weeks:null,credits:pack.credits,serviceId:null,scopeState:"scope-review",screenFamily:"video-suitability",intakeFamily:"private-video-submission",requiredFields:["service_key","order_reference","contact_verified","movement","review_goal","familiar_movement","private_submission_consent","safety_review"],maxAngles:family.maxAngles,clipSeconds:video.clipSeconds,detail:"#review-"+family.id,purchaseEnabled:false,providerWriteAllowed:false});
 if(entries.length!==36||new Set(entries.map(x=>x.key)).size!==36||entries.some(x=>!Number.isSafeInteger(x.cents)||x.cents<=0||x.purchaseEnabled||x.providerWriteAllowed))throw Error("Invalid registry");
 return {schema:"bfit-closed-offerings-v1",programVersion:program.version,videoVersion:video.version,currency:"usd",productionEnabled:false,entries};
}
export function fullCatalog(p,v){return makeRegistry(p,v,LEGACY,PROPOSED,COMMON);}
export function reconcileCatalog(registry,products,prices,complete,environment){
 if(complete!==true||environment!=="sandbox"||!Array.isArray(products)||!Array.isArray(prices)||products.some(x=>x.livemode!==false)||prices.some(x=>x.livemode!==false))throw Error("Complete Sandbox snapshots required");
 return registry.entries.map(e=>{
  const base={key:e.key,cents:e.cents,billing:e.billing,writeAllowed:false},m=products.filter(x=>x.name===e.name);
  if(!m.length)return {...base,state:"MISSING_PRODUCT_REVIEW_TAX_SCOPE"};
  if(m.length!==1||m[0].active!==true)return {...base,state:"HOLD_DUPLICATE_INACTIVE_PRODUCT"};
  const x=m[0],same=prices.filter(q=>q.product===x.id&&q.active===true&&q.currency==="usd"&&q.unit_amount===e.cents&&(e.billing==="month"?q.type==="recurring"&&q.recurring?.interval==="month"&&q.recurring?.interval_count===1:q.type==="one_time"));
  if(same.length!==1)return {...base,state:"HOLD_PRICE_MISMATCH_DUPLICATE"};
  if(x.default_price!==same[0].id)return {...base,state:"HOLD_DEFAULT_PRICE"};
  return {...base,state:"EXACT_MATCH_REVIEW_MAPPING",productId:x.id,priceId:same[0].id};
 });
}
