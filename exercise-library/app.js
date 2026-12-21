
(()=>{'use strict';const data=BFitCatalog.validate(JSON.parse(document.getElementById('catalog').textContent));const cards=document.getElementById('cards');const search=document.getElementById('search');const domain=document.getElementById('domain');const count=document.getElementById('count');const empty=document.getElementById('empty');
function elt(tag,attrs={},txt){const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else n.setAttribute(k,v)}if(txt!==undefined)n.textContent=txt;return n}
function sec(parent,title,val){if(!val||Array.isArray(val)&&!val.length)return;const d=elt('div',{class:'section'});d.append(elt('strong',{},title),elt('p',{},Array.isArray(val)?val.join(', '):val));parent.append(d)}
function card(e){const withheld=/^WITHHELD from self-guided beta/i.test(e.readiness);const a=elt('article',{class:withheld?'movement withheld':'movement',id:e.id,tabindex:'-1','data-publication-status':withheld?'withheld':'listed'}),head=elt('div',{class:'row'}),lead=elt('div');if(withheld)lead.append(elt('span',{class:'badge',role:'status',style:'background:#fff0dc;color:#7b3d10;display:inline-block;margin-bottom:8px'},'WITHHELD · NOT FOR SELF-GUIDED USE'));lead.append((()=>{const h=elt('h2');h.append(elt('a',{href:'#'+e.id},e.name));return h})());head.append(lead,elt('span',{class:'badge'},e.domain));a.append(head);if(withheld)a.append(elt('p',{class:'alert',role:'note',style:'border-left-color:#a45b18;background:#fff6e9;color:#663b16'},'This entry is displayed for review only. Do not use it as a self-guided workout. Choose a familiar land-based conditioning activity instead.'));sec(a,'What it helps with',e.purpose);sec(a,'What you need',e.equipment);sec(a,'How to do it',e.steps);sec(a,'What to look for',e.cues);sec(a,'Make it easier',e.easier);const more=elt('details',{class:'more'});more.append(elt('summary',{},'More options, exercise details and safety'));const inner=elt('div');sec(inner,'Starting level',e.readiness);sec(inner,'Required equipment',e.equipment_required);sec(inner,'Optional equipment',e.equipment_optional);sec(inner,'Primary muscles',e.muscles_primary);sec(inner,'Secondary muscles',e.muscles_secondary);sec(inner,'Movement pattern',e.movement_pattern);sec(inner,'Exercise classification', [e.category,e.subtype,e.laterality].filter(Boolean));sec(inner,'Equipment alternatives',e.equipment_alternatives);sec(inner,'Starting position',e.starting_position);sec(inner,'Setup',e.setup);sec(inner,'Breathing',e.breathing);sec(inner,'What correct execution should feel like',e.execution_feel);sec(inner,'Prerequisites',e.prerequisites);sec(inner,'Common mistakes and corrections',e.mistakes);sec(inner,'Make it harder',e.harder);sec(inner,'How the movement is counted',e.units);sec(inner,'Other names',e.aliases);inner.append(elt('span',{class:'id'},e.id));if(e.demo_url && e.demo_status==='Verified'){const p=elt('p');const link=elt('a',{href:e.demo_url,target:'_blank',rel:'noopener noreferrer'},'Watch the reviewed exercise demonstration');p.append(link);inner.append(p)}sec(a,'Safety',e.safety);if(e.search_url){const p=elt('p',{},'Optional external search. Results vary and are not BFit-reviewed demonstrations. ');p.append(elt('a',{href:e.search_url,target:'_blank',rel:'noopener noreferrer'},'Find exercise demonstrations on YouTube'));inner.append(p);}if(e.source_urls?.length){const p=elt('p',{},'Exercise reference sources: ');for(const [i,url] of e.source_urls.entries()){if(i)p.append(document.createTextNode(' · '));p.append(elt('a',{href:url,target:'_blank',rel:'noopener noreferrer'},'Source '+(i+1)));}inner.append(p);}more.append(inner);a.append(more);const b=elt('button',{type:'button',class:'copy'},'Copy link to this exercise');b.onclick=()=>{const url=location.href.split('#')[0]+'#'+e.id;if(navigator.clipboard?.writeText)navigator.clipboard.writeText(url).then(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy link to this exercise',1800)}).catch(()=>{b.textContent=url});else b.textContent=url};a.append(b);const terms=elt('a',{href:'?term=all',target:'_blank',rel:'noopener',class:'bfit-nav-chip'},'Look up fitness terms (opens new tab)');const p=elt('p',{class:'detail'});p.append(terms);a.append(p);return a}
const equipment=document.getElementById('equipment-filter'),area=document.getElementById('area-filter');
const muscle=document.getElementById('muscle-filter'),pattern=document.getElementById('pattern-filter');
const muscleRules={
 chest:/chest|pector|bench press|push.up/i,
 back:/lat|rhomboid|trapezius|upper back|lower back|erector|back|row|pull.up|pull.down/i,
 shoulders:/deltoid|shoulder|rotator cuff|scapul/i,
 biceps:/biceps|elbow flexion|curl/i,
 triceps:/triceps|elbow extension|dip/i,
 core:/abdom|oblique|trunk|core|anti.rotation|anti.extension|anti.flexion/i,
 glutes:/glute|buttock/i,
 quadriceps:/quadricep|quad|knee extension/i,
 hamstrings:/hamstring/i,
 calves:/calf|gastrocnemius|soleus/i,
 hips:/hip|adductor|abductor|groin/i,
 ankles:/ankle|foot|feet|tibialis/i
};
const patternRules={
 squat:/squat|sit.to.stand/i,
 hinge:/hinge|deadlift|good morning|hip extension/i,
 lunge:/lunge|split squat|step.up|step.down/i,
 push:/push|press|dip/i,
 pull:/pull|row|chin.up/i,
 carry:/carry|loaded walk/i,
 rotation:/rotation|rotational|pallof|anti.rotation/i,
 locomotion:/walk|run|march|skip|crawl|gait/i,
 jump:/jump|hop|bound|landing|plyometric/i,
 mobility:/mobility|stretch|rockback|car|range of motion|rotation drill/i,
 conditioning:/conditioning|endurance|cardio|interval|cycling|swimming/i
};
function matchesMuscle(e,key){
 const rule=muscleRules[key];
 const names=[...(e.muscles_primary||[]),...(e.muscles_secondary||[])].filter(Boolean);
 // When the catalog supplies muscle metadata, treat it as authoritative. Do not
 // match incidental mentions in setup cues (for example, a burpee's optional push-up).
 if(names.length)return rule.test(names.join(' '));
 // Legacy entries do not yet have structured muscle fields. Use descriptive
 // classification and purpose text only, never execution instructions or cues.
 return rule.test([e.name,...(e.aliases||[]),e.family,e.movement_pattern,e.category,e.subtype,e.purpose].filter(Boolean).join(' '));
}
function matchesPattern(e,key){return patternRules[key].test([e.movement_pattern,e.family,e.name,e.category,e.subtype,e.domain].filter(Boolean).join(' '));}

const equipmentPatterns={home:/bodyweight|body weight|no equipment|wall|floor|chair|counter|no external|open space|clear space/i,chair:/chair|bench|seat|counter/i,dumbbell:/dumbbell|kettlebell/i,machine:/machine|cable|treadmill|ergometer|elliptical|stationary bike/i,band:/band/i};
const areaPatterns={legs:/leg|hip|thigh|knee|calf|ankle|glute|squat|hamstring|foot/i,upper:/shoulder|chest|arm|elbow|wrist|hand|push.up|press/i,back:/back|row|pull.up|pull.down|shoulder.blade/i,core:/trunk|core|abdomen|abdominal|anti.rotation|anti.extension/i,mobility:/mobility|flexibility|range of motion|joint control/i,cardio:/conditioning|running|walking|endurance|cycling|cardio/i,sport:/jump|sprint|agility|acceleration|deceleration|landing|sport/i};
function matchesEquipment(e,filter){
 if(filter!=='home')return equipmentPatterns[filter].test(e.equipment);
 // A floor or bench mentioned alongside required equipment does not make an exercise equipment-free.
 const required=e.equipment.split(/;\s*optional\b/i)[0];
 if(/dumbbell|kettlebell|barbell|trap bar|plates|machine|cable|band|pull.up bar|roller|rope|medicine ball|landmine|restraint|\banchor\b|two manageable weights|appropriate load/i.test(required))return false;
 if(/see setup instructions|table or towel|bench or stable surface|partner|cones|gates|track|turf|court|outdoor|running route|sprint|run.out|approach lane/i.test(required))return false;
 if(/slider|towel/i.test(required))return false;
 return equipmentPatterns.home.test(required)||/stable chair|nonslip surface|level ground|level stable|stable seat|hands and feet/i.test(required);
}
function searchText(e){return [e.id,e.name,...e.aliases,e.domain,e.family,e.equipment,...(e.muscles_primary||[]),...(e.muscles_secondary||[]),...(e.equipment_required||[]),...(e.equipment_optional||[]),e.movement_pattern,e.category,e.subtype,e.laterality,e.purpose,e.steps,e.cues].join(' ').toLocaleLowerCase()}
function matchesSearch(e,q){if(!q)return true;const synonyms={butt:'glute',buttocks:'glute',stomach:'abdomen',abs:'abdominal',thighs:'thigh',shoulders:'shoulder',weights:'weight',dumbbells:'dumbbell',stretching:'stretch',toes:'toe'};const words=q.split(/\s+/).map(w=>synonyms[w]||w);const text=searchText(e);return words.every(w=>text.includes(w));}
let all=data.entries;function categories(){const selected=domain.value;domain.replaceChildren(elt('option',{value:''},'All categories'));for(const d of [...new Set(all.map(x=>x.domain))].sort())domain.append(elt('option',{value:d},d));domain.value=selected;}categories();
const filters=[search,domain,equipment,area,muscle,pattern,document.getElementById('level')];
const filterKey='bfit-library-filters-v1';
try{const saved=JSON.parse(sessionStorage.getItem(filterKey)||'null');if(saved&&typeof saved==='object'){for(const field of filters){const value=saved[field.id];if(typeof value==='string'&&(field.tagName!=='SELECT'||[...field.options].some(o=>o.value===value)))field.value=value;}}}catch{}
function saveFilters(){try{sessionStorage.setItem(filterKey,JSON.stringify(Object.fromEntries(filters.map(f=>[f.id,f.value]))));}catch{}}
function update(event){if(event&&['input','change','click'].includes(event.type)&&location.hash)history.replaceState(null,'',location.pathname+location.search);saveFilters();if(!location.hash){const notice=document.getElementById('route-status');notice.textContent='';notice.hidden=true;}document.getElementById('total').textContent=all.length+' exercises and movements.';const q=search.value.toLocaleLowerCase().trim();const cat=domain.value;const level=document.getElementById('level').value;const hits=all.filter(e=>(!cat||e.domain===cat)&&(!level||e.readiness.startsWith(level))&&matchesSearch(e,q)&&(!equipment.value||matchesEquipment(e,equipment.value))&&(!area.value||areaPatterns[area.value].test([e.name,e.domain,e.family,e.purpose,...(e.muscles_primary||[]),...(e.muscles_secondary||[]),e.movement_pattern].join(' ')))&&(!muscle.value||matchesMuscle(e,muscle.value))&&(!pattern.value||matchesPattern(e,pattern.value)));const target=all.find(e=>location.hash==='#'+e.id);const outside=target&&!hits.some(e=>e.id===target.id);cards.replaceChildren(...(outside?[target,...hits]:hits).map(card));if(outside){const notice=elt('p',{role:'status'},'The exercise you opened is shown above your search results. Your filters haven’t changed.');cards.prepend(notice);}count.textContent=hits.length+' of '+all.length+' exercises and movements shown';empty.style.display=hits.length||outside?'none':'block';}
equipment.addEventListener('change',update);area.addEventListener('change',update);muscle.addEventListener('change',update);pattern.addEventListener('change',update);search.addEventListener('input',update);domain.addEventListener('change',update);document.getElementById('level').addEventListener('change',update);document.getElementById('reset').addEventListener('click',()=>{search.value='';domain.value='';equipment.value='';area.value='';muscle.value='';pattern.value='';document.getElementById('level').value='';if(location.hash)history.replaceState(null,'',location.pathname+location.search);update();search.focus()});update();function route(){const notice=document.getElementById('route-status');notice.textContent='';notice.hidden=true;if(location.hash){let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}const node=document.getElementById(id);if(!node&&/^BFIT-/.test(id)){notice.hidden=false;notice.textContent='This exercise is not available in the current catalog. Check your training guide or ask Coach Bryan before choosing a replacement.';}if(node){node.scrollIntoView({block:'start'});node.focus({preventScroll:true})}}
}window.addEventListener('hashchange',()=>{update();route()});route();
const status=document.getElementById('feed-status'),retry=document.getElementById('retry');
const cacheKey='bfit-approved-feed-v1.1:'+window.BFIT_FEED_URL;
let current=data,busy=false,source='saved catalog',verifiedAt=null;
function accept(next,label,checked){
 const changed=JSON.stringify(next.entries)!==JSON.stringify(current.entries);
 const nextDate=Date.parse(next.published_at),currentDate=Date.parse(current.published_at);
 if(nextDate<currentDate)throw Error('Older catalog publication');
 if(nextDate===currentDate&&changed)throw Error('Conflicting catalog publication');
 current=next;source=label;verifiedAt=checked;all=next.entries;
 if(changed){categories();update();route();}
 document.getElementById('total').textContent=all.length+' exercises and movements.';
 document.getElementById('catalog-date').textContent='Catalog published '+new Date(next.published_at).toLocaleString();
}
try{const cached=JSON.parse(localStorage.getItem(cacheKey));if(cached&&cached.checked<=Date.now()&&Date.now()-cached.checked<86400000)accept(BFitCatalog.validate(cached.data),'last checked catalog',cached.checked);}catch{}
async function refresh(){
 if(busy)return;busy=true;retry.disabled=true;
 try{
  if(!window.BFIT_FEED_URL)throw Error('Feed not activated');
  const next=await BFitCatalog.fetchCatalog(window.BFIT_FEED_URL);
  const checked=Date.now();accept(next,'live catalog',checked);
  try{localStorage.setItem(cacheKey,JSON.stringify({checked,data:next}));}catch{}
  status.textContent='Exercise list checked '+new Date(checked).toLocaleTimeString()+'.';
 }catch{
  status.textContent='Live updates are unavailable. Showing the '+source+(verifiedAt?' checked '+new Date(verifiedAt).toLocaleString():' published '+new Date(current.published_at).toLocaleString())+'. Updates may be missing. Try again shortly.';
 }finally{busy=false;retry.disabled=false;}
}
retry.addEventListener('click',refresh);
window.addEventListener('online',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
setInterval(()=>{if(!document.hidden)refresh();},300000);
refresh();})();