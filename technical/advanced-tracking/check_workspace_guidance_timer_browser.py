"""Timer guidance in actual online and offline Chromium; no workout credit."""
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'timer.sqlite',fictional=True)
        date='2027-09-03'
        def add(kind,**fields):
            v=journal.read(token)['version']
            journal.append(token,dict(id=f'fixture-timer-seed-{v}',epoch=1,expectedVersion=v,type=kind,**fields))
        add('save-day',date=date,raw='Session 1: Run\n2 x (30s hard / 60s walk); omit final recovery')
        add('review-day',date=date,resolutions=[])
        l=journal.report(token,date=date)['day']['source']['review']['candidate']['sessions'][0]['blocks'][0]['lines'][0]
        add('assign-day',date=date,confirmed=True,rows=[dict(draftLineId=l['id'],exercise='fixture-run',role='develop',quality='conditioning',basis='total',confirmed=True,setup=dict(surface='fixture-track',effortReference='perceived-effort',recovery='walk',finalRecovery=False))])
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch()
                ctx=browser.new_context(viewport={'width':390,'height':844})
                page=ctx.new_page()
                def click(t):page.get_by_role('button',name=t,exact=True).click()
                def msg(t):expect(page.locator('#message')).to_have_text(t,timeout=20000)
                def timer():
                    expect(page.get_by_role('heading',name='Reviewed interval timer')).to_be_visible()
                    expect(page.locator('[data-interval-display]')).to_contain_text('interval 1/3')
                    click('Start interval timer')
                    expect(page.get_by_text('Timer running',exact=True)).to_be_visible()
                    click('Pause interval timer')
                    expect(page.get_by_text('Timer paused',exact=True)).to_be_visible()
                    click('Resume interval timer')
                    expect(page.get_by_text('Timer running',exact=True)).to_be_visible()
                    click('Stop interval timer')
                    expect(page.get_by_text('Timer stopped',exact=True)).to_be_visible()
                page.goto(url);msg('Saved records loaded.')
                page.get_by_label('Sample date').select_option(date);msg('Saved records loaded.')
                click('Open workout');click('Start workout');msg('Saved to local test database.')
                before=journal.report(token,date=date)
                timer()
                assert journal.report(token,date=date)==before
                click('Start interval timer');click('Today');click('Open workout')
                expect(page.get_by_text('Timer paused',exact=True)).to_be_visible()
                click('Stop interval timer')
                click('Today')
                click('Prepare offline opening')
                expect(page.locator('#shell-status')).to_have_text('Offline opening prepared on this browser.',timeout=20000)
                click('Download session for offline logging');msg('Workout downloaded. Local logging only.')
                timer()
                click('Start interval timer');click('Pause interval timer')
                server.fixture_network_available=False;ctx.set_offline(True)
                page.reload();expect(page.get_by_role('heading',name='Downloaded workout — offline logging')).to_be_visible(timeout=20000)
                assert page.locator('meta[name="fixture-nonce"]').get_attribute('content')==''
                expect(page.get_by_text('Timer paused',exact=True)).to_be_visible()
                expect(page.get_by_text('Previous timer checkpoint restored paused. Resume only when ready.')).to_be_visible()
                click('Stop interval timer');timer()
                click('Start interval timer');click('Pause local logging');msg('Local logging paused.')
                assert page.get_by_role('heading',name='Reviewed interval timer').count()==0
                click('Resume local logging');msg('Local logging resumed.')
                expect(page.get_by_text('Timer paused',exact=True)).to_be_visible()
                click('Stop interval timer')
                assert journal.report(token,date=date)==before
                assert not before['ledger']['attemptHeads']
                ctx.close();browser.close()
            print('Guidance timer Chromium checks passed: online/offline control, navigation reset, local pause, no training mutation')
        finally:
            server.fixture_network_available=True
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
