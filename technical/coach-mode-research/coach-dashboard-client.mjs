const $=id=>document.getElementById(id),add=(p,t,v)=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e;};
let data=null,busy=false,report=null,athlete='',group='',chosen=[],mode='athlete',pendingSave=null;
const names={'fixture-a':'Alex','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey','fixture-e':'Taylor'},name=x=>names[x]??x;
const status=x=>$('status').textContent=x;
function section(p,t,id){const s=add(p,'section',''),h=add(s,'h2',t);h.id=id;s.setAttribute('aria-labelledby',id);return s;}
function plot(parent,g,fmt,isGroup){
 const values=g.points.map(p=>isGroup?p.mean:p.best),valid=values.filter(Number.isFinite);if(!valid.length)return;
 const low=Math.min(...valid),high=Math.max(...valid),span=high-low||Math.max(1,Math.abs(high)*.02),min=low-span*.1,max=high+span*.1+(high===low?span:0);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 320 150');svg.setAttribute('role','img');svg.setAttribute('aria-label',g.label+' '+(isGroup?'mean of athlete bests':'session best')+'; exact values in table below');svg.classList.add('performance-plot');
 const el=(tag,attrs,text)=>{const x=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);if(text!==undefined)x.textContent=text;svg.append(x);return x;};
 const X=i=>55+(g.points.length===1?120:i*250/(g.points.length-1)),Y=v=>120-(v-min)/(max-min)*100;
 for(const v of [min,max]){el('line',{x1:55,x2:305,y1:Y(v),y2:Y(v),stroke:'currentColor','stroke-opacity':'.2'});el('text',{x:50,y:Y(v)+4,'text-anchor':'end',fill:'currentColor','font-size':10},fmt(v));}
 let previous=null;
 values.forEach((v,i)=>{if(!Number.isFinite(v)){previous=null;return;}const x=X(i),y=Y(v);if(previous&&!isGroup)el('line',{x1:previous.x,y1:previous.y,x2:x,y2:y,stroke:'currentColor','stroke-width':2});el('circle',{cx:x,cy:y,r:4,fill:'currentColor'});previous={x,y};});
 el('text',{x:55,y:142,fill:'currentColor','font-size':10},g.points[0].date.slice(5));if(g.points.length>1)el('text',{x:305,y:142,fill:'currentColor','font-size':10,'text-anchor':'end'},g.points.at(-1).date.slice(5));parent.append(svg);
}
const selection=()=>mode==='team'?{team:true,sessions:chosen}:mode==='group'?{group,sessions:chosen}:{athlete,sessions:chosen};
const eligible=p=>mode==='team'?p.wholeTeam:mode==='group'?p.groups?.some(g=>g.id===group):p.athletes.includes(athlete);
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
 const modeLabel=add(s,'label','Analysis type');modeLabel.htmlFor='analysis-mode';const m=add(s,'select','');m.id='analysis-mode';for(const [v,t] of [['athlete','Individual athlete'],['group','Training group'],['team','Whole team']]){const o=add(m,'option',t);o.value=v;}m.value=mode;m.disabled=busy;m.onchange=()=>{mode=m.value;chosen=[];report=null;render();};
 const groupOptions=[...new Map(data.analytics.flatMap(p=>p.groups??[]).map(g=>[g.id,g.label]))];
 if(mode!=='team'){
 const label=add(s,'label',mode==='group'?'Training group':'Athlete');label.htmlFor='athlete';const sel=add(s,'select','');sel.id='athlete';sel.disabled=busy;const blank=add(sel,'option','Choose athlete');blank.value='';blank.textContent=mode==='group'?'Choose group':'Choose athlete';
 for(const id of (mode==='group'?groupOptions.map(g=>g[0]):ids)){const o=add(sel,'option',mode==='group'?groupOptions.find(g=>g[0]===id)[1]:name(id));o.value=id;}sel.value=mode==='group'?group:athlete;
 sel.onchange=()=>{if(mode==='group')group=sel.value;else athlete=sel.value;chosen=[];report=null;render();};
 }
 const available=data.analytics.filter(eligible);add(s,'p',mode!=='team'&&!(mode==='group'?group:athlete)?'Choose '+(mode==='group'?'a training group':'an athlete')+' to see eligible practices.':available.length?chosen.length+' of '+available.length+' eligible practices selected (maximum 30).':'No approved practices are available for this selection.');
 if(available.length){const selectAll=add(s,'button','Select up to 30 eligible practices');selectAll.type='button';selectAll.disabled=busy;selectAll.onclick=()=>{chosen=available.slice(0,30).map(p=>p.session);report=null;render();};const clear=add(s,'button','Clear practice selection');clear.type='button';clear.disabled=busy||!chosen.length;clear.onclick=()=>{chosen=[];report=null;render();};}
 for(const p of available){
  const l=add(s,'label',''),c=add(l,'input','');c.type='checkbox';c.checked=chosen.includes(p.session);c.disabled=busy||chosen.length>=30&&!c.checked;l.append(document.createTextNode(' '+p.date));c.onchange=()=>{chosen=c.checked?[...chosen,p.session]:chosen.filter(x=>x!==p.session);report=null;render();};
 }
 const go=add(s,'button','Analyze selected practices');go.disabled=busy||mode!=='team'&&!(mode==='group'?group:athlete)||!chosen.length||chosen.length>30;go.onclick=analyze;
 if(data.presets?.length){add(s,'h3','Saved analyses');for(const p of data.presets){const row=add(s,'div','');const use=add(row,'button','Use '+p.label);use.disabled=busy;use.onclick=()=>usePreset(p.id);const details=add(row,'details','');add(details,'summary','Manage '+p.label);const del=add(details,'button','Delete '+p.label);del.disabled=busy;del.onclick=()=>deletePreset(p.id);}}
 if(pendingSave){const retry=add(s,'button','Retry saving analysis');retry.disabled=busy;retry.onclick=()=>savePreset(pendingSave);}
 if(!report)return;
 const isGroup=Object.hasOwn(report,'group')||report.team===true;if(isGroup)add(s,'p','Group means weight each athlete’s best equally. Rosters can change; these are not paired improvement estimates.');
 const l=add(s,'label','Save analysis as');l.htmlFor='analytics-label';const input=add(s,'input','');input.id='analytics-label';input.maxLength=80;input.disabled=busy||!!pendingSave;
 const save=add(s,'button','Save analysis');save.disabled=busy||!!pendingSave;save.onclick=()=>{if(!input.value.trim()){status('Enter an analysis name.');return;}savePreset({id:'fixture-analysis-'+crypto.randomUUID(),label:input.value.trim(),selection:selection()});};
 const dl=add(s,'button','Download longitudinal CSV');dl.disabled=busy;dl.onclick=download;
 add(s,'p',report.sessionCount+' practices reviewed · '+report.excludedRecords+' missing or non-comparable records excluded');
 if(!report.series.length)add(s,'p','No comparable measured results for this selection.');
 for(const g of report.series){
  const card=add(s,'section','');add(card,'h3',g.label+' · '+g.unit);add(card,'p',[g.method,g.protocol,g.implement?g.implement.mass+' '+g.implement.unit+' implement':null,g.approach?g.approach.steps+' approach steps':null,g.mode,g.checkpoints?.join(' / ')].filter(Boolean).join(' · '));
  const fmt=v=>v===null?'Not recorded':g.unit==='ms'?(v/1000).toFixed(3)+' s':Number(v.toFixed(3))+' '+g.unit;
  if(!isGroup)add(card,'p','Best recorded: '+fmt(g.best)+' · '+g.measurements+' measurements');else add(card,'p',g.measurements+' measurements across selected sessions');
  plot(card,g,fmt,isGroup);
  if(g.change!==null)add(card,'p','First to latest session best: '+(g.change>0?'+':'')+fmt(g.change)+' ('+(g.lowerIsBetter?'lower is better':'higher is better')+')');
  else if(!isGroup)add(card,'p','More comparable sessions needed for a change estimate.');
  const t=add(card,'table',''),head=add(t,'thead',''),tr=add(head,'tr','');for(const text of ['Date','Best',isGroup?'Mean best':'Mean',isGroup?'Athletes':'N']){const h=add(tr,'th',text);h.scope='col';}
  const body=add(t,'tbody','');for(const p of g.points){const r=add(body,'tr','');for(const text of [p.date,fmt(p.best),fmt(p.mean),isGroup?p.count+' / '+p.athletes:String(p.count)])add(r,'td',text);}
 }
}
async function refresh(){if(busy)return;busy=true;report=null;render();try{const r=await fetch('/api/coach-dashboard');if(!r.ok)throw Error();data=await r.json();athlete='';group='';chosen=[];status('Dashboard up to date.');}catch{data=null;status('Dashboard unavailable.');}finally{busy=false;render();}}
async function analyze(){if(busy)return;busy=true;report=null;render();try{const r=await fetch('/api/coach-performance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(selection())});if(!r.ok)throw Error();report=await r.json();status('Performance report ready.');}catch{status('Report held. Refresh to check current access.');}finally{busy=false;render();}}
async function download(){if(busy||!report)return;busy=true;render();try{const r=await fetch('/api/coach-performance-export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(selection())});if(!r.ok)throw Error();const {csv}=await r.json(),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='bfit-performance.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('CSV ready.');}catch{report=null;status('Export held. Refresh to check current access.');}finally{busy=false;render();}}
async function presetRequest(route,payload){const r=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error('held');return r.json();}
async function savePreset(payload){if(busy||pendingSave&&pendingSave!==payload)return;pendingSave=payload;busy=true;render();try{const x=await presetRequest('analytics-preset-save',payload);data.presets=x.presets;pendingSave=null;status(x.receipt.retry?'Already saved.':'Analysis saved.');}catch{status('Save not confirmed. Retry or refresh access.');}finally{busy=false;render();}}
async function usePreset(id){if(busy||pendingSave)return;busy=true;report=null;render();try{const x=await presetRequest('analytics-preset-use',{id});mode=x.selection.team?'team':x.selection.group?'group':'athlete';group=x.selection.group??'';athlete=x.selection.athlete??'';chosen=x.selection.sessions;report=x.report;status('Performance report ready.');}catch{status('Saved analysis held. Refresh to check access.');}finally{busy=false;render();}}
async function deletePreset(id){if(busy||pendingSave)return;busy=true;render();try{const x=await presetRequest('analytics-preset-delete',{id});data.presets=x.presets;status('Analysis removed.');}catch{status('Unable to remove analysis.');}finally{busy=false;render();}}
$('refresh').onclick=refresh;refresh();
