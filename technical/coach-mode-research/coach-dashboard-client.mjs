const $=id=>document.getElementById(id),add=(p,t,v)=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e;};
let data=null,busy=false,report=null,athlete='',chosen=[];
const names={'fixture-a':'Alex','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey','fixture-e':'Taylor'},name=x=>names[x]??x;
const status=x=>$('status').textContent=x;
function section(p,t,id){const s=add(p,'section',''),h=add(s,'h2',t);h.id=id;s.setAttribute('aria-labelledby',id);return s;}
function render(){
 const root=$('main');root.replaceChildren();$('refresh').disabled=busy;if(!data)return;
 const inbox=section(root,'Practice inbox','practice-inbox');
 for(const p of data.inbox.practices){
  const d=add(inbox,'div','');add(d,'h3',p.date+(p.sealed?' · Approved':p.ended?' · Awaiting approval':' · Open'));
  add(d,'p',p.items.length?p.items.map(x=>x.count+' '+x.label.toLowerCase()).join(' · '):'No detected exceptions.');
  const a=add(d,'a','Review practice '+p.date);a.href=(p.session===data.sourceSession?'':'/practice/'+encodeURIComponent(p.session))+'/inbox';
 }
 if(!data.inbox.practices.length)add(inbox,'p','No accessible practices.');
 const s=section(root,'Athlete performance','athlete-performance');
 add(s,'p','Only approved, authorized practices. Compare identical measurement protocols; missing records are not zeros.');
 const ids=[...new Set(data.analytics.flatMap(x=>x.athletes))].sort();
 if(!ids.length){add(s,'p','No approved practices with export access yet.');return;}
 const label=add(s,'label','Athlete');label.htmlFor='athlete';const sel=add(s,'select','');sel.id='athlete';sel.disabled=busy;const blank=add(sel,'option','Choose athlete');blank.value='';
 for(const id of ids){const o=add(sel,'option',name(id));o.value=id;}sel.value=athlete;
 sel.onchange=()=>{athlete=sel.value;chosen=[];report=null;render();};
 for(const p of data.analytics.filter(x=>x.athletes.includes(athlete))){
  const l=add(s,'label',''),c=add(l,'input','');c.type='checkbox';c.checked=chosen.includes(p.session);c.disabled=busy;l.append(document.createTextNode(' '+p.date));c.onchange=()=>{chosen=c.checked?[...chosen,p.session]:chosen.filter(x=>x!==p.session);report=null;render();};
 }
 const go=add(s,'button','Analyze selected practices');go.disabled=busy||!athlete||!chosen.length||chosen.length>30;go.onclick=analyze;
 if(!report)return;
 add(s,'p',report.sessionCount+' practices reviewed · '+report.excludedRecords+' missing or non-comparable records excluded');
 if(!report.series.length)add(s,'p','No comparable measured results for this selection.');
 for(const g of report.series){
  const card=add(s,'section','');add(card,'h3',g.label+' · '+g.unit);add(card,'p',[g.method,g.protocol,g.implement?g.implement.mass+' '+g.implement.unit+' implement':null,g.approach?g.approach.steps+' approach steps':null,g.mode,g.checkpoints?.join(' / ')].filter(Boolean).join(' · '));
  const fmt=v=>g.unit==='ms'?(v/1000).toFixed(3)+' s':Number(v.toFixed(3))+' '+g.unit;
  add(card,'p','Best recorded: '+fmt(g.best)+' · '+g.measurements+' measurements');
  if(g.change!==null)add(card,'p','First to latest session best: '+(g.change>0?'+':'')+fmt(g.change)+' ('+(g.lowerIsBetter?'lower is better':'higher is better')+')');
  else add(card,'p','More comparable sessions needed for a change estimate.');
  const t=add(card,'table',''),head=add(t,'thead',''),tr=add(head,'tr','');for(const text of ['Date','Best','Mean','N']){const h=add(tr,'th',text);h.scope='col';}
  const body=add(t,'tbody','');for(const p of g.points){const r=add(body,'tr','');for(const text of [p.date,fmt(p.best),fmt(p.mean),String(p.count)])add(r,'td',text);}
 }
}
async function refresh(){if(busy)return;busy=true;report=null;render();try{const r=await fetch('/api/coach-dashboard');if(!r.ok)throw Error();data=await r.json();athlete='';chosen=[];status('Dashboard up to date.');}catch{data=null;status('Dashboard unavailable.');}finally{busy=false;render();}}
async function analyze(){if(busy)return;busy=true;report=null;render();try{const r=await fetch('/api/coach-performance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({athlete,sessions:chosen})});if(!r.ok)throw Error();report=await r.json();status('Performance report ready.');}catch{status('Report held. Refresh to check current access.');}finally{busy=false;render();}}
$('refresh').onclick=refresh;refresh();
