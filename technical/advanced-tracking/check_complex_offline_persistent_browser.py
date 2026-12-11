"""Actual browser IndexedDB + loopback SQLite mixed workout qualification; fictional only."""
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from durable_workspace_server_fixture import create_server

DATE='2027-09-03'
def seed(journal,token):
    def add(kind,**kw):
        v=journal.read(token)['version']
        journal.append(token,dict(id=f'fixture-mixed-seed-{v}',epoch=1,expectedVersion=v,type=kind,**kw))
    add('save-day',date=DATE,raw='Session 1: Jumps\n2 x 3 jumps from 8 steps\nSession 2: Strength\nSquat 2x5 @60 kg total\nSession 3: Run\n3 x (30s hard / 60s walk); omit final recovery')
    add('review-day',date=DATE,resolutions=[])
    lines=[l for s in journal.report(token,date=DATE)['day']['source']['review']['candidate']['sessions'] for b in s['blocks'] for l in b['lines']]
    rows=[
        dict(exercise='fixture-long-jump',quality='jump-technique',setup=dict(event='long-jump',surface='fixture-runway',approachSteps=8,measurement='tape')),
        dict(exercise='fixture-squat',quality='strength',setup=dict(sourceExercise='squat',equipment='fixture-barbell',target='fixture-squat-strength',setType='working',loadConvention='total-external')),
        dict(exercise='fixture-run',quality='conditioning',setup=dict(surface='fixture-track',effortReference='perceived-effort',recovery='walk',finalRecovery=False))]
    add('assign-day',date=DATE,confirmed=True,rows=[dict(**r,draftLineId=l['id'],role='develop',basis='total',confirmed=True) for r,l in zip(rows,lines)])

SETUP="""async (device)=>{
 const {createComplexOfflineStore}=await import('/complex-offline-store.fixture.mjs');
 const {createOfflineBatchStore}=await import('/offline-workout-batch.fixture.mjs');
 const {createWorkspaceOutbox}=await import('/workspace-outbox.fixture.mjs');
 const {syncComplexPackage}=await import('/complex-offline-sync.fixture.mjs');
 const scope={tenant:'fixture-team',subject:'fixture-owner',device,epoch:1};
 const headers={'X-Fixture-Nonce':document.querySelector('meta[name=fixture-nonce]').content};
 const transport={async read(date){
  const r=await fetch('/fixture/report?date='+date,{headers,cache:'no-store'});if(!r.ok)throw Error('read');return r.json();
 },async append(c){
  const r=await fetch('/fixture/command',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(c),cache:'no-store'});
  if(!r.ok&&r.status!==409)throw Error('append');return r.json();
 }};
 window.now=100000;
 window.store=createComplexOfflineStore(scope,{clock:()=>window.now});
 window.single=createOfflineBatchStore(scope,{clock:()=>window.now});
 window.online=createWorkspaceOutbox(scope);
 window.transport=transport;
 window.act=async(type,fields={})=>{const e=await store.read();return store.apply({type,packageId:e.package?.packageId,expectedRevision:e.revision,...fields});};
 window.sync=()=>syncComplexPackage({store,transport,confirmed:true});
 window.reject=async(fn)=>{try{await fn();return false;}catch{return true;}};
}"""
def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'complex.sqlite',fictional=True)
        seed(journal,token)
        start=journal.read(token)['version']
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                engine=os.environ.get('BFIT_BROWSER','chromium')
                browser=getattr(p,engine).launch()
                ctx=browser.new_context(viewport={'width':390,'height':844})
                a=ctx.new_page();b=ctx.new_page();d=ctx.new_page()
                def setup(page,device):
                    page.goto(url);page.evaluate(SETUP,device)
                setup(a,'fixture-complex-device');setup(b,'fixture-complex-device');setup(d,'fixture-other-device')
                for page in (a,d):
                    page.evaluate("""async()=>{const r=await transport.read('2027-09-03');await act('prepare',{report:r,sessionIds:r.day.workout.sessions.map(s=>s.id),packageId:'fixture-mixed-package'});}""")
                assert b.evaluate("async()=> (await store.read()).package.packets.length")==3
                assert a.evaluate("""async()=>{const r=await transport.read('2027-09-03');return await reject(()=>single.apply({type:'download',report:r,sessionId:r.day.workout.sessions[0].id,now}));}""")
                assert b.evaluate("""async()=>{const p=(await store.read()).package;return await reject(()=>online.reserve(p.date,{type:'pause',date:p.date,id:'fixture-blocked-online',epoch:1,expectedVersion:p.baseVersion}));}""")
                assert a.evaluate("async()=>await reject(()=>single.timer({type:'read',timerId:'fixture-disabled-timer'}))")
                old=b.evaluate("async()=>await store.read()")
                a.evaluate("async()=>await act('pause-day')")
                assert b.evaluate("""async old=>await reject(()=>store.apply({type:'resume-day',packageId:old.package.packageId,expectedRevision:old.revision,confirmed:true}))""",old)
                assert b.evaluate("""async()=>{const p=(await store.read()).package;return await reject(()=>act('append',{sessionId:p.packets[0].sessionId,id:'fixture-paused',kind:'start',fields:{}}));}""")
                a.evaluate("async()=>await act('resume-day',{confirmed:true})")
                a.evaluate("""async()=>{const p=(await store.read()).package;for(const [i,s] of p.packets.entries())await act('append',{sessionId:s.sessionId,id:'fixture-start-'+i,kind:'start',fields:{}});}""")
                a.evaluate("async()=>{window.now=99999;await store.read();}")
                assert b.evaluate("async()=> (await store.read()).clockHeld")
                assert b.evaluate("""async()=>{const p=(await store.read()).package;return await reject(()=>act('append',{sessionId:p.packets[0].sessionId,id:'fixture-clock-blocked',kind:'record',fields:{lineId:p.packets[0].lines[0].id,bout:1,status:'completed',values:{jump_mark:5.6},correctionId:null}}));}""")
                b.evaluate("async()=>await act('review-clock',{confirmed:true})")
                b.evaluate("""async()=>{
                  const p=(await store.read()).package,[j,l,r]=p.packets;
                  const add=(s,bout,values,id)=>act('append',{sessionId:s.sessionId,id,kind:'record',fields:{lineId:s.lines[0].id,bout,status:'completed',values,correctionId:null}});
                  await add(j,1,{jump_mark:5.6},'fixture-jump');
                  await add(l,1,{reps:5,load:60,strength_direct_set:1},'fixture-lift1');
                  await add(r,1,{elapsed:29,rest:61},'fixture-run1');
                  await add(r,2,{elapsed:30,rest:60},'fixture-run2');
                  if(!await reject(()=>add(r,3,{elapsed:31,rest:60},'fixture-bad-rest')))throw Error('unexpected final recovery');
                  await add(r,3,{elapsed:31},'fixture-run3');
                  await add(l,2,{reps:5,load:61,strength_direct_set:1},'fixture-lift2');
                  for(const [i,s] of p.packets.entries())await act('append',{sessionId:s.sessionId,id:'fixture-close-'+i,kind:'close',fields:{completion:i===0?'partial':'completed'}});
                }""")
                assert journal.read(token)['version']==start
                b.reload();b.evaluate(SETUP,'fixture-complex-device')
                assert b.evaluate("async()=> (await store.read()).package.entries.length")==12
                server.fixture_service_unavailable=True
                assert b.evaluate("async()=>await sync()")['status']=='held'
                assert journal.read(token)['version']==start
                server.fixture_service_unavailable=False
                server.fixture_lose_next_receipt=True
                assert b.evaluate("async()=>await sync()")['status']=='held'
                assert journal.read(token)['version']==start+1
                assert b.evaluate("async()=> (await store.read()).package.receipts.length")==0
                assert a.evaluate("async()=>await sync()")['status']=='synced'
                assert b.evaluate("async()=> (await store.read()).package")==None
                assert journal.read(token)['version']==start+12
                result=journal.report(token,date=DATE)
                assert len(result['ledger']['attemptHeads'])==6
                metrics={m['measure']:m['actualKnownSubtotal'] for m in result['day']['workload']['metrics']}
                assert metrics['strength_direct_sets']==2 and metrics['conditioning_work']==90 and metrics['conditioning_rest']==121
                d.evaluate("""async()=>{const p=(await store.read()).package;await act('append',{sessionId:p.packets[0].sessionId,id:'fixture-other-start',kind:'start',fields:{}});}""")
                assert d.evaluate("async()=>await sync()")==dict(status='conflict',accepted=0,pending=1)
                assert d.evaluate("async()=> (await store.read()).package.entries.length")==1
                # Three-way ownership race in a fresh scope.
                setup(d,'fixture-race-complex')
                race=d.evaluate("""async()=>{const r=await transport.read('2027-09-01'),sid=r.day.workout.sessions[0].id;
                 const results=await Promise.allSettled([
                  act('prepare',{report:r,sessionIds:[sid],packageId:'fixture-race'}),
                  single.apply({type:'download',report:r,sessionId:sid,now}),
                  online.reserve(r.day.date,{type:'pause',date:r.day.date,id:'fixture-race-online',epoch:1,expectedVersion:r.version})]);
                 return results.filter(x=>x.status==='fulfilled').length;
                }""")
                assert race==1
                ctx.close();browser.close()
            print(f'{engine}: complex persistence, two-tab safety, mixed actuals, exact retry, stale-device conflict and three-way ownership passed')
        finally:
            server.fixture_service_unavailable=False
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
