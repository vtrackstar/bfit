
(()=>{'use strict';const data=BFitCatalog.validate(JSON.parse(document.getElementById('catalog').textContent));const cards=document.getElementById('cards');const search=document.getElementById('search');const domain=document.getElementById('domain');const count=document.getElementById('count');const empty=document.getElementById('empty');
// Render catalog text through textContent; authored instructions are data rather than HTML markup.
function elt(tag,attrs={},txt){const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else n.setAttribute(k,v)}if(txt!==undefined)n.textContent=txt;return n}
function sec(parent,title,val){if(!val||Array.isArray(val)&&!val.length)return;const d=elt('div',{class:'section'});d.append(elt('strong',{},title),elt('p',{},Array.isArray(val)?val.join(', '):val));parent.append(d)}
function card(e){const withheld=/^WITHHELD from self-guided beta/i.test(e.readiness);const a=elt('article',{class:withheld?'movement withheld':'movement',id:e.id,tabindex:'-1','data-publication-status':withheld?'withheld':'listed'}),head=elt('div',{class:'row'}),lead=elt('div');if(withheld)lead.append(elt('span',{class:'badge',role:'status',style:'background:#fff0dc;color:#7b3d10;display:inline-block;margin-bottom:8px'},'WITHHELD · NOT FOR SELF-GUIDED USE'));lead.append((()=>{const h=elt('h2');h.append(elt('a',{href:'#'+e.id},e.name));return h})());head.append(lead,elt('span',{class:'badge'},e.domain));a.append(head);if(withheld)a.append(elt('p',{class:'alert',role:'note',style:'border-left-color:#a45b18;background:#fff6e9;color:#663b16'},'This entry is displayed for review only. Do not use it as a self-guided workout. Choose a familiar land-based conditioning activity instead.'));sec(a,'What it helps with',e.purpose);sec(a,'Starting level',e.readiness);sec(a,'What you need',e.equipment);sec(a,'Required equipment',e.equipment_required);sec(a,'Optional equipment',e.equipment_optional);sec(a,'Before you start',e.prerequisites);sec(a,'Safety',e.safety);sec(a,'How to do it',e.steps);sec(a,'What to look for',e.cues);sec(a,'Make it easier',e.easier);const more=elt('details',{class:'more'});more.append(elt('summary',{},'More details and progression options'));const inner=elt('div');sec(inner,'Primary muscles',e.muscles_primary);sec(inner,'Secondary muscles',e.muscles_secondary);sec(inner,'Movement pattern',e.movement_pattern);sec(inner,'Exercise classification', [e.category,e.subtype,e.laterality].filter(Boolean));sec(inner,'Equipment alternatives',e.equipment_alternatives);sec(inner,'Starting position',e.starting_position);sec(inner,'Setup',e.setup);sec(inner,'Breathing',e.breathing);sec(inner,'What correct execution should feel like',e.execution_feel);sec(inner,'Common mistakes and corrections',e.mistakes);sec(inner,'Make it harder',e.harder);sec(inner,'How the movement is counted',e.units);sec(inner,'Other names',e.aliases);inner.append(elt('span',{class:'id'},e.id));if(e.demo_url && e.demo_status==='Verified'){const p=elt('p');const link=elt('a',{href:e.demo_url,target:'_blank',rel:'noopener noreferrer'},'Watch the reviewed exercise demonstration');p.append(link);inner.append(p)}if(e.search_url){const p=elt('p',{},'Optional external search. Results vary and are not BFit-reviewed demonstrations. ');p.append(elt('a',{href:e.search_url,target:'_blank',rel:'noopener noreferrer'},'Find exercise demonstrations on YouTube'));inner.append(p);}if(e.source_urls?.length){const p=elt('p',{},'Exercise reference sources: ');for(const [i,url] of e.source_urls.entries()){if(i)p.append(document.createTextNode(' · '));p.append(elt('a',{href:url,target:'_blank',rel:'noopener noreferrer'},'Source '+(i+1)));}inner.append(p);}more.append(inner);a.append(more);const b=elt('button',{type:'button',class:'copy'},'Copy link to this exercise'),feedback=elt('p',{role:'status',class:'detail'}),fallback=elt('div',{hidden:''}),label=elt('label',{for:'share-'+e.id},'Copy this exercise link manually'),field=elt('input',{id:'share-'+e.id,readonly:'',type:'url'});fallback.append(label,field);b.onclick=async()=>{const url=exerciseURL(location.href,e.id);try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(url);fallback.hidden=true;feedback.textContent='Exercise link copied.';}catch{field.value=url;fallback.hidden=false;feedback.textContent='Automatic copying is unavailable. Select and copy the link below.';if(document.activeElement===b){field.focus({preventScroll:true});field.select();}}};a.append(b,feedback,fallback);const terms=elt('a',{href:'?term=all',target:'_blank',rel:'noopener',class:'bfit-nav-chip'},'Look up fitness terms (opens new tab)');const p=elt('p',{class:'detail'});p.append(terms);a.append(p);a.append(elt('a',{href:'#search',class:'bfit-nav-chip'},'Back to exercise search'));return a}
const equipment=document.getElementById('equipment-filter'),area=document.getElementById('area-filter');
const muscle=document.getElementById('muscle-filter'),pattern=document.getElementById('pattern-filter');
// Discovery is based on authored metadata, not names, aliases or incidental cues.
const muscleRules={
 neck:/\bcervical\b|\bneck\b|\bsplenius capitis\b|\bsternocleidomastoid\b/i,
 traps:/\btrapezius\b/i,
 lats:/\blatissimus dorsi\b/i,
 frontdelts:/\banterior deltoids?\b/i,
 sidedelts:/\blateral deltoids?\b/i,
 reardelts:/\bposterior deltoids?\b/i,
 forearms:/\bforearm\b|\bbrachioradialis\b|\bpronator teres\b|\bsupinator\b|\bwrist (?:flexors|extensors)\b/i,
 abs:/\brectus abdominis\b/i,
 obliques:/\bobliques\b/i,
 trunk:/\btrunk stabilizers\b|\btransverse abdominis\b|\babdominal and spinal stabilizers\b/i,
 hipflexors:/\bhip flexors\b|\biliopsoas\b|\brectus femoris\b/i,
 hipabductors:/\bgluteus medius\b|\bgluteus minimus\b|\btensor fasciae latae\b/i,
 hipadductors:/\bhip adductors?\b|\badductor (?:brevis|longus|magnus)\b|\bpectineus\b|\bgracilis\b/i,
 anteriorlowerleg:/\btibialis anterior\b/i,
 foot:/\bintrinsic foot muscles\b|\bfoot intrinsic muscles\b|\btoe (?:flexors|extensors)\b/i,
 chest:/\bpectoralis\b/i,
 back:/\blatissimus dorsi\b|\brhomboids?\b|\btrapezius\b|\berector spinae\b|\bmultifidus\b|\bteres major\b|\bthoracic spinal rotators\b/i,
 shoulders:/\bdeltoids?\b|\bshoulder (?:muscles|stabilizers|and arm muscles)\b|\brotator cuff\b|\bscapular stabilizers\b|\bserratus anterior\b|\binfraspinatus\b|\bsupraspinatus\b|\bteres minor\b/i,
 biceps:/\bbiceps brachii\b|\bbrachialis\b|\bbrachioradialis\b/i,
 triceps:/\btriceps brachii\b/i,
 core:/\babdom\w*|\bobliques\b|\bquadratus lumborum\b|\btrunk stabilizers\b|\bmultifidus\b/i,
 glutes:/\bglute\w*/i,
 quadriceps:/\bquadriceps\b|\brectus femoris\b/i,
 hamstrings:/\bhamstrings\b/i,
 calves:/\bcalf\b|\bcalves\b|\bgastrocnemius\b|\bsoleus\b/i,
 hips:/\bhip (?:adductor|flexor|rotator|internal|external|stabilizer)\w*|\badductor (?:brevis|longus|magnus)\b|\biliopsoas\b|\bpectineus\b|\bgracilis\b|\btensor fasciae latae\b|\bsartorius\b|\bdeep hip\b/i,
 ankles:/\bfoot\b|\bankle\b|\btibialis\b|\bperoneal\b|\btoe (?:flexor|extensor)\w*/i
};
const patternRules={
 horizontalpush:/\b(?:inclined horizontal|horizontal)\s+(?:push|press)\b/i,
 verticalpush:/\bvertical\s+(?:push|press)\b|\boverhead press\b/i,
 horizontalpull:/\bhorizontal\s+pull\b|\bbodyweight row\b/i,
 verticalpull:/\bvertical\s+pull\b/i,
 antirotation:/\banti-rotation\b/i,
 antiextension:/\banti-extension\b/i,
 squat:/\bsquat\b|\bsit.to.stand\b|\bleg press\b/i,
 hinge:/\bhinge\b/i,
 lunge:/\blunge\b|\bsplit squat\b|\bstep.up\b|\bstep.down\b/i,
 push:/\b(?:horizontal|vertical|inclined horizontal)\s+(?:push|press)\b|\boverhead press\b|\bpush transition\b/i,
 pull:/\b(?:horizontal|vertical)\s+pull\b|\bbodyweight row\b/i,
 carry:/\bcarry\b|\bloaded walk\b/i,
 rotation:/\brotation\b|\brotational\b/i,
 locomotion:/\blocomotion\b|\bwalk(?:ing)?\b|\brun(?:ning)?\b|\bsprint\b|\bmarch\b|\bskip\b|\bcrawl\b|\bgallop\b|\bstepping\b|\bfootwork\b/i,
 jump:/\bjump(?:ing)?\b|\bhop(?:s|ping)?\b|\bbound(?:s|ing)?\b|\blanding\b|\bplyometric\b/i,
 mobility:/\bmobility\b|\bstretch\b|\bcircumduction\b/i,
 conditioning:/\bconditioning\b|\bendurance\b|\baerobic\b|\bcycling\b|\binterval\b/i
};
// Include both authored primary and secondary muscle groups; free-text instructional mentions do not establish muscle classification.
function matchesMuscle(e,key){
 const rule=muscleRules[key];
 return !!rule&&[...e.muscles_primary,...e.muscles_secondary].some(m=>rule.test(m));
}
function matchesPattern(e,key){
 const rule=patternRules[key];
 if(!rule)return false;
 const value=e.movement_pattern;
 // Keep split squat distinct from bilateral squat unless the authored pattern explicitly includes both.
 if(key==='squat'&&/\bsplit squat\b/i.test(value)&&!/\b(?:bilateral squat|squat and|squat;)/i.test(value))return false;
 // Do not classify explicitly non-jumping variations as jumps simply because the word appears in metadata.
 if(key==='jump'&&/\bwithout jump\b|\bnonjump\b|\bno jump\b/i.test(value))return false;
 return rule.test(value)||((key==='mobility'||key==='conditioning')&&rule.test(e.category));
}
const equipmentPatterns={
 barbell:/\bbarbell\b|\btrap bar\b/i,
 pullupbar:/\bpull-up bar\b/i,
 suspension:/\bsuspension pulling equipment\b/i,
 medicineball:/\bmedicine ball\b/i,
 foamroller:/\bfoam roller\b/i,
 jumprope:/\bjump rope\b/i,
 cardio:/\b(?:stationary bike|elliptical|rowing machine|stair machine)\b/i,
 chair:/\bchair\b|\bbench\b|\bnonrolling seat\b|\bseat or purpose-built box\b/i,
 dumbbell:/\bdumbbells?\b|\bkettlebells?\b/i,
 machine:/\bmachine\b|\bcable (?:station|row station|pulley)\b|\b(?:high|low) cable pulley\b|\belliptical\b|\bstationary bike\b|\bergometer\b/i,
 band:/\bresistance band\b|\blight (?:loop )?band\b|\bband\b/i
};
// Household support is allowed; unknown requirements fail closed.
// Optional loads do not prevent an unloaded variation from appearing here.
function householdRequirement(s){
 return /^(?:bodyweight|appropriate footwear|suitable footwear|mat|mat or comfortable floor|floor or mat|knee pad or mat|knee padding|foot support|foot clearance|overhead clearance|comfortable (?:firm )?(?:nonslip )?floor(?: or mat| or stable wall)?|stable (?:nonrolling )?(?:chair|seat)(?: or (?:fixed support|fixed counter))?|stable chair or bench|fixed (?:hand |stable hand )?support(?: nearby(?: for emergency recovery)?)?|fixed (?:counter|rail|wall)(?: or (?:rail|counter|hand support|stable hand support|sturdy support|support))?|fixed counter or firmly secured raised support|fixed wall, counter or securely anchored bench|fixed stable rail, rack or wall|sturdy (?:fixed )?wall|(?:clear )?(?:level )?(?:stable )?(?:nonslip )?floor(?: space| and arm space| and overhead space)?|nonslip level floor|clear (?:arm |overhead )?space|clear overhead and floor space|clear floor and overhead space|level nonslip surface|level open surface|level stable nonslip floor|stable nonslip floor|stable floor|clear nonslip space|clear level nonslip landing area|clear level nonslip takeoff and landing area|level clear nonslip floor)$/i.test(s.trim());
}
// Home discovery requires every mandatory item to be household-compatible; other equipment filters also expose optional uses.
function matchesEquipment(e,filter){
 if(filter==='home')return e.equipment_required.every(householdRequirement);
 const rule=equipmentPatterns[filter];
 return !!rule&&[...e.equipment_required,...e.equipment_optional].some(v=>rule.test(v));
}
// Area is a discovery grouping built from structured muscle/pattern/category metadata, not a prescription or substitution engine.
function matchesArea(e,key){
 const anyMuscle=(keys)=>keys.some(k=>matchesMuscle(e,k));
 switch(key){
  case 'legs':return anyMuscle(['glutes','quadriceps','hamstrings','calves','hips','ankles']);
  case 'upper':return anyMuscle(['chest','shoulders','biceps','triceps'])||[...e.muscles_primary,...e.muscles_secondary].some(m=>/\b(?:forearm|wrist|finger|hand)\b/i.test(m));
  case 'back':return matchesMuscle(e,'back')||matchesPattern(e,'pull');
  case 'core':return matchesMuscle(e,'core')||/\banti-(?:extension|rotation|lateral flexion)\b/i.test(e.movement_pattern);
  case 'mobility':return matchesPattern(e,'mobility');
  case 'cardio':return matchesPattern(e,'conditioning')||/\b(?:walking|running|marching|cycling)\b/i.test(e.movement_pattern);
  case 'sport':return /\b(?:plyometrics|power|agility|speed|skill)\b/i.test(e.category)||/\b(?:sprint|deceleration|cut|jump|landing)\b/i.test(e.movement_pattern);
  default:return false;
 }
}
function isWithheld(e){return /^WITHHELD from self-guided beta/i.test(e.readiness);}
// Readiness labels describe catalog entry conditions; withheld entries never satisfy a difficulty filter.
function matchesLevel(e,key){
 if(!key)return true;
 if(isWithheld(e))return false;
 const readiness=e.readiness.toLowerCase();
 const levels=[];
 if(/^beginner\b/.test(readiness)){
  levels.push("Beginner");
  if(/^beginner(?:\s*(?:-|\/|to)\s*)(?:to-?)?intermediate\b/.test(readiness)||/^beginner-to-intermediate\b/.test(readiness))levels.push("Intermediate");
 }else if(/^intermediate\b/.test(readiness)){
  levels.push("Intermediate");
  if(/^intermediate(?:\s*(?:-|\/|to)\s*)advanced\b/.test(readiness))levels.push("Advanced");
 }else if(/^advanced\b/.test(readiness))levels.push("Advanced");
 return key==="conditional"?levels.length===0:levels.includes(key);
}
function searchText(e){return [e.id,e.name,...e.aliases,e.domain,e.family,e.equipment,...(e.muscles_primary||[]),...(e.muscles_secondary||[]),...(e.equipment_required||[]),...(e.equipment_optional||[]),e.movement_pattern,e.category,e.subtype,e.laterality,e.purpose,e.steps,e.cues].join(' ').toLocaleLowerCase()}
// Text search supports beginner vocabulary and all query tokens; unlike structured filters it can search instructional text.
function matchesSearch(e,q){if(!q)return true;const synonyms={butt:'glute',buttocks:'glute',stomach:'abdomen',abs:'abdominal',thighs:'thigh',shoulders:'shoulder',weights:'weight',dumbbells:'dumbbell',stretching:'stretch',toes:'toe'};const words=q.split(/\s+/).map(w=>synonyms[w]||w);const text=searchText(e);return words.every(w=>text.includes(w));}
let all=data.entries;function categories(){const selected=domain.value;domain.replaceChildren(elt('option',{value:''},'All categories'));for(const d of [...new Set(all.map(x=>x.domain))].sort())domain.append(elt('option',{value:d},d));domain.value=selected;}categories();
const filters=[search,domain,equipment,area,muscle,pattern,document.getElementById('level')];
// Persist discovery preferences separately from the catalog and stable exercise deep links.
const filterKey='bfit-library-filters-v1';
try{const saved=JSON.parse(sessionStorage.getItem(filterKey)||'null');if(saved&&typeof saved==='object'){for(const field of filters){const value=saved[field.id];if(typeof value==='string'&&(field.tagName!=='SELECT'||[...field.options].some(o=>o.value===value)))field.value=value;}}}catch{}
function saveFilters(){try{sessionStorage.setItem(filterKey,JSON.stringify(Object.fromEntries(filters.map(f=>[f.id,f.value]))));}catch{}}
function exerciseURL(href,id){const url=new URL(href);url.search='';url.hash=id;return url.href;}
const rendered=new Map(),opened=new Set();let outsideNotice=null;
function targetId(){try{return decodeURIComponent(location.hash.slice(1));}catch{return '';}}
function clearFragment(){if(!location.hash)return;try{const url=new URL(location.href);url.hash='';history.replaceState(history.state,'',url.href);}catch{}}
// Reuse unchanged cards by stable ID, preserve open details and restore focus when refreshed content changes.
function reconcile(entries,outside,target){
 const active=document.activeElement,activeCard=active?.closest('article.movement'),wanted=new Set(entries.map(e=>e.id));
 for(const [id,item] of rendered){if(item.node.querySelector('details.more')?.open)opened.add(id);else opened.delete(id);if(!wanted.has(id)){item.node.remove();rendered.delete(id);}}
 const nodes=[];
 if(outside){const message=isWithheld(target)?'This exercise is withheld from self-guided use. It is shown here only because you opened its direct link.':'The exercise you opened is shown above your search results. Your filters haven’t changed.';if(!outsideNotice)outsideNotice=elt('p',{role:'status',class:'bfit-outside-result'});if(outsideNotice.textContent!==message)outsideNotice.textContent=message;nodes.push(outsideNotice);}else if(outsideNotice)outsideNotice.remove();
 for(const e of entries){const previous=rendered.get(e.id);let item=previous;if(!item||(item.entry!==e&&JSON.stringify(item.entry)!==JSON.stringify(e))){const node=card(e);node.querySelector('details.more').open=opened.has(e.id);if(previous)previous.node.replaceWith(node);item={entry:e,node};rendered.set(e.id,item);}else item.entry=e;nodes.push(item.node);}
 let cursor=cards.firstChild;for(const node of nodes){if(node===cursor)cursor=cursor.nextSibling;else cards.insertBefore(node,cursor);}
 while(cursor){const next=cursor.nextSibling;cursor.remove();cursor=next;}
 if(activeCard&&document.activeElement!==active){if(active.isConnected)active.focus({preventScroll:true});else (rendered.get(activeCard.id)?.node||search).focus({preventScroll:true});}
}
// A direct exercise link may expose a withheld or filtered-out record for reference without changing the selected filters or normal result count.
function update(event){if(event&&['input','change','click'].includes(event.type))clearFragment();saveFilters();if(!location.hash){const notice=document.getElementById('route-status');notice.textContent='';notice.hidden=true;}const total=all.filter(e=>!isWithheld(e)).length;document.getElementById('total').textContent=total+' available exercises and movements; '+all.filter(isWithheld).length+' withheld.';const q=search.value.toLocaleLowerCase().trim(),cat=domain.value,level=document.getElementById('level').value;const hits=all.filter(e=>!isWithheld(e)&&(!cat||e.domain===cat)&&matchesLevel(e,level)&&matchesSearch(e,q)&&(!equipment.value||matchesEquipment(e,equipment.value))&&(!area.value||matchesArea(e,area.value))&&(!muscle.value||matchesMuscle(e,muscle.value))&&(!pattern.value||matchesPattern(e,pattern.value)));const target=all.find(e=>targetId()===e.id),outside=target&&!hits.some(e=>e.id===target.id);reconcile(outside?[target,...hits]:hits,outside,target);const text=hits.length+' of '+total+' available exercises and movements shown';if(count.textContent!==text)count.textContent=text;empty.style.display=hits.length||outside?'none':'block';document.getElementById('reset').disabled=!filters.some(f=>f.value)&&!location.hash;}
for(const field of filters)field.addEventListener(field===search?'input':'change',update);
function resetFilters(){for(const field of filters)field.value='';clearFragment();update();search.focus();}
document.getElementById('reset').addEventListener('click',resetFilters);document.getElementById('empty-reset').addEventListener('click',resetFilters);
// An unavailable stable ID is reported explicitly; never redirect to a superficially similar exercise.
function route(move=true){const notice=document.getElementById('route-status');notice.textContent='';notice.hidden=true;const id=targetId();if(!id)return;const node=document.getElementById(id);if(!node&&/^BFIT-/.test(id)){notice.hidden=false;notice.textContent='This exercise is not available in the current catalog. Check your training guide or ask Coach Bryan before choosing a replacement.';}if(node&&move){node.scrollIntoView({block:'start',behavior:'instant'});node.focus({preventScroll:true});}}
update();window.addEventListener('hashchange',()=>{update();route()});route();
const status=document.getElementById('feed-status'),retry=document.getElementById('retry');
const cacheKey='bfit-approved-feed-v1.1:'+window.BFIT_FEED_URL;
let current=BFitCatalog.assertCompleteDiscovery(data),busy=false,source='saved catalog',verifiedAt=null;
function accept(next,label,checked){
 // A newer timestamp must not replace a complete catalog with an incomplete feed.
 BFitCatalog.assertCatalogSuccessor(next,current);
 const changed=JSON.stringify(next.entries)!==JSON.stringify(current.entries);
 const nextDate=Date.parse(next.published_at),currentDate=Date.parse(current.published_at);
 // Reject rollback or conflicting content under the same publication timestamp.
 if(nextDate<currentDate)throw Error('Older catalog publication');
 if(nextDate===currentDate&&changed)throw Error('Conflicting catalog publication');
 current=next;source=label;verifiedAt=checked;all=next.entries;
 if(changed){categories();update();route(false);}
 document.getElementById('total').textContent=all.filter(e=>!isWithheld(e)).length+' available exercises and movements; '+all.filter(isWithheld).length+' withheld.';
 document.getElementById('catalog-date').textContent='Catalog published '+new Date(next.published_at).toLocaleString();
}
// Admit a recent cached catalog only through the same successor checks as a live refresh.
try{const cached=JSON.parse(localStorage.getItem(cacheKey));if(cached&&cached.checked<=Date.now()&&Date.now()-cached.checked<86400000)accept(BFitCatalog.validate(cached.data),'last checked catalog',cached.checked);}catch{}
// Keep the accepted snapshot available during a bounded refresh and label the fallback honestly if fetching fails.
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