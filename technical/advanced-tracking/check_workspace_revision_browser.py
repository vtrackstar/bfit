"""Real Chromium/SQLite revision qualification on synthetic untouched assignments."""
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'revision.sqlite',fictional=True)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}/'
        date='2027-09-01'
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch()
                ctx=browser.new_context(viewport={'width':390,'height':844})
                page=ctx.new_page();oldtab=ctx.new_page()
                def message(page,text):expect(page.locator('#message')).to_have_text(text,timeout=20000)
                def click(page,text):page.get_by_role('button',name=text,exact=True).click()
                def saved():message(page,'Saved to local test database.')
                def report():return journal.report(token,date=date)
                before=report();old=before['day']['workout']['sessions'][0]
                page.goto(url);message(page,'Saved records loaded.')
                oldtab.goto(url);message(oldtab,'Saved records loaded.');click(oldtab,'Open workout')
                click(page,'Program')
                page.get_by_label('Revised program text').fill('Session 1: Strength\nSquat 3x5 @60 kg total')
                click(page,'Review revised prescription')
                page.get_by_label('Training intent',exact=True).select_option('develop')
                page.get_by_label('Exercise name or variation',exact=True).fill('Squat')
                page.get_by_label('Primary quality',exact=True).select_option('strength')
                page.get_by_label('Equipment or setup',exact=True).fill('Barbell')
                page.get_by_label('Direct training target',exact=True).fill('Quads')
                page.get_by_label('Set type',exact=True).select_option('working')
                page.get_by_label('Load convention',exact=True).select_option('total-external')
                click(page,'Preview revised workout')
                expect(page.get_by_role('button',name='Confirm program revision')).to_be_disabled()
                click(page,'Validate preview')
                expect(page.get_by_role('button',name='Confirm program revision')).to_be_enabled(timeout=20000)
                assert report()==before
                click(page,'Confirm program revision');saved()
                after=report();new=after['day']['workout']['sessions'][0]
                assert after['version']==before['version']+1
                assert new['id']==old['id'] and new['revision']==2
                assert new['lines'][0]['id']!=old['lines'][0]['id']
                assert new['lines'][0]['protocol']==old['lines'][0]['protocol']
                assert after['day']['priorRevisions'][0]['raw']==before['day']['source']['raw']
                assert after['day']['workload']['metrics'][0]['planned']==3
                click(oldtab,'Start workout')
                expect(oldtab.locator('#storage-state')).to_contain_text('conflict',timeout=20000)
                assert report()==after
                click(oldtab,'Review latest saved records')
                message(oldtab,'Latest state loaded; review before re-entering.')
                expect(oldtab.get_by_text('Step 1 of 3')).to_be_visible()
                page.reload();message(page,'Saved records loaded.');click(page,'Program')
                expect(page.get_by_text('Current assigned revision 2')).to_be_visible()
                page.get_by_text('Prior revision 1',exact=True).click()
                expect(page.get_by_text(before['day']['source']['raw'],exact=True)).to_be_visible()
                click(page,'Today');click(page,'Open workout');click(page,'Start workout');saved()
                click(page,'Program')
                expect(page.get_by_text('This assignment is locked. Started or paused sessions and recorded history cannot be revised here.')).to_be_visible()
                assert page.get_by_label('Revised program text').count()==0
                ctx.close();browser.close()
            print('Workspace revision Chromium checks passed: preview, persisted revision, retired line, stale tab and started lock')
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
