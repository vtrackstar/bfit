"""Synthetic, isolated real-browser IndexedDB checks; no production connection."""
import functools
import http.server
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

def main():
    directory = Path(__file__).resolve().parent
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        with sync_playwright() as p:
            engine = os.environ.get('BFIT_BROWSER', 'chromium')
            browser = getattr(p, engine).launch()
            context = browser.new_context()
            page = context.new_page()
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            result = page.evaluate("""async () => {
                const m = await import('/check-guidance-timer-shared-browser.fixture.mjs');
                return await m.runSharedTimerChecks();
            }""")
            print(f'{engine}: {result} shared timer IndexedDB assertions passed')
            # Separate pages sharing a browser context and origin, with distinct JS runtimes.
            other = context.new_page()
            url = f'http://127.0.0.1:{server.server_port}/'
            other.goto(url)
            setup = """async () => {
                const {createOfflineBatchStore}=await import('/offline-workout-batch.fixture.mjs');
                const scope={tenant:'fixture-team',subject:'fixture-owner',device:'fixture-two-tabs',epoch:1};
                window.store=createOfflineBatchStore(scope,{clock:()=>2000});
                return true;
            }"""
            page.evaluate(setup)
            other.evaluate(setup)
            page.evaluate("""async () => {
                const scope={tenant:'fixture-team',subject:'fixture-owner',epoch:1};
                const sessionId='fixture-session',lineId='fixture-line';
                const report={status:'fixture-workspace-report',scope,version:4,paused:[],drafts:[],day:{
                    date:'2027-09-01',workout:{sessions:[{id:sessionId,title:'Fictional',status:{lifecycle:'started'},
                    lines:[{id:lineId,protocol:'fixture-squat',kind:'strength',basis:'total',bouts:1,raw:'Squat',
                    attempts:[],loggingFields:[{key:'reps',unit:'count',required:true}]}],
                    sequence:[{lineId,bout:1}]}]}}};
                await store.apply({type:'download',report,sessionId,now:1000});
                await store.timer({type:'create',timerId:'fixture-cross-tab',sessionId,lineId,bout:1,phases:[{kind:'work',ms:10000}]});
                await store.timer({type:'start',timerId:'fixture-cross-tab',revision:0});
            }""")
            old = other.evaluate("async()=>await store.timer({type:'read',timerId:'fixture-cross-tab'})")
            assert old['timer']['revision'] == 1 and not old['blocked']
            page.evaluate("async()=>await store.apply({type:'pause-local'})")
            rejected = other.evaluate("""async()=>{try{
                await store.timer({type:'pause',timerId:'fixture-cross-tab',revision:1});return false;
            }catch{return true;}}""")
            assert rejected
            held = other.evaluate("async()=>await store.timer({type:'read',timerId:'fixture-cross-tab'})")
            assert held['blocked'] and held['timer']['status'] == 'clock-review'
            page.evaluate("async()=>await store.apply({type:'resume-local',confirmed:true})")
            other.reload()
            other.evaluate(setup)
            recovered = other.evaluate("async()=>await store.timer({type:'read',timerId:'fixture-cross-tab'})")
            assert not recovered['blocked'] and recovered['timer']['status'] == 'clock-review'
            rejected = other.evaluate("""async()=>{try{
                await store.timer({type:'resume',timerId:'fixture-cross-tab',revision:1});return false;
            }catch{return true;}}""")
            assert rejected
            print(f'{engine}: 5 cross-tab safety and reload assertions passed')
            context.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
        worker.join(timeout=5)

if __name__ == '__main__':
    main()
