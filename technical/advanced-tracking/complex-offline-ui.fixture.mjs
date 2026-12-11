import {mountOfflineTimer} from './offline-guidance-timer-ui.fixture.mjs';
// Synthetic multi-session offline screen, not a production feature flag or authorization.
export function renderComplexOffline({envelope,out,el,button,card,act,apply,sync,reopen,offlineShell,selected,onSelect,timerStore}){
 const labels={reps:'Repetitions',load:'Load',elapsed:'Elapsed time',rest:'Recovery time',hold:'Hold time',distance:'Distance',contacts:'Ground contacts',jump_mark:'Jump mark',wind:'Wind',strength_direct_set:'Qualifying strength set (0 or 1)',hypertrophy_direct_set:'Qualifying hypertrophy set (0 or 1)',timed_zone:'Timed zone distance',run_in:'Run-in distance',rpe:'Perceived effort'};
 const p=envelope.package,commands=p.entries.map(e=>e.command),n=card('Downloaded training day — offline logging');
 const expired=Date.now()<p.downloadedAt||Date.now()>p.downloadedAt+86400000||envelope.lastObservedAt>p.downloadedAt+86400000;
 const drafts=envelope.drafts??[];
 const locked=p.sealed||expired||envelope.clockHeld||envelope.dayPaused;
 const selectedPacket=p.packets.find(s=>s.sessionId===selected)??p.packets[0];
 const mutate=(type,fields={},success='Saved locally.')=>act(()=>apply(type,fields),success);
 n.append(el('p',p.date+' · '+p.packets.length+' sessions'),el('p','Saved on this browser. Server acceptance is separate. Use Save unfinished entry before switching sessions or closing. Unsaved typing is not retained.'),
 el('p',p.receipts.length+' of '+p.entries.length+' commands acknowledged',{id:'complex-command-count'}));
 if(drafts.length)n.append(el('p',drafts.length+' unfinished entries saved on this browser. Submit or discard them before synchronization.'));
 if(expired)n.append(el('p','Download expired. Existing entries are retained; reconnect to synchronize.'));
 if(envelope.clockHeld)n.append(el('p','Clock changed. New capture held until reviewed.'),button('Review clock',()=>mutate('review-clock',{confirmed:true}),expired||p.sealed));
 if(!p.sealed)n.append(button(envelope.dayPaused?'Resume training day':'Pause training day',()=>mutate(envelope.dayPaused?'resume-day':'pause-day',envelope.dayPaused?{confirmed:true}:{},envelope.dayPaused?'Day logging resumed.':'Day logging paused.'),envelope.dayPaused&&(expired||envelope.clockHeld)));
 if(envelope.dayPaused)n.append(el('p','Training day paused. Stop affected exercise if pain occurs. Resume is not medical clearance.'));
 if(p.conflict)n.append(el('p','Server conflict. Pending entries retained; no automatic overwrite.'),el('pre',JSON.stringify(commands.slice(p.receipts.length),null,2),{class:'workspace-source'}));
 const sessionNav=el('div',null,{class:'complex-session-nav',role:'group','aria-label':'Downloaded training sessions'});
 for(const [i,s] of p.packets.entries()){
  const c=commands.filter(x=>x.sessionId===s.sessionId),count=c.filter(x=>x.type==='record').length;
  const tab=button('Session '+(i+1)+' — '+s.title,()=>onSelect(s.sessionId));
  tab.setAttribute('aria-pressed',String(s.sessionId===selectedPacket.sessionId));
  const summary=el('div',null,{class:'complex-session-choice'});summary.append(tab,el('p',count+' of '+s.sequence.length+' bouts recorded locally'));sessionNav.append(summary);
 }
 n.append(sessionNav);
 const s=selectedPacket,c=commands.filter(x=>x.sessionId===s.sessionId),started=s.wasStarted||c.some(x=>x.type==='start'),closed=c.some(x=>x.type==='close'),paused=p.paused.includes(s.sessionId);
 const section=el('section');section.append(el('h3',s.title),el('p',closed?'Session closed locally.':started?'Session started locally.':'Session not started.'));
 if(!p.sealed&&!closed)section.append(button(paused?'Resume this session':'Pause this session',()=>mutate(paused?'resume':'pause',{sessionId:s.sessionId,...(paused?{confirmed:true}:{})}),paused&&locked));
 const append=(kind,fields)=>mutate('append',{sessionId:s.sessionId,kind,fields,id:'fixture-'+crypto.randomUUID()},'Workout entry saved locally.');
 if(!started&&!locked&&!paused)section.append(button('Start this session',()=>append('start',{})));
 for(const [i,t] of s.sequence.entries()){
  const l=s.lines.find(x=>x.id===t.lineId),r=c.find(x=>x.type==='record'&&x.lineId===t.lineId&&x.bout===t.bout);
  const draft=drafts.find(d=>d.sessionId===s.sessionId&&d.lineId===l.id&&d.bout===t.bout);
  const step=el('section',null,{class:'complex-workout-step'});step.append(el('h4','Step '+(i+1)+' · '+l.raw),el('p',l.basis+' · bout '+t.bout+(t.round?' · round '+t.round:'')));
  if(r)step.append(el('p',r.status+' · '+Object.entries(r.values).map(([k,v])=>k+': '+v+' '+(l.fields.find(f=>f.key===k)?.unit??'')).join(' · ')));
  else if(started&&!closed&&!locked&&!paused){
   const f=el('form',null,{class:'workspace-fields complex-result-form','aria-label':'Result for step '+(i+1)}),label=el('label','Result status'),status=el('select',null,{'aria-label':'Complex result status '+(i+1)});
   for(const x of ['completed','partial','skipped'])status.append(el('option',x,{value:x}));status.value=draft?.status??'completed';label.append(status);f.append(label);
   const fields=l.fields.filter(x=>!(l.omitLastRest&&t.bout===l.bouts&&x.key==='rest'));
   const inputs=fields.map(x=>{const lab=el('label',(labels[x.key]??x.key.replaceAll('_',' '))+' ('+x.unit+')'),v=el('input',null,{type:'number',step:'any',inputmode:'decimal','aria-label':'Complex '+x.key+' '+(i+1)});v.value=draft?.values[x.key]??'';lab.append(v);f.append(lab);return [x.key,v];});
   f.addEventListener('submit',e=>{e.preventDefault();const values={};if(status.value!=='skipped')for(const [k,v] of inputs)if(v.value!=='')values[k]=Number(v.value);append('record',{lineId:l.id,bout:t.bout,status:status.value,values,correctionId:null});});
   f.append(button('Save unfinished entry '+(i+1),()=>mutate('save-draft',{draft:{sessionId:s.sessionId,lineId:l.id,bout:t.bout,status:status.value,values:Object.fromEntries(inputs.map(([k,v])=>[k,v.value]))}},'Unfinished entry saved locally.')),el('button','Save complex result '+(i+1),{type:'submit'}));step.append(f);
   if(timerStore)mountOfflineTimer({section:step,el,button,store:{timer:a=>timerStore.timer({...a,packageId:p.packageId})},batch:{packet:s},index:i,target:t,timerIdentity:p.packageId+'-timer-'+p.packets.indexOf(s)+'-'+i,allowDelete:false});
  }else step.append(el('p','Not recorded locally.'));
  if(draft){step.append(el('p','Saved unfinished entry.'),button('Discard unfinished entry '+(i+1),()=>{if(window.confirm('Discard this unfinished entry?'))mutate('discard-draft',{sessionId:s.sessionId,lineId:l.id,bout:t.bout,confirmed:true},'Unfinished entry discarded.');}));}
  section.append(step);
 }
 const records=c.filter(x=>x.type==='record');
 if(started&&!closed&&!p.sealed&&!expired&&!envelope.clockHeld&&records.length){
  section.append(button('Finish this session completed',()=>append('close',{completion:'completed'}),drafts.some(d=>d.sessionId===s.sessionId)||records.length!==s.sequence.length||records.some(x=>x.status!=='completed')),button('Finish this session partial',()=>append('close',{completion:'partial'}),drafts.some(d=>d.sessionId===s.sessionId)));
 }
 n.append(section);
 if(!p.entries.length&&!p.sealed)n.append(button('Discard unused training day',()=>mutate('discard-empty',{confirmed:true})));
 if(offlineShell)n.append(button('Reconnect and reopen',reopen));
 else if(p.entries.length&&!p.conflict)n.append(button(p.sealed?'Retry training day synchronization':'Confirm and synchronize training day',()=>act(sync,'Training day synchronized.'),drafts.length>0));
 n.append(el('p','Optional timers are guidance only, not recorded results. Offline corrections are not available.'));
 out.append(n);
}
