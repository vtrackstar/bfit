"""Fictional complex workout screen, static shell recovery and exact server replay."""
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server
from check_complex_offline_persistent_browser import seed, DATE

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'complex-ui.sqlite',fictional=True)
        seed(journal,token)
        version=journal.read(token)['version']
        worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                engine=os.environ.get('BFIT_BROWSER','chromium')
                browser=getattr(p,engine).launch()
                ctx=browser.new_context(viewport={'width':390,'height':844})
                page=ctx.new_page()
                def click(label):page.get_by_role('button',name=label,exact=True).click()
                def message(value):expect(page.locator('#message')).to_have_text(value,timeout=20000)
                def local():expect(page.get_by_role('heading',name='Downloaded training day — offline logging')).to_be_visible(timeout=20000)
                def result(i,values):
                    for key,value in values.items():page.get_by_label(f'Complex {key} {i}',exact=True).fill(str(value))
                    click(f'Save complex result {i}');message('Workout entry saved locally.')
                def choose(i):page.get_by_role('button',name=f'Session {i} —',exact=False).click()
                page.goto(url);message('Saved records loaded.')
                click('Prepare offline opening')
                expect(page.locator('#shell-status')).to_have_text('Offline opening prepared on this browser.',timeout=20000)
                page.get_by_label('Sample date').select_option(DATE);message('Saved records loaded.')
                click('Download training day for offline logging');local()
                click('Pause training day');message('Day logging paused.')
                expect(page.get_by_role('button',name='Start this session')).to_have_count(0)
                click('Resume training day');message('Day logging resumed.')
                if engine=='webkit':server.fixture_service_unavailable=True
                else:server.fixture_network_available=False;ctx.set_offline(True)
                page.reload();local()
                assert page.locator('meta[name="fixture-nonce"]').get_attribute('content')==''
                click('Start this session');message('Workout entry saved locally.')
                expect(page.locator('#offline-timer-status-1')).to_have_text('No saved timer.')
                click('Create countdown 1');expect(page.locator('#offline-timer-status-1')).to_contain_text('Ready')
                click('Start timer 1');expect(page.locator('#offline-timer-status-1')).to_contain_text('Running')
                click('Pause training day');message('Day logging paused.')
                click('Resume training day');message('Day logging resumed.')
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Review interrupted timer')
                click('Review timer 1');expect(page.locator('#offline-timer-status-1')).to_contain_text('Paused')
                click('Resume timer 1');expect(page.locator('#offline-timer-status-1')).to_contain_text('Running')
                page.reload();local()
                expect(page.locator('#offline-timer-status-1')).to_contain_text('Running')
                result(1,{'jump_mark':5.6})
                expect(page.locator('#offline-timer-status-1')).to_have_count(0)
                click('Finish this session partial');message('Workout entry saved locally.')
                choose(2);click('Start this session');message('Workout entry saved locally.')
                click('Create stopwatch 1');expect(page.locator('#offline-timer-status-1')).to_contain_text('Ready')
                click('Start timer 1');expect(page.locator('#offline-timer-status-1')).to_contain_text('Running')
                page.get_by_label('Complex reps 1',exact=True).fill('5')
                page.get_by_label('Complex load 1',exact=True).fill('60')
                click('Save unfinished entry 1');message('Unfinished entry saved locally.')
                expect(page.get_by_text('1 unfinished entries saved on this browser.',exact=False)).to_be_visible()
                choose(3);choose(2)
                expect(page.get_by_label('Complex reps 1',exact=True)).to_have_value('5')
                page.reload();local();choose(2)
                expect(page.get_by_label('Complex load 1',exact=True)).to_have_value('60')
                expect(page.get_by_text('Saved unfinished entry.',exact=True)).to_be_visible()
                result(1,{'reps':5,'load':60,'strength_direct_set':1})
                expect(page.get_by_text('Saved unfinished entry.',exact=True)).to_have_count(0)
                page.reload();local();choose(2)
                expect(page.get_by_text('completed · reps: 5 repetitions',exact=False)).to_be_visible()
                result(2,{'reps':5,'load':61,'strength_direct_set':1})
                click('Finish this session completed');message('Workout entry saved locally.')
                choose(3);click('Start this session');message('Workout entry saved locally.')
                result(1,{'elapsed':29,'rest':61})
                result(2,{'elapsed':30,'rest':60})
                assert page.get_by_label('Complex rest 3',exact=True).count()==0
                result(3,{'elapsed':31})
                click('Finish this session completed');message('Workout entry saved locally.')
                expect(page.locator('#complex-command-count')).to_have_text('0 of 12 commands acknowledged')
                assert journal.read(token)['version']==version
                server.fixture_network_available=True;server.fixture_service_unavailable=False
                if engine!='webkit':ctx.set_offline(False)
                click('Reconnect and reopen');local()
                server.fixture_lose_next_receipt=True
                click('Confirm and synchronize training day')
                expect(page.get_by_role('button',name='Retry training day synchronization')).to_be_visible(timeout=20000)
                assert journal.read(token)['version']==version+1
                page.reload();local()
                click('Retry training day synchronization');message('Training day synchronized.')
                report=journal.report(token,date=DATE)
                assert report['version']==version+12
                assert len(report['ledger']['attemptHeads'])==6
                assert sorted(s['completion'] for s in report['ledger']['sessions'] if s['completion'] is not None)==['completed','completed','partial']
                ctx.close();browser.close()
            print(f'{engine}: complex screen, session switching, offline restore, mixed results and receipt replay passed')
        finally:
            server.fixture_network_available=True;server.fixture_service_unavailable=False
            server.shutdown();server.server_close();worker.join(timeout=5)
if __name__=='__main__':run()
