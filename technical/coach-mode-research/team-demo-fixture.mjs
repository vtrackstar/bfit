// Shared synthetic team fixture; not real athlete data.
const tenant='fixture-org',session='fixture-session',date='2027-02-01',a='fixture-a',b='fixture-b',head='fixture-head',assistant='fixture-assistant';
const groupAssistant='fixture-group-coach';
const block=(id,label,resource=null)=>({id,label,resource});
const plan={tenant,session,date,mode:'practice',resources:[{id:'fixture-gym',label:'Weight room',capacity:1}],groups:[{id:'fixture-throws',label:'Throws',athletes:[a],blocks:[block('fixture-t-weights','Weights','fixture-gym'),block('fixture-t-skill','Throws')]},{id:'fixture-runs',label:'Runners',athletes:[b],blocks:[block('fixture-r-track','Track'),block('fixture-r-weights','Weights','fixture-gym')]}],shared:[block('fixture-core','Core'),block('fixture-mobility','Mobility')]};
const slot={id:'fixture-slot',athlete:a,assignment:'fixture-throw-plan',block:'fixture-throw',attempt:1,event:'fixture-shot',kind:'throw',metric:'distance',unit:'m',implement:{type:'fixture-shot',mass:12,unit:'lb'},drill:'Full throw',protocol:'fixture-tape'};
const definition={tenant,id:session,date,athletes:[a,b],streams:[{id:'fixture-field',kind:'field',definition:{tenant,session,id:'fixture-field',slots:[slot]}},{id:'fixture-queue',kind:'queue',definition:{tenant,session,station:'fixture-queue',slots:[{id:slot.id,athlete:a,assignment:slot.assignment,block:slot.block,attempt:1}]}},{id:'fixture-heat',kind:'heat',definition:{tenant,session,id:'fixture-heat',mode:'shared',unit:'m',checkpoints:[{id:'fixture-split',distance:200},{id:'fixture-finish',distance:350}],trials:[{id:'fixture-trial',athlete:b,assignment:'fixture-run-plan',block:'fixture-speed',repetition:1}]}}]};
const binding=[{stream:'fixture-field',block:'fixture-t-skill'},{stream:'fixture-queue',block:'fixture-t-skill'},{stream:'fixture-heat',block:'fixture-r-track'}];
const grant=athlete=>({athlete,actions:['practice-record','practice-review','attendance'],from:date,through:null});
const hc={tenant,actor:head,asOf:date,active:true,grants:[grant(a),grant(b)]},ac={tenant,actor:assistant,asOf:date,active:true,grants:[grant(a)],stationStreams:['fixture-field','fixture-queue']},groupRoster=plan.groups.find(g=>g.id==='fixture-throws').athletes,gc={tenant,actor:groupAssistant,asOf:date,active:true,groupOnly:true,grants:groupRoster.map(athlete=>({...grant(athlete),actions:['practice-review','attendance']}))};
const hf={tenant,session,actor:head,role:'head',groups:[],active:true,asOf:date,from:date,through:null},af={...hf,actor:groupAssistant,role:'group',groups:['fixture-throws']};
const team={plan,bindings:binding,contexts:[hf,af]};
export {tenant,session,date,a,b,head,assistant,groupAssistant,plan,slot,definition,binding,hc,ac,gc,hf,af,team};
export const runnerContext={...hc,actor:'fixture-runner-timer',grants:[grant(b)],stationStreams:['fixture-heat']};
export const teamDemoFixture={tenant,session,actor:assistant,field:'fixture-field',queue:'fixture-queue',slots:[slot],definition,head:hc,station:ac,groupCoach:gc,team};

// Separate larger fixture so existing two-athlete team tests stay unchanged.
const extraRunners=['fixture-c','fixture-d'];
const multiDefinition={...definition,athletes:[...definition.athletes,...extraRunners],streams:definition.streams.map(s=>s.kind!=='heat'?s:{...s,definition:{...s.definition,trials:[...s.definition.trials,...extraRunners.map((athlete,i)=>({id:'fixture-trial-'+(i+2),athlete,assignment:'fixture-run-plan-'+(i+2),block:'fixture-speed',repetition:1}))]}})};
const multiPlan={...plan,groups:plan.groups.map(g=>g.id==='fixture-runs'?{...g,athletes:[...g.athletes,...extraRunners]}:g)};
export const multiRunnerFixture={...teamDemoFixture,definition:multiDefinition,head:{...hc,grants:[...hc.grants,...extraRunners.map(grant)]},team:{...team,plan:multiPlan},runner:{...runnerContext,grants:[...runnerContext.grants,...extraRunners.map(grant)]}};
