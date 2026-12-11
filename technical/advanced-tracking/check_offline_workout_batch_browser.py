"""Fictional offline logging and actual SQLite/IndexedDB coordination."""
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'offline-batch.sqlite',fictional=True)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                engine=os.environ.get('BFIT_BROWSER','chromium')
                browser=getattr(p,engine).launch()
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
                click(stale,'Pause sample logging');local(stale)
                assert journal.read(token)['version']==v
                # WebKit hard-offline emulation failed at navigation before timer code ran.
                # Qualify real service-worker fallback on a server 503 separately, not as airplane mode.
                if engine=='webkit':server.fixture_service_unavailable=True
                else:server.fixture_network_available=False;ctx.set_offline(True)
                page.reload();local(page)
                assert page.locator('meta[name="fixture-nonce"]').get_attribute('content')==''
                click(page,'Pause local logging');message(page,'Local logging paused.')
                page.reload();local(page)
                expect(page.get_by_role('button',name='Resume local logging')).to_be_visible()
                assert page.get_by_role('button',name='Start downloaded workout').count()==0
                click(page,'Resume local logging');message(page,'Local logging resumed.')
                click(page,'Start downloaded workout');message(page,'Start saved locally.')
                expect(page.locator('#offline-timer-status-1')).to_have_text('No saved timer.')
                click(page,'Create countdown 1')
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Ready')
                click(page,'Start timer 1')
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Running')
                # Timer actions must not alter the authoritative workout or log a set.
                assert journal.read(token)['version']==v
                expect(page.locator('#offline-batch-count')).to_contain_text('0 of 2 bouts recorded locally')
                page.reload();local(page)
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Running')
                click(page,'Pause local logging');message(page,'Local logging paused.')
                click(page,'Resume local logging');message(page,'Local logging resumed.')
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Review interrupted timer')
                click(page,'Review timer 1')
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Paused')
                click(page,'Resume timer 1')
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Running')
                page.get_by_label('Offline reps 1',exact=True).fill('5')
                click(page,'Pause timer 1')
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Paused')
                expect(page.get_by_label('Offline reps 1',exact=True)).to_have_value('5')
                page.get_by_label('Offline load 1',exact=True).fill('60')
                page.get_by_label('Offline strength_direct_set 1',exact=True).fill('1')
                click(page,'Save offline result 1');message(page,'Result saved locally — pending synchronization.')
                expect(page.locator('#offline-timer-status-1')).to_have_count(0)
                page.close();page=ctx.new_page();page.goto(url);local(page)
                expect(page.locator('#offline-timer-status-2')).to_have_text('No saved timer.')
                click(page,'Create stopwatch 2')
                click(page,'Start timer 2')
                expect(page.locator('#offline-timer-status-2')).to_contain_text('Running')
                expect(page.locator('#offline-batch-count')).to_contain_text('1 of 2 bouts recorded locally')
                page.get_by_label('Offline reps 2',exact=True).fill('5')
                page.get_by_label('Offline load 2',exact=True).fill('61')
                page.get_by_label('Offline strength_direct_set 2',exact=True).fill('1')
                click(page,'Save offline result 2');message(page,'Result saved locally — pending synchronization.')
                click(page,'Finish offline completed');message(page,'Completion saved locally.')
                assert journal.read(token)['version']==v
                assert not journal.report(token,date='2027-09-01')['ledger']['attemptHeads']
                assert page.get_by_role('button',name='Confirm and synchronize offline workout').count()==0
                server.fixture_network_available=True;server.fixture_service_unavailable=False
                if engine!='webkit':ctx.set_offline(False)
                click(page,'Reconnect and reopen');local(page)
                assert page.locator('meta[name="fixture-nonce"]').get_attribute('content')
                timer_ids=page.evaluate("""async()=> {
                    const {createOfflineBatchStore}=await import('/offline-workout-batch.fixture.mjs');
                    const store=createOfflineBatchStore({tenant:'fixture-team',subject:'fixture-owner',device:'fixture-browser',epoch:1});
                    const b=await store.read();
                    return [0,1].map(i=>'fixture-guide-'+b.packet.baseVersion+'-'+b.packet.downloadedAt+'-'+i);
                }""")
                def saved_timers():
                    return page.evaluate("""async(ids)=>{
                        const {createOfflineBatchStore}=await import('/offline-workout-batch.fixture.mjs');
                        const store=createOfflineBatchStore({tenant:'fixture-team',subject:'fixture-owner',device:'fixture-browser',epoch:1});
                        return Promise.all(ids.map(timerId=>store.timer({type:'read',timerId})));
                    }""",timer_ids)
                assert all(t and t['blocked'] for t in saved_timers())
                server.fixture_lose_next_receipt=True
                click(page,'Confirm and synchronize offline workout')
                expect(page.get_by_role('button',name='Retry offline synchronization')).to_be_visible(timeout=20000)
                assert journal.read(token)['version']==v+1
                assert not server.fixture_lose_next_receipt
                assert all(t and t['blocked'] for t in saved_timers())
                page.reload();local(page)
                click(page,'Retry offline synchronization');message(page,'Offline workout synchronized.')
                report=journal.report(token,date='2027-09-01')
                assert report['version']==v+4 and len(report['ledger']['attemptHeads'])==2
                assert report['ledger']['sessions'][0]['completion']=='completed'
                assert report['day']['workload']['metrics'][0]['actualKnownSubtotal']==2
                expect(page.get_by_text('2/2 prescribed bouts completed')).to_be_visible()
                assert saved_timers()==[None,None]
                ctx.close();browser.close()
            print(f'Offline batch {engine} checks passed: timers, pause/reload, input preservation, ownership, post-commit missing receipt, ordered sync and workload; outage mode: '+('server 503 (not hard-offline)' if engine=='webkit' else 'hard-offline'))
        finally:
            server.fixture_network_available=True
            server.fixture_service_unavailable=False
            server.fixture_lose_next_receipt=False
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
