"""Local synthetic browser checks, no external account or real records."""
import tempfile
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
                browser=p.chromium.launch()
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
                context.close();browser.close()
            print('Durable browser checks passed: reload, draft, lost receipt, retry, stale tab, completion, recovery and narrow viewport')
        finally:server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
