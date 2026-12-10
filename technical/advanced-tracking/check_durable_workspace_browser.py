"""Local synthetic browser checks, no external account or real records."""
import tempfile
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'browser.sqlite',fictional=True)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                engine=os.environ.get('BFIT_BROWSER','chromium')
                if engine not in ('chromium','firefox','webkit'): raise ValueError('unsupported browser')
                browser=getattr(p,engine).launch()
                context=browser.new_context(viewport={'width':390,'height':844})
                page=context.new_page()
                def ready(page):expect(page.locator('#message')).to_have_text('Saved records loaded.',timeout=15000)
                def saved(page):expect(page.locator('#message')).to_have_text('Saved to local test database.',timeout=15000)
                def click(page,name):page.get_by_role('button',name=name,exact=True).click()
                def load(page):page.goto(url);ready(page)
                load(page);click(page,'Open workout');click(page,'Start workout');saved(page)
                page.get_by_label('Repetitions',exact=True).fill('5')
                page.get_by_label('Load (kg)',exact=True).fill('60')
                click(page,'Save unfinished entry');saved(page)
                assert len(journal.report(token,date='2027-09-01')['drafts'])==1
                assert not journal.report(token,date='2027-09-01')['ledger']['attemptHeads']
                page.reload();ready(page);click(page,'Open workout')
                expect(page.get_by_label('Repetitions',exact=True)).to_have_value('5')
                expect(page.get_by_label('Load (kg)',exact=True)).to_have_value('60')
                expect(page.get_by_text('Saved unfinished entry recovered.')).to_be_visible()
                # Lost response after actual commit: exact retry must not duplicate the result.
                def drop(route):
                    response=route.fetch();assert response.status==200
                    route.abort()
                page.route('**/fixture/command',drop,times=1)
                click(page,'Record result')
                expect(page.locator('#storage-state')).to_contain_text('save unconfirmed',timeout=15000)
                v=journal.read(token)['version']
                click(page,'Retry same save')
                expect(page.locator('#message')).to_have_text('Saved state confirmed.',timeout=15000)
                assert journal.read(token)['version']==v
                assert len(journal.report(token,date='2027-09-01')['ledger']['attemptHeads'])==1
                # Concurrent second tab opens the same saved version, then receives a stale-write rejection.
                other=context.new_page();load(other);click(other,'Open workout')
                click(page,'Next step')
                page.get_by_label('Repetitions',exact=True).fill('5')
                page.get_by_label('Load (kg)',exact=True).fill('61')
                click(page,'Record result');saved(page)
                other.get_by_label('Repetitions',exact=True).fill('4')
                click(other,'Save unfinished entry')
                expect(other.locator('#storage-state')).to_contain_text('conflict',timeout=15000)
                expect(other.get_by_role('button',name='Review latest saved records')).to_be_visible()
                click(other,'Review latest saved records')
                expect(other.locator('#message')).to_have_text('Latest state loaded; review before re-entering.',timeout=15000)
                expect(other.get_by_label('Repetitions',exact=True)).to_have_value('5')
                click(page,'Finish completed');saved(page)
                click(page,'Recovery');page.get_by_label('Sleep (hours)',exact=True).fill('7.5')
                click(page,'Save recovery');saved(page)
                page.reload();ready(page);click(page,'Recovery')
                expect(page.get_by_label('Sleep (hours)',exact=True)).to_have_value('7.5')
                assert journal.report(token,date='2027-09-01')['ledger']['sessions'][0]['completion']=='completed'
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                # Durable source editor and guided context review on the unassigned date.
                page.get_by_label('Sample date').select_option('2027-09-03');ready(page)
                click(page,'Program')
                page.get_by_label('Program text').fill('Session 1: Strength\nSquat 1x5 @60 kg total')
                click(page,'Save program draft');saved(page)
                click(page,'Confirm interpretation');saved(page)
                page.get_by_label('Training intent',exact=True).select_option('develop')
                page.get_by_label('Exercise name or variation',exact=True).fill('Squat')
                page.get_by_label('Primary quality',exact=True).select_option('strength')
                page.get_by_label('Equipment or setup',exact=True).fill('Barbell')
                page.get_by_label('Direct training target',exact=True).fill('Quads')
                page.get_by_label('Set type',exact=True).select_option('working')
                page.get_by_label('Load convention',exact=True).select_option('total-external')
                click(page,'Preview workout')
                v=journal.read(token)['version']
                expect(page.get_by_role('button',name='Confirm generated workout')).to_be_disabled()
                click(page,'Validate preview')
                expect(page.get_by_role('button',name='Confirm generated workout')).to_be_enabled(timeout=15000)
                assert journal.read(token)['version']==v
                click(page,'Confirm generated workout');saved(page)
                page.reload();ready(page);page.get_by_label('Sample date').select_option('2027-09-03');ready(page)
                click(page,'Open workout');click(page,'Start workout');saved(page)
                click(page,'Add extra bout');click(page,'Validate preview')
                expect(page.get_by_role('button',name='Confirm session-only change')).to_be_enabled(timeout=15000)
                click(page,'Confirm session-only change');saved(page)
                expect(page.get_by_text('Step 1 of 2')).to_be_visible()
                click(page,'Next step')
                page.get_by_label('Repetitions',exact=True).fill('5')
                page.get_by_label('Load (kg)',exact=True).fill('60')
                page.get_by_label('Qualifying strength set (0 or 1)',exact=True).fill('1')
                click(page,'Record result');saved(page)
                report=journal.report(token,date='2027-09-03')
                assert report['day']['source']['raw']=='Session 1: Strength\nSquat 1x5 @60 kg total'
                assert report['day']['workload']['metrics'][0]['planned']==1
                assert report['day']['workload']['metrics'][0]['extraKnownSubtotal']==1
                page.reload();ready(page);page.get_by_label('Sample date').select_option('2027-09-03');ready(page)
                click(page,'Open workout');click(page,'Next step')
                expect(page.get_by_label('Repetitions',exact=True)).to_have_value('5')
                # A real IndexedDB pending action survives reload before the server receives it.
                click(page,'Recovery')
                page.get_by_label('Sleep (hours)',exact=True).fill('8')
                v=journal.read(token)['version']
                page.route('**/fixture/command',lambda route:route.abort(),times=1)
                click(page,'Save recovery')
                expect(page.locator('#storage-state')).to_contain_text('save unconfirmed',timeout=15000)
                assert journal.read(token)['version']==v
                page.reload()
                expect(page.locator('#storage-state')).to_contain_text('save unconfirmed',timeout=15000)
                expect(page.get_by_text('Pending action: recovery')).to_be_visible()
                click(page,'Retry same save')
                expect(page.locator('#message')).to_have_text('Saved state confirmed.',timeout=15000)
                assert journal.read(token)['version']==v+1
                click(page,'Recovery')
                expect(page.get_by_label('Sleep (hours)',exact=True)).to_have_value('8')
                # Lost receipt AFTER commit, followed by a page reload; exact replay must not append again.
                page.get_by_label('Sleep (hours)',exact=True).fill('7')
                page.route('**/fixture/command',drop,times=1)
                click(page,'Save recovery')
                expect(page.locator('#storage-state')).to_contain_text('save unconfirmed',timeout=15000)
                v=journal.read(token)['version']
                page.reload()
                expect(page.locator('#storage-state')).to_contain_text('save unconfirmed',timeout=15000)
                click(page,'Retry same save')
                expect(page.locator('#message')).to_have_text('Saved state confirmed.',timeout=15000)
                assert journal.read(token)['version']==v
                click(page,'Recovery')
                expect(page.get_by_label('Sleep (hours)',exact=True)).to_have_value('7')
                # Exercise the real transactional store with independent scopes and competing reservations.
                result=page.evaluate("""async()=>{
                  const {createWorkspaceOutbox}=await import('/workspace-outbox.fixture.mjs');
                  const scope={tenant:'fixture-team',subject:'fixture-test-owner',device:'fixture-test-device',epoch:1};
                  const a=createWorkspaceOutbox(scope),b=createWorkspaceOutbox(scope),other=createWorkspaceOutbox({...scope,subject:'fixture-other'});
                  const date='2027-09-01',cmd={id:'fixture-a',epoch:1,expectedVersion:0,type:'pause',date};
                  const results=await Promise.allSettled([a.reserve(date,cmd),b.reserve(date,{...cmd,id:'fixture-b'})]);
                  const saved=await a.read(),isolated=await other.read();
                  return {success:results.filter(x=>x.status==='fulfilled').length,failed:results.filter(x=>x.status==='rejected').length,pending:!!saved,isolated:isolated===null};
                }""")
                assert result==dict(success=1,failed=1,pending=True,isolated=True)
                # Previously loaded plans remain available without the report API.
                page.get_by_label('Sample date').select_option('2027-09-01');ready(page)
                page.get_by_label('Sample date').select_option('2027-09-03');ready(page)
                page.route('**/fixture/report?*',lambda route:route.abort())
                click(page,'Refresh saved records')
                expect(page.get_by_role('heading',name='Offline workout reference')).to_be_visible(timeout=15000)
                expect(page.get_by_text('Read-only. Actual results, recovery and pending changes are not included. This may be outdated.')).to_be_visible()
                assert page.get_by_role('button',name='Record result',exact=True).count()==0
                page.get_by_label('Cached sample date').select_option('2027-09-01')
                expect(page.get_by_role('heading',name='Offline workout reference')).to_be_visible(timeout=15000)
                expect(page.get_by_text('Squat 2x5 @60 kg total · 2 bouts · total',exact=True)).to_be_visible()
                # Shell still served locally; this tests report outage after a reload, not offline app-shell loading.
                page.reload()
                expect(page.get_by_role('heading',name='Offline workout reference')).to_be_visible(timeout=15000)
                page.unroute('**/fixture/report?*')
                click(page,'Reconnect and refresh');ready(page)
                click(page,'Clear offline reference')
                expect(page.locator('#message')).to_have_text('Offline reference cleared.',timeout=15000)
                page.route('**/fixture/report?*',lambda route:route.abort())
                click(page,'Refresh saved records')
                expect(page.get_by_role('button',name='Reload saved records')).to_be_visible(timeout=15000)
                assert page.get_by_role('heading',name='Offline workout reference').count()==0
                # Separate browser context: explicit download, then total network loss.
                travel=browser.new_context(viewport={'width':390,'height':844})
                traveler=travel.new_page();load(traveler)
                click(traveler,'Prepare offline opening')
                expect(traveler.locator('#shell-status')).to_have_text('Offline opening prepared on this browser.',timeout=20000)
                assets=traveler.evaluate("""async()=>{
                  const keys=(await caches.keys()).filter(k=>k.startsWith('bfit-fixture-shell-'));
                  const urls=(await (await caches.open(keys[0])).keys()).map(r=>new URL(r.url).pathname);
                  const page=await (await caches.open(keys[0])).match('/offline-workout.fixture.html');
                  return {count:keys.length,urls,html:await page.text()};
                }""")
                assert assets['count']==1 and len(assets['urls'])==11
                assert '/' not in assets['urls'] and not any(x.startswith('/fixture/') for x in assets['urls'])
                assert 'name="fixture-nonce" content=""' in assets['html']
                v=journal.read(token)['version']
                # Stop the actual origin listener as well: page emulation alone may not affect service-worker fetch.
                traveler.wait_for_function('navigator.serviceWorker.controller !== null')
                server.shutdown();thread.join(timeout=5)
                assert not thread.is_alive()
                server.socket.close()
                travel.set_offline(True)
                traveler.reload()
                expect(traveler.get_by_role('heading',name='Offline workout reference')).to_be_visible(timeout=15000)
                expect(traveler.get_by_text('Squat 2x5 @60 kg total · 2 bouts · total',exact=True)).to_be_visible()
                assert traveler.locator('meta[name="fixture-nonce"]').get_attribute('content')==''
                assert traveler.get_by_role('button',name='Record result',exact=True).count()==0
                assert journal.read(token)['version']==v
                # Close the page, then open a new page with no network.
                traveler.close();traveler=travel.new_page();traveler.goto(url)
                expect(traveler.get_by_role('heading',name='Offline workout reference')).to_be_visible(timeout=15000)
                # Reopen the same origin and preserve the fixture nonce/token by reusing its handler.
                import socket
                server.socket=socket.socket(server.address_family,server.socket_type)
                server.server_bind();server.server_activate()
                thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                travel.set_offline(False);click(traveler,'Reconnect and refresh');ready(traveler)
                assert traveler.locator('meta[name="fixture-nonce"]').get_attribute('content')
                assert journal.read(token)['version']==v
                travel.close()
                context.close();browser.close()
            print('Durable browser checks passed: reload, draft, lost receipt, retry, stale tab, completion, recovery, narrow viewport, durable authoring, extra work, IndexedDB reload, atomic reservation offline prescription reference and full offline shell reopening')
        finally:
            if thread.is_alive():server.shutdown()
            server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
