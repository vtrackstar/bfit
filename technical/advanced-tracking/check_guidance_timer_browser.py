"""Synthetic timer persistence only; no account or production data."""
import os
import tempfile
import threading
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(ROOT)))
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as p:
                engine=os.environ.get("BFIT_BROWSER","chromium")
                assert engine in ("chromium","firefox","webkit")
                browser=getattr(p,engine).launch()
                ctx=browser.new_context()
                url=f"http://127.0.0.1:{server.server_port}/"
                page=ctx.new_page();page.goto(url)
                setup="""async()=>{
                  const {createTimerStore}=await import('/durable-guidance-timer-store.fixture.mjs');
                  const id={tenant:'fixture-team',subject:'fixture-owner',device:'fixture-device',packet:'fixture-packet',session:'fixture-session',line:'fixture-line',timer:'fixture-timer',epoch:1,bout:1};
                  globalThis.timer=createTimerStore(id);
                  globalThis.other=createTimerStore({...id,subject:'fixture-other'});
                }"""
                page.evaluate(setup)
                page.evaluate("async()=>{await timer.create([{kind:'rest',ms:5000}]);await timer.apply({type:'start',revision:0,now:1000});}")
                page.close();page=ctx.new_page();page.goto(url);page.evaluate(setup)
                assert page.evaluate("async()=>{const t=await timer.read();return [t.status,t.anchor,t.revision]}")==["running",1000,1]
                assert page.evaluate("async()=>await other.read()") is None
                tab=ctx.new_page();tab.goto(url);tab.evaluate(setup)
                # Both pages read the same revision before competing writes.
                assert tab.evaluate("async()=> (await timer.read()).revision")==1
                page.evaluate("async()=>await timer.apply({type:'pause',revision:1,now:2000})")
                assert tab.evaluate("async()=>{try{await timer.apply({type:'reset',revision:1,now:2000});return false}catch{return true}}")
                assert tab.evaluate("async()=>{const t=await timer.read();return [t.status,t.elapsed,t.revision]}")==["paused",1000,2]
                assert page.evaluate("async()=>{try{await timer.apply({type:'delete',revision:2});return false}catch{return true}}")
                page.evaluate("async()=>await timer.apply({type:'delete',revision:2,confirmed:true})")
                assert tab.evaluate("async()=>await timer.read()") is None
                ctx.close();browser.close()
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
    print("Timer IndexedDB recovery, scope and stale tab checks passed")
if __name__=="__main__":run()
