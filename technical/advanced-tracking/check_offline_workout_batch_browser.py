"""Fictional offline logging and actual SQLite/IndexedDB coordination."""
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'offline-batch.sqlite',fictional=True)
        # A second assigned day is deliberately prepared before either device reads the shared version.
        date2='2027-09-03'
        def seed(kind,**fields):
            v=journal.read(token)['version']
            journal.append(token,dict(id=f'fixture-travel-seed-{v}',epoch=1,expectedVersion=v,type=kind,**fields))
        seed('save-day',date=date2,raw='Session 1: Strength\nSquat 2x5 @60 kg total')
        seed('review-day',date=date2,resolutions=[])
        l=journal.report(token,date=date2)['day']['source']['review']['candidate']['sessions'][0]['blocks'][0]['lines'][0]
        seed('assign-day',date=date2,confirmed=True,rows=[dict(draftLineId=l['id'],exercise='fixture-squat',role='develop',quality='strength',basis='total',confirmed=True,setup=dict(sourceExercise='squat',equipment='fixture-barbell',target='fixture-quads',setType='working',loadConvention='total-external'))])
        session2=journal.report(token,date=date2)['day']['workout']['sessions'][0]
        session1=journal.report(token,date='2027-09-01')['day']['workout']['sessions'][0]
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch()
                ctx=browser.new_context(viewport={'width':390,'height':844})
                page=ctx.new_page();stale=ctx.new_page()
                def click(page,label):page.get_by_role('button',name=label,exact=True).click()
                def message(page,value):expect(page.locator('#message')).to_have_text(value,timeout=20000)
                def loaded(page):message(page,'Saved records loaded.')
                def local(page):expect(page.get_by_role('heading',name='Downloaded workout — offline logging')).to_be_visible(timeout=20000)
                page.goto(url);loaded(page);stale.goto(url);loaded(stale)
                # The online outbox and offline reservation are mutually exclusive in the actual shared store.
                race=page.evaluate("""async()=>{
                  const {createOfflineBatchStore}=await import('/offline-workout-batch.fixture.mjs');
                  const {createWorkspaceOutbox}=await import('/workspace-outbox.fixture.mjs');
                  const r=await (await fetch('/fixture/report?date=2027-09-01',{headers:{'X-Fixture-Nonce':document.querySelector('meta[name=fixture-nonce]').content}})).json();
                  const scope={...r.scope,device:'fixture-race'},a=createOfflineBatchStore(scope),b=createWorkspaceOutbox(scope);
                  const sessionId=r.day.workout.sessions[0].id,command={id:'fixture-race-command',epoch:1,expectedVersion:r.version,type:'pause',date:r.day.date};
                  const results=await Promise.allSettled([a.apply({type:'download',report:r,sessionId,now:Date.now()}),b.reserve(r.day.date,command)]);
                  return {success:results.filter(x=>x.status==='fulfilled').length,failed:results.filter(x=>x.status==='rejected').length};
                }""")
                assert race==dict(success=1,failed=1)
                click(page,'Prepare offline opening')
                expect(page.locator('#shell-status')).to_have_text('Offline opening prepared on this browser.',timeout=20000)
                v=journal.read(token)['version']
                click(page,'Download session for offline logging');local(page)
                click(page,'Find additional workouts');message(page,'Additional workout search complete.')
                click(page,'Download additional session — '+session2['title']);message(page,'Additional workout downloaded.')
                expect(page.get_by_label('Downloaded session',exact=True)).to_have_value(session2['id'])
                page.get_by_label('Downloaded session',exact=True).select_option(session1['id'])
                click(stale,'Pause sample logging');local(stale)
                assert journal.read(token)['version']==v
                server.fixture_network_available=False;ctx.set_offline(True)
                page.reload();local(page)
                assert page.locator('meta[name="fixture-nonce"]').get_attribute('content')==''
                click(page,'Pause local logging');message(page,'Local logging paused.')
                page.reload();local(page)
                expect(page.get_by_role('button',name='Resume local logging')).to_be_visible()
                assert page.get_by_role('button',name='Start downloaded workout').count()==0
                click(page,'Resume local logging');message(page,'Local logging resumed.')
                click(page,'Start downloaded workout');message(page,'Start saved locally.')
                page.get_by_label('Offline reps 1',exact=True).fill('5')
                page.get_by_label('Offline load 1',exact=True).fill('60')
                page.get_by_label('Offline strength_direct_set 1',exact=True).fill('1')
                page.close();page=ctx.new_page();page.goto(url);local(page)
                expect(page.get_by_role('button',name='Restore local typing')).to_have_count(1)
                click(page,'Restore local typing')
                expect(page.get_by_label('Offline reps 1',exact=True)).to_have_value('5')
                expect(page.get_by_label('Offline load 1',exact=True)).to_have_value('60')
                assert journal.read(token)['version']==v
                click(page,'Save offline result 1');message(page,'Result saved locally — pending synchronization.')
                page.get_by_label('Downloaded session',exact=True).select_option(session2['id'])
                click(page,'Start downloaded workout');message(page,'Start saved locally.')
                for i in (1,2):
                    page.get_by_label(f'Offline reps {i}',exact=True).fill('5')
                    page.get_by_label(f'Offline load {i}',exact=True).fill('62')
                    page.get_by_label(f'Offline strength_direct_set {i}',exact=True).fill('1')
                    click(page,f'Save offline result {i}');message(page,'Result saved locally — pending synchronization.')
                click(page,'Finish offline completed');message(page,'Completion saved locally.')
                page.close();page=ctx.new_page();page.goto(url);local(page)
                expect(page.get_by_label('Downloaded session',exact=True)).to_have_value(session1['id'])
                expect(page.locator('#offline-batch-count')).to_contain_text('1 of 2 bouts recorded locally')
                page.get_by_label('Offline reps 2',exact=True).fill('5')
                page.get_by_label('Offline load 2',exact=True).fill('61')
                page.get_by_label('Offline strength_direct_set 2',exact=True).fill('1')
                click(page,'Save offline result 2');message(page,'Result saved locally — pending synchronization.')
                click(page,'Finish offline completed');message(page,'Completion saved locally.')
                assert journal.read(token)['version']==v
                assert not journal.report(token,date='2027-09-01')['ledger']['attemptHeads']
                assert page.get_by_role('button',name='Confirm and synchronize offline workout').count()==0
                server.fixture_network_available=True;ctx.set_offline(False)
                click(page,'Reconnect and reopen');local(page)
                assert page.locator('meta[name="fixture-nonce"]').get_attribute('content')
                def lost(route):
                    response=route.fetch();assert response.status==200
                    route.abort()
                page.route('**/fixture/command',lost,times=1)
                click(page,'Confirm and synchronize offline workout')
                expect(page.get_by_role('button',name='Retry offline synchronization')).to_be_visible(timeout=20000)
                assert journal.read(token)['version']==v+1
                page.reload();local(page)
                click(page,'Retry offline synchronization');message(page,'Offline workout synchronized.')
                report=journal.report(token,date='2027-09-01')
                assert report['version']==v+8 and len(report['ledger']['attemptHeads'])==4
                assert report['ledger']['sessions'][0]['completion']=='completed'
                assert report['day']['workload']['metrics'][0]['actualKnownSubtotal']==2
                assert journal.report(token,date=date2)['day']['workload']['metrics'][0]['actualKnownSubtotal']==2
                assert sum(x['completion']=='completed' for x in report['ledger']['sessions'])==2
                expect(page.get_by_text('2/2 prescribed bouts completed')).to_be_visible()
                ctx.close();browser.close()
            print('Offline batch Chromium checks passed: atomic ownership, two interleaved offline days, reload, lost receipt, ordered sync and workload')
        finally:
            server.fixture_network_available=True
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
