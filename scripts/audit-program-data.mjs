// Validate BFit Athleticism prescriptions without changing workouts.
// Run: node scripts/audit-program-data.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync('guides/athleticism/index.html','utf8');
const match = html.match(/<script\s+id="program-data"\s+type="application\/json">([\s\S]*?)<\/script>/);
assert.ok(match, 'Athleticism program-data JSON must be present');
const data = JSON.parse(match[1]);
const programs = ['sprint','field','jump','multi'];
const loads = ['contacts','pogo','running','brakes','cuts','react','strength','iso','aerobic','throws','lifting_sets','isometric_sets'];
const problems = [];
if (JSON.stringify(data.editorial||{}).includes('Individual Coaching')) problems.push('Outdated legacy coaching names in program metadata');
if (JSON.stringify(data.editorial?.coachingPlans||[]) !== JSON.stringify(['Premium','Elite'])) problems.push('Coaching metadata should name Premium and Elite');
const flag = (s) => problems.push(s);
let weeksChecked = 0, rowsChecked = 0;
assert.equal(data.summary.length, 32, 'Four programs x two schedules x four weeks');
for (const p of programs) {
  for (const days of ['3','4']) {
    const rows = data.programs[p]?.schedules?.[days];
    if (!Array.isArray(rows)) { flag(p+'/'+days+': missing schedule'); continue; }
    for (const r of rows) {
      rowsChecked++;
      if (![1,2,3,4].includes(r.week)) flag(p+'/'+days+': invalid week '+r.week);
      for (const k of loads) {
        if (!Number.isFinite(r.load?.[k]) || r.load[k] < 0)
          flag(p+'/'+days+' W'+r.week+' '+r.exercise+': invalid '+k);
      }
      if (r.load?.iso !== r.load?.isometric_sets)
        flag(p+'/'+days+' W'+r.week+' '+r.exercise+': iso alias differs from isometric_sets');
      if (r.load?.strength !== r.load?.lifting_sets + r.load?.isometric_sets)
        flag(p+'/'+days+' W'+r.week+' '+r.exercise+': strength differs from lifting + isometric');
      if (r.load?.contacts < r.load?.pogo)
        flag(p+'/'+days+' W'+r.week+' '+r.exercise+': pogo exceeds jump contacts');
    }
    for (let week=1;week<=4;week++) {
      weeksChecked++;
      const wrows = rows.filter(r=>r.week===week);
      const sums = data.summary.filter(s=>s.program===p && String(s.days)===days && s.week===week);
      if(sums.length!==1){flag(p+'/'+days+' W'+week+': missing or duplicate summary');continue;}
      const summary=sums[0];
      const sessions=new Set(wrows.map(r=>r.day)).size;
      if(wrows.length!==summary.rows) flag(p+'/'+days+' W'+week+': row count mismatch');
      if(sessions!==Number(days)||sessions!==summary.sessions)
        flag(p+'/'+days+' W'+week+': session count mismatch');
      for(const k of loads){
        const computed=wrows.reduce((n,r)=>n+(r.load?.[k]||0),0);
        if(Math.abs(computed-summary[k])>1e-8)
          flag(p+'/'+days+' W'+week+': '+k+' totals '+computed+' != '+summary[k]);
      }
    }
  }
}
// Independent check of the Starter adjustments against the published contact targets.
// Count warm-up pogos, and keep cuts / brakes out of plyometric jump contacts.
const expectedStarter=[65,77,74,52];
for(const days of ['3','4']) {
  const rows=data.programs.jump.schedules[days];
  for(let week=1;week<=4;week++){
    const cfg=data.jumpStarter[String(week)];
    let contacts=0;
    for(const row of rows.filter(r=>r.week===week)) {
      const e=row.exercise,day=row.day;
      if(['Friday','Saturday'].includes(day)&&e==='Lateral Bound')continue;
      if(['Wednesday','Thursday'].includes(day)&&e==='Standing Broad Jump'&&cfg.omit.includes('Wednesday|Standing Broad Jump'))continue;
      let n=row.load.contacts;
      if(e==='Two-Foot Pogos'&&cfg.pogoReductionPerDay>0)n=Math.max(0,n-cfg.pogoReductionPerDay);
      if(week===3&&cfg.reduceOneSet?.includes(e))n-=e==='One-Foot Short-Approach Jump'?4:2;
      contacts+=n;
    }
    if(contacts!==expectedStarter[week-1])
      flag('Jump Starter '+days+' days W'+week+' expected '+expectedStarter[week-1]+' contacts, got '+contacts);
  }
}
if(!html.includes('contacts:getStarterCount(i,d)'))
  flag('Starter chart should use calculated contacts, not fixed counts');
// Exercise-card display must respect the intended effort modality and set structure.
// Evaluate the actual pure display functions from the guide; stubs stand in for HTML helpers.
const effortSource=html.match(/function effortText\(r\)\{[\s\S]*?\n\}/)?.[0];
const cardSource=html.match(/function cardTags\(r\)\{[^\n]+\}/)?.[0];
assert.ok(effortSource && cardSource, 'Exercise-card display functions must be present');
const effortText=Function(effortSource+'\nreturn effortText;')();
const cardTags=Function('effortText','recoveryLabel','clean','termBtn','fmt',cardSource+'\nreturn cardTags;')(effortText,()=>'',String,String,String);
let holdsChecked=0, straightChecked=0, pairsChecked=0, liftsChecked=0;
for (const p of programs) for (const days of ['3','4']) for (const row of data.programs[p].schedules[days]) {
 const effort=effortText(row), tags=cardTags(row);
 if ((row.load?.isometric_sets||0)>0 && /RPE/i.test(row.effort)) {
  holdsChecked++;
  if (/reps left|repetitions left/i.test(effort) || !/position steady/i.test(effort)) flag(row.exercise+': hold must use position/effort language');
 }
 if ((row.load?.lifting_sets||0)>0 && !row.load?.isometric_sets && /RPE\s*~?\s*\d/i.test(row.effort)) {
  liftsChecked++;
  if (!/clean reps left/i.test(effort)) flag(row.exercise+': familiar lifting effort estimate missing');
 }
 if (/^straight set\b/i.test(row.pair)) {
  straightChecked++;
  if (!tags.includes('Complete separately') || tags.includes('Paired sets')) flag(row.exercise+': straight set mislabeled');
 } else if (row.pair) {
  pairsChecked++;
  if (!tags.includes('Paired sets')) flag(row.exercise+': paired-set label missing');
 }
}
assert.ok(holdsChecked && liftsChecked && straightChecked && pairsChecked, 'Exercise-card checks must exercise real data');
assert.ok(effortText({effort:'RPE 6–7',load:{lifting_sets:1}}).includes('3–4 clean reps left'), 'RIR range ascending');
assert.ok(effortText({effort:'RPE 7',load:{lifting_sets:1}}).includes('3 clean reps left'), 'Single RIR estimate');
assert.ok(!/reps left/i.test(effortText({effort:'RPE 7',load:{running:20}})), 'Running effort is not RIR');
assert.ok(!/reps left/i.test(effortText({effort:'RPE 7',load:{contacts:10}})), 'Jump effort is not RIR');
console.log('Exercise cards checked: '+holdsChecked+' hold, '+liftsChecked+' lifting, '+straightChecked+' straight, '+pairsChecked+' paired rows.');


// Pass 2: verify the weekly display against the same prescribed rows and actual Starter adjustment.
const exposureSource=html.slice(html.indexOf('function weeklyExposure('),html.indexOf('function stats('));
const adjustSource=html.slice(html.indexOf('function adjusted('),html.indexOf('function recoveryLabel('));
const exposure=Function(exposureSource+'\nreturn weeklyExposure;')();
for(const p of programs)for(const days of ['3','4'])for(let week=1;week<=4;week++){
 const rows=data.programs[p].schedules[days].filter(row=>row.week===week);
 const actual=exposure(rows,row=>row);
 const expected=data.summary.find(x=>x.program===p&&String(x.days)===days&&x.week===week);
 for(const k of Object.keys(actual).filter(k=>k!=='otherJumps'))assert.equal(actual[k],expected[k],p+'/'+days+'/W'+week+' display '+k);
 assert.equal(actual.otherJumps,actual.contacts-actual.pogo,'Pogos included in total, not double-counted');
 if(p==='jump'){
  const adjust=Function('DATA','state',adjustSource+'\nreturn adjusted;')(data,{program:p,starter:true,week});
  const starter=exposure(rows,row=>adjust(row,week));
  assert.equal(starter.contacts,expectedStarter[week-1],'Starter display contacts');
  assert.equal(starter.pogo,expected.pogo-data.jumpStarter[String(week)].pogoReductionPerDay*rows.filter(r=>r.exercise==='Two-Foot Pogos').length,'Starter display pogos');
  assert.equal(starter.otherJumps,starter.contacts-starter.pogo,'Starter other jumps');
  assert.equal(starter.lifting_sets,actual.lifting_sets,'Starter lifting dose preserved');
  assert.equal(starter.isometric_sets,actual.isometric_sets,'Starter holds preserved');
 }
}
// Pass 2: check the actual Glutes target and prior-record selection functions.
const glutes=fs.readFileSync('guides/build-your-glutes/index.html','utf8');
const glutesSource=glutes.slice(glutes.indexOf('function target('),glutes.indexOf('for(let n=1;n<=8;n++)'));
const glutesState={week:4,day:'A',records:{'3A':{skipped:true,moves:{press:{reps:['10','10']}}},'2A':{moves:{press:{reps:['10','10']}}}}};
const {target,prior}=Function('lifts','firstIncrease','state',glutesSource+'\nreturn {target,prior};')({press:['Leg press']},{press:'Try a little more weight.'},glutesState);
const record={weight:'20',unit:'lb',reps:['10','10'],steady:true,safetyOutcome:'normal'};
assert.ok(target({...record,effort:'room'},8,10,'Today',false,'press').includes('smallest weight increase'),'Glutes progress on controlled work with reserve');
assert.ok(target({...record,effort:'hard'},8,10,'Today',false,'press').includes('Rest longer'),'Glutes hold on hard effort');
assert.ok(target(record,8,10,'Today',false,'press').includes('before adding'),'Legacy missing effort is unknown');
assert.ok(target({...record,effort:'room'},8,10,'Today',false,'press',true).includes('earlier training week'),'Glutes planned-week gap holds progression');
assert.ok(prior('press').w===2&&prior('press').gap,'Skip records do not supply progression baselines');
assert.ok(target({...record,effort:'room',reps:['8','8']},8,10,'Next time',false,'press').includes('9 reps'),'Increase one repetition');
assert.ok(target({...record,effort:'room',steady:false},8,10,'Today',false,'press').includes('go lighter'),'Movement quality gate');
assert.ok(target({...record,reps:['8','']},8,10,'Today',false,'press').includes('one set'),'Partial work does not trigger increases');
for(const safetyOutcome of [undefined,'unknown','extra','pain','unsure','urgent','shared-safety']){
 const result=target({...record,effort:'room',safetyOutcome},8,10,'Today',false,'press');
 assert.ok(result.includes('Confirm recovery')&&!result.includes('smallest weight increase'),'No progression without normal recovery: '+safetyOutcome);
}
assert.equal(prior('press').v.safetyOutcome,'unknown','Legacy history cannot imply normal recovery');
console.log('PASS programming framework: 32 standard / 8 Starter weekly display checks and 16 Glutes progression/safety cases.');

if(problems.length) {
  problems.forEach(e=>console.error('FAIL '+e));
  process.exitCode=1;
} else console.log('PASS Athleticism: '+rowsChecked+' rows, '+weeksChecked+' program-weeks; workload sums and Starter contacts consistent.');

// Cross-guide shared educational references (not a combined-program prescription).
const coachingHtml=fs.readFileSync('coaching/index.html','utf8');
const macrosHtml=fs.readFileSync('guides/understanding-macros/index.html','utf8');
for(const [coachName,macroName] of [['Oats','Dry oats (example)'],['Greek Yogurt','Greek yogurt (example)'],['Banana','Medium banana']]){
 const coach=coachingHtml.match(new RegExp("\\{name:'"+coachName+"',serving:([\\d.]+),kcal:([\\d.]+),fat:([\\d.]+),carbs:([\\d.]+),protein:([\\d.]+)\\}"));
 const macro=[...macrosHtml.matchAll(/\["([^"]+)",([\d.]+),"([^"]+)",([\d.]+),([\d.]+),([\d.]+),([\d.]+),"/g)].find(m=>m[1]===macroName);
 assert.ok(coach&&macro,'Missing shared example '+coachName);
 assert.deepEqual(coach.slice(1).map(Number),[macro[2],...macro.slice(4,8)].map(Number),'Shared serving and nutrient values '+coachName);
 assert.ok(macro[3].startsWith('g'),'Equivalent gram basis '+coachName);
 if(coachName==='Banana')assert.equal(macro[3],'g edible','Banana edible serving');
}
const runningHtml=fs.readFileSync('guides/run-strong/index.html','utf8');
const conditioningHtml=fs.readFileSync('guides/conditioning/index.html','utf8');
const runningTable=runningHtml.match(/<table>[\s\S]*?<th scope="col">RPE, roughly<\/th>[\s\S]*?<\/table>/);
const conditionChapter=conditioningHtml.slice(conditioningHtml.indexOf('id="chapter-4"'));
const conditionTable=conditionChapter.match(/<table>[\s\S]*?<\/table>/);
assert.ok(runningTable&&conditionTable,'Missing effort tables');
const bands=['2–3','4–5','6–7','8','9–10'];
const runningBands=[...runningTable[0].matchAll(/<td>([\d–]+) \/ 10<\/td>/g)].map(m=>m[1]);
const conditioningBands=[...conditionTable[0].matchAll(/<tr><td>(?:Easy |Steady |Challenging |Hard )?([\d–]+)<\/td>/g)].map(m=>m[1]);
assert.deepEqual(runningBands,bands,'Running general effort cues');
assert.deepEqual(conditioningBands,bands,'Conditioning general effort cues');
for(const [from,to,href,anchor] of [
 [runningHtml,conditioningHtml,'../conditioning/#chapter-4','chapter-4'],
 [conditioningHtml,runningHtml,'../run-strong/#effort','effort']
]){
 const link=[...from.matchAll(/<a\b[^>]*>[^<]*<\/a>/g)].map(m=>m[0]).find(t=>t.includes('href="'+href+'"'));
 assert.ok(link,'Missing educational link '+href);
 assert.match(link,/target="_blank"/);
 assert.match(link,/rel="[^"]*\bnoopener\b[^"]*"/);
 assert.match(link,/\(new tab\)/);
 assert.ok(to.includes('id="'+anchor+'"'),'Missing linked section '+anchor);
}
console.log('PASS cross-guide shared food references, effort bands and reciprocal educational links.');
