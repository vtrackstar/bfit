"""Actual fictional SQLite/IndexedDB conflict review and recovery archive."""
import json
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'conflict.sqlite',fictional=True)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch()
                ctx=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844})
                page=ctx.new_page()
                def click(label):page.get_by_role('button',name=label,exact=True).click()
                def message(value):expect(page.locator('#message')).to_have_text(value,timeout=20000)
                page.goto(url);message('Saved records loaded.')
                click('Download session for offline logging')
                message('Workout downloaded. Local logging only.')
                click('Start downloaded workout');message('Start saved locally.')
                for i in (1,2):
                    page.get_by_label(f'Offline reps {i}',exact=True).fill('5')
                    page.get_by_label(f'Offline load {i}',exact=True).fill('60')
                    page.get_by_label(f'Offline strength_direct_set {i}',exact=True).fill('1')
                    click(f'Save offline result {i}');message('Result saved locally — pending synchronization.')
                click('Finish offline completed');message('Completion saved locally.')
                # Another authoritative device has started and recorded the same first measurement.
                date='2027-09-01'
                report=journal.report(token,date=date)
                session=report['day']['workout']['sessions'][0]
                line=session['lines'][0]
                def write(kind,**fields):
                    v=journal.read(token)['version']
                    journal.append(token,dict(id=f'fixture-rival-{v}',epoch=1,expectedVersion=v,type=kind,**fields))
                write('start',date=date,sessionId=session['id'])
                write('record',date=date,sessionId=session['id'],lineId=line['id'],bout=1,status='completed',values=dict(reps=5,load=60,strength_direct_set=1),correctionId=None)
                before=journal.report(token,date=date)
                click('Confirm and synchronize offline workout')
                message('Server conflict. Pending entries retained.')
                click('Compare with saved training records');message('Conflict comparison ready.')
                expect(page.get_by_text('matching value unconfirmed',exact=True)).to_be_visible()
                expect(page.get_by_text('no saved result',exact=True)).to_be_visible()
                expect(page.get_by_role('button',name='Archive conflict and unlock')).to_be_disabled()
                page.get_by_label('Keep unresolved entries in a separate local recovery archive and unlock normal logging').check()
                # A newer version requires a fresh review, not a blind archive.
                write('recovery',date=date,values=dict(sleep=7,fatigue=None,soreness=None))
                click('Archive conflict and unlock');message('Saved records changed. Review the updated comparison.')
                expect(page.get_by_role('heading',name='Review synchronization conflict')).to_be_visible()
                page.get_by_label('Keep unresolved entries in a separate local recovery archive and unlock normal logging').check()
                before=journal.report(token,date=date)
                click('Archive conflict and unlock');message('Conflict archived locally. Unconfirmed results were not imported.')
                assert journal.report(token,date=date)==before
                expect(page.get_by_role('heading',name='Local recovery archives')).to_be_visible()
                page.reload();message('Saved records loaded.')
                expect(page.get_by_role('heading',name='Local recovery archives')).to_be_visible()
                with page.expect_download() as download:
                    click('Export recovery archive')
                archive=json.loads(Path(download.value.path()).read_text())
                assert archive['format']=='fixture-conflict-archive-v1'
                assert len(archive['batch']['commands'])==4 and archive['review']['pending']==4
                assert len(archive['batch']['receipts'])==0
                assert archive['review']['rows'][1]['classification']=='matching-value-unconfirmed'
                # Explicit deletion only removes the selected local copy, not database or exported file.
                before=journal.report(token,date=date)
                expect(page.get_by_role('button',name='Delete local recovery archive')).to_be_disabled()
                page.get_by_label('I understand this deletes only this local recovery copy').check()
                click('Delete local recovery archive');message('Local recovery archive deleted. Server records unchanged.')
                assert journal.report(token,date=date)==before
                page.reload();message('Saved records loaded.')
                assert page.get_by_role('heading',name='Local recovery archives').count()==0
                assert archive['review']['pending']==4
                # No duplicate history, ordinary logging can now continue deliberately.
                click('Open workout')
                expect(page.get_by_text('Step 2 of 2')).to_be_visible()
                page.get_by_label('Repetitions',exact=True).fill('5')
                page.get_by_label('Load (kg)',exact=True).fill('60')
                page.get_by_label('Qualifying strength set (0 or 1)',exact=True).fill('1')
                click('Record result');message('Saved to local test database.')
                assert len(journal.report(token,date=date)['ledger']['attemptHeads'])==2
                ctx.close();browser.close()
            print('Offline conflict Chromium checks passed: compare, changed review, atomic archive, reload, export and deliberate re-entry')
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
