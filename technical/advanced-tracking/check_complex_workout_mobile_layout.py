"""Narrow viewport and keyboard checks on fictional complex workout screen."""
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from durable_workspace_server_fixture import create_server
from check_expanded_athletic_offline_browser import seed, DATE

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'mobile.sqlite',fictional=True)
        seed(journal,token)
        version=journal.read(token)['version']
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as p:
                engine=os.environ.get('BFIT_BROWSER','chromium')
                browser=getattr(p,engine).launch()
                ctx=browser.new_context(viewport={'width':320,'height':720})
                page=ctx.new_page()
                def click(name):page.get_by_role('button',name=name,exact=True).click()
                def message(value):expect(page.locator('#message')).to_have_text(value,timeout=20000)
                def layout():
                    data=page.evaluate("""()=>{const root=document.documentElement;
                      const visible=e=>e.getClientRects().length>0;
                      const controls=[...document.querySelectorAll('.complex-session-nav button,.complex-workout-step button,.complex-result-form input,.complex-result-form select')].filter(visible);
                      return {width:root.clientWidth,scroll:root.scrollWidth,count:controls.length,small:controls.filter(e=>e.getBoundingClientRect().height<43.5).length,
                        out:controls.filter(e=>{const b=e.getBoundingClientRect();return b.left<-.5||b.right>root.clientWidth+.5}).length};}""")
                    assert data['count']>0 and data['scroll']<=data['width']+1 and data['small']==0 and data['out']==0,data
                page.goto(f'http://127.0.0.1:{server.server_port}/');message('Saved records loaded.')
                page.get_by_label('Sample date').select_option(DATE);message('Saved records loaded.')
                click('Download training day for offline logging')
                expect(page.get_by_role('heading',name='Downloaded training day — offline logging')).to_be_visible()
                nav=page.get_by_role('group',name='Downloaded training sessions')
                expect(nav.get_by_role('button',name='Session 1 —',exact=False)).to_have_attribute('aria-pressed','true')
                choice=nav.get_by_role('button',name='Session 2 —',exact=False)
                choice.focus();expect(choice).to_be_focused();choice.press('Enter')
                expect(nav.get_by_role('button',name='Session 2 —',exact=False)).to_have_attribute('aria-pressed','true')
                click('Start this session');message('Workout entry saved locally.')
                expect(page.get_by_role('form',name='Result for step 1')).to_be_visible()
                expect(page.get_by_text('Qualifying strength set (0 or 1)',exact=False).first).to_be_visible()
                page.get_by_label('Complex reps 1',exact=True).focus()
                expect(page.get_by_label('Complex reps 1',exact=True)).to_be_focused()
                layout()
                for width in (390,768):
                    page.set_viewport_size({'width':width,'height':844});layout()
                page.emulate_media(color_scheme='dark')
                page.set_viewport_size({'width':320,'height':720});layout()
                assert journal.read(token)['version']==version
                ctx.close();browser.close()
            print(f'{engine}: mobile viewport 320/390/768px, keyboard session selection, named forms, 44px controls and light/dark bounds passed')
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
