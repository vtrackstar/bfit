"""Isolated presentation experiment; preserve the exact source and all data contracts."""
import hashlib,json,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/"technical/advanced-tracking"
def patch(s,a,b):
    if s.count(a)!=1:raise ValueError("presentation anchor drift: "+a[:60])
    return s.replace(a,b)
def build(dest):
    dest=Path(dest)
    m=json.loads((ROOT/"technical/backend/advanced-workout-runtime-manifest.json").read_text())
    assert m["productionAdmission"] is False and m["sourceCommit"]=="35793e5feb085106e4875ae6acee93d96a650d5e"
    for name,digest in m["files"].items():
        raw=(ROOT/name).read_bytes()
        assert hashlib.sha1(("blob "+str(len(raw))+"\0").encode()+raw).hexdigest()==digest,name
    shutil.copytree(SOURCE,dest,ignore=shutil.ignore_patterns("__pycache__"))
    p=dest/"complex-offline-ui.fixture.mjs";s=p.read_text()
    s=patch(s,"' commands acknowledged'","' workout entries synced'")
    s=patch(s," const drafts=envelope.drafts??[];", """ const drafts=envelope.drafts??[];
 const changedForms=[];
 const allowLeave=(except=null)=>!changedForms.some(x=>x.form!==except&&x.changed())||
  window.confirm('You have unsaved changes. Leave without saving those changes? Saved drafts and recorded results will stay on this device. Choose Cancel to return and save your entry.');
 """)
    s=patch(s,"()=>onSelect(s.sessionId)","()=>{if(s.sessionId!==selectedPacket.sessionId&&allowLeave())onSelect(s.sessionId);}")
    s=patch(s,"()=>append('close',{completion:'completed'})","()=>{if(allowLeave())append('close',{completion:'completed'});}")
    s=patch(s,"()=>append('close',{completion:'partial'})","()=>{if(allowLeave())append('close',{completion:'partial'});}")
    s=patch(s,"button('Reconnect and reopen',reopen)","button('Reconnect and reopen',()=>{if(allowLeave())reopen();})")
    s=patch(s,"()=>act(sync,'Training day synchronized.')","()=>{if(allowLeave())act(sync,'Training day synchronized.');}")
    s=patch(s,"Unsaved typing is not retained.","Unsaved typing is not retained. Save unfinished entries before leaving; pausing for safety is always available.")
    s=patch(s,"' bouts recorded locally'","' efforts saved on this device'")
    s=patch(s,"'Qualifying strength set (0 or 1)'","'Count toward strength training (0 or 1)'")
    s=patch(s,"'Qualifying hypertrophy set (0 or 1)'","'Count toward muscle-building training (0 or 1)'")
    # The native selected session remains the only active workout. The day list is a
    # disclosure, not a new route, cursor, persisted preference or workout authority.
    s=patch(s," n.append(sessionNav);",""" const selectedCommands=commands.filter(x=>x.sessionId===selectedPacket.sessionId);
 const activeSelected=(selectedPacket.wasStarted||selectedCommands.some(x=>x.type==='start'))&&!selectedCommands.some(x=>x.type==='close')&&!locked&&!p.paused.includes(selectedPacket.sessionId);
 const dayOverview=el('details',null,{class:'focused-day-overview'});
 dayOverview.open=!activeSelected;
 dayOverview.append(el('summary','Training day overview · '+p.packets.length+' sessions'),sessionNav);
 n.append(dayOverview);""")
    s=patch(s," const section=el('section');", """ const section=el('section',null,{class:'focused-session'});
 const first=s.sequence.findIndex(t=>!c.some(x=>x.type==='record'&&x.lineId===t.lineId&&x.bout===t.bout));
 const recorded=c.filter(x=>x.type==='record').length;
 section.append(el('p',recorded+' of '+s.sequence.length+' efforts recorded',{class:'focused-progress'}));""")
    s=patch(s,"  const step=el('section',null,{class:'complex-workout-step'});step.append(el('h4','Step '+(i+1)+' · '+l.raw),el('p',l.basis+' · bout '+t.bout+(t.round?' · round '+t.round:'')));", """  const step=el('details',null,{class:'complex-workout-step'});
  step.open=i===first&&!closed&&started&&!locked&&!paused||!!draft;
  step.append(el('summary','Step '+(i+1)+' · '+l.raw+(r?' · Saved':draft?' · Draft saved':'')),el('p',l.basis+' · effort '+t.bout+(t.round?' · round '+t.round:'')));""")
    s=patch(s,"   const inputs=fields.map(x=>{", """   // The reviewed template is authoritative. Only explicitly optional,
   // familiar extra metrics are tucked away. Unknown and required stay visible.
   // Reviewed modality defaults: exposure/primary outcome fields remain visible.
   // In particular, endurance rest is part of the work/recovery prescription.
   const extrasByKind={
    strength:['rpe','heart_rate','rest'], sprint:['rpe','heart_rate','wind','run_in','approach_steps'],
    endurance:['rpe','heart_rate'], jump:['rpe','wind','approach_steps'],
    plyometric:['rpe','heart_rate'], mobility:['rpe','heart_rate'],
    isometric:['rpe','heart_rate'], throw:['rpe','wind'], skill:['rpe','heart_rate'],
    circuit:['rpe','heart_rate'], agility:['rpe','heart_rate'], other:['rpe','heart_rate']
   };
   const extraKeys=new Set(extrasByKind[l.kind]??[]);
   const extra=el('details',null,{class:'focused-advanced'});
   const optional=fields.filter(x=>x.required===false&&extraKeys.has(x.key));
   extra.append(el('summary','Advanced options ('+optional.length+' optional '+(optional.length===1?'measurement':'measurements')+')'));
   extra.append(el('p','Show extra tracking if useful. Leaving these blank does not record a zero. Required measurements and the main results for this exercise stay visible.'));
   // This is a presentation preference only: fixed modality vocabulary,
   // no account identifiers, exercise history, metrics or storage of drafts.
   const kinds=new Set(['strength','sprint','endurance','jump','plyometric','mobility','isometric','throw','skill','circuit','agility','other']);
   const prefKey=kinds.has(l.kind)?'bfit-fixture-ux-advanced-v1:'+l.kind:null;
   let preferred=false;
   try{preferred=prefKey!==null&&localStorage.getItem(prefKey)==='open';}catch{}
   extra.open=preferred||optional.some(x=>draft?.values[x.key]!==undefined&&draft.values[x.key]!=='');
   if(prefKey&&optional.length){
    const pref=el('div',null,{class:'focused-preference'});
    const info=el('p','Applies to this workout type on this browser only. Required measurements stay visible.');
    const feedback=el('p','',{role:'status'});
    const remember=button('Show advanced options by default',()=>{try{localStorage.setItem(prefKey,'open');feedback.textContent='Preference saved for future '+l.kind+' workouts on this browser.';}catch{feedback.textContent='Preference could not be saved. You can still open options manually.';}});
    const reset=button('Reset to recommended defaults',()=>{try{localStorage.removeItem(prefKey);feedback.textContent='Recommended defaults restored for future '+l.kind+' workouts. Current entries are unchanged.';}catch{feedback.textContent='Preference could not be reset. Current entries are unchanged.';}});
    pref.append(info,remember,reset,feedback);extra.append(pref);
   }
   const inputs=fields.map(x=>{""")
    s=patch(s,"lab.append(v);f.append(lab);return [x.key,v];});","lab.append(v);(optional.includes(x)?extra:f).append(lab);return [x.key,v];});\n   if(optional.length)f.append(extra);")
    s=patch(s,"   f.addEventListener('submit',e=>{e.preventDefault();", """   const currentValues=()=>JSON.stringify([status.value,...inputs.map(([k,v])=>[k,v.value])]);
   const initialValues=currentValues();
   changedForms.push({form:f,changed:()=>currentValues()!==initialValues});
   f.addEventListener('submit',e=>{e.preventDefault();if(!allowLeave(f))return;""")
    s=patch(s,"()=>mutate('save-draft',{draft:","()=>{if(allowLeave(f))mutate('save-draft',{draft:")
    s=patch(s,"'Unfinished entry saved locally.')),el('button'","'Unfinished entry saved locally.');}),el('button'")
    s=patch(s,"   if(timerStore)mountOfflineTimer({section:step,", """   if(timerStore){const timer=el('details',null,{class:'focused-timer'});timer.append(el('summary','Optional timer'));step.append(timer);mountOfflineTimer({section:timer,""")
    s=patch(s,"allowDelete:false});", """allowDelete:false});
    const timerStatus=timer.querySelector('#offline-timer-status-'+(i+1)),timerSummary=timer.querySelector('summary');
    if(timerStatus&&timerSummary){
     const showTimerStatus=()=>{timerSummary.textContent='Optional timer · '+timerStatus.textContent;};
     showTimerStatus();
     const observer=new MutationObserver(()=>{if(timer.isConnected)showTimerStatus();else observer.disconnect();});
     observer.observe(timerStatus,{childList:true,characterData:true,subtree:true});
    }
   }""")
    # Keep original submit handlers, all inputs and all commands. Do not
    # automatically close an expanded step (unsaved text stays in its DOM).
    p.write_text(s)
    css=dest/"unified-workout.fixture.css"
    css.write_text(css.read_text()+"""
:root{color-scheme:dark;--paper:#0e151b;--ink:#eff5f9;--muted:#b7c7d4;--edge:#425464;--accent:#b5eacb;--on:#123c29}
body{background:var(--paper)}.card{background:#18232c}.complex-workout-step{border:1px solid var(--edge);border-radius:10px;margin:8px 0;padding:8px 12px}.complex-workout-step>summary{font-weight:650}.focused-advanced,.focused-timer{grid-column:1/-1;border:1px solid var(--edge);border-radius:8px;padding:4px 10px;margin:6px 0}.focused-advanced summary,.focused-timer summary{color:var(--accent);font-weight:650}.focused-advanced label{margin:8px 0}.focused-preference{border-top:1px solid var(--edge);margin:8px 0;padding:8px 0}.focused-preference p{font-size:.9rem;color:var(--muted)}.focused-preference button{width:100%;font-size:.9rem}.focused-progress{font-weight:700;color:var(--accent)}.complex-result-form button[type=submit]{background:var(--accent);color:var(--on);font-weight:700}.complex-session-nav{grid-template-columns:repeat(auto-fit,minmax(min(100%,120px),1fr))} .complex-session-choice button{font-size:.875rem}.focused-day-overview{border:1px solid var(--edge);border-radius:10px;padding:8px 12px;margin:8px 0}.focused-day-overview>summary{font-weight:700;cursor:pointer;min-height:44px;display:list-item;align-content:center}
""")
    # Run the exact existing expanded athletic journey against this UI variant,
    # changing only how a collapsed result is opened and the progress label.
    check=dest/"check_expanded_athletic_offline_browser.py"
    t=check.read_text()
    t=patch(t,"                    page.get_by_label(f'Complex result status {i}',exact=True).select_option(status)", """                    step=page.locator('.complex-workout-step').nth(i-1)
                    if step.get_attribute('open') is None:step.locator('summary').first.click()
                    for k in values:
                        field=page.get_by_label(f'Complex {k} {i}',exact=True)
                        assert field.is_visible(),f'core field hidden: {k}'
                    page.get_by_label(f'Complex result status {i}',exact=True).select_option(status)""")
    t=patch(t,"                def choose(i):page.get_by_role('button',name=f'Session {i} —',exact=False).click()", """                def choose(i):
                    overview=page.locator('.focused-day-overview')
                    if overview.get_attribute('open') is None:overview.locator(':scope > summary').click()
                    page.get_by_role('button',name=f'Session {i} —',exact=False).click()""")
    t=t.replace("0 of 15 commands acknowledged","0 of 15 workout entries synced")
    check.write_text(t)
    # Existing complex timer and interval journey: only adapt navigation and copy.
    timercheck=dest/"check_complex_offline_ui_browser.py"
    t=timercheck.read_text()
    t=patch(t,"                def click(label):page.get_by_role('button',name=label,exact=True).click()", """                def click(label):
                    target=page.get_by_role('button',name=label,exact=True,include_hidden=True)
                    if not target.is_visible():
                        ancestors=target.locator('xpath=ancestor::details')
                        for index in reversed(range(ancestors.count())):
                            panel=ancestors.nth(index)
                            if panel.get_attribute('open') is None:panel.locator(':scope > summary').click()
                    target.click()""")
    t=patch(t,"                expect(page.get_by_text('completed · reps: 5 repetitions',exact=False)).to_be_visible()", """                page.locator('.complex-workout-step').first.locator(':scope > summary').click()
                expect(page.get_by_text('completed · reps: 5 repetitions',exact=False)).to_be_visible()""")
    t=patch(t,"                result(1,{'elapsed':29,'rest':61})", """                assert page.get_by_label('Complex elapsed 1',exact=True).is_visible()
                assert page.get_by_label('Complex rest 1',exact=True).is_visible()
                result(1,{'elapsed':29,'rest':61})""")
    t=patch(t,"                result(1,{'jump_mark':5.6})", """                expect(page.locator('.focused-timer > summary').first).to_contain_text('Running')
                result(1,{'jump_mark':5.6})""")
    t=patch(t,"                def choose(i):page.get_by_role('button',name=f'Session {i} —',exact=False).click()", """                def choose(i):
                    overview=page.locator('.focused-day-overview')
                    if overview.get_attribute('open') is None:overview.locator(':scope > summary').click()
                    page.get_by_role('button',name=f'Session {i} —',exact=False).click()""")
    t=t.replace("0 of 12 commands acknowledged","0 of 12 workout entries synced")
    timercheck.write_text(t)
    changed={p.name,css.name,check.name,timercheck.name}
    for file in SOURCE.iterdir():
        if file.is_file() and file.name not in changed:assert file.read_bytes()==(dest/file.name).read_bytes(),file.name
    print("FOCUSED_PRESENTATION_BUILD_PASS; original_runtime_unchanged=true; fixture_only=true")
