"""Actual IndexedDB transaction abort and irreversible observed expiry. Fictional scope only."""
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from durable_workspace_server_fixture import create_server
from check_complex_offline_persistent_browser import seed, SETUP, DATE

def run():
    with tempfile.TemporaryDirectory() as tmp:
        server,journal,token=create_server(Path(tmp)/'fault.sqlite',fictional=True)
        seed(journal,token)
        start=journal.read(token)['version']
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as p:
                engine=os.environ.get('BFIT_BROWSER','chromium')
                browser=getattr(p,engine).launch()
                ctx=browser.new_context()
                page=ctx.new_page()
                page.goto(f'http://127.0.0.1:{server.server_port}/')
                page.evaluate(SETUP,'fixture-fault-device')
                n=page.evaluate("""async()=>{
                  let n=0;const ok=(x,m)=>{if(!x)throw Error(m);n++};
                  const r=await transport.read('2027-09-03');
                  const packageId='fixture-fault-package';
                  await act('prepare',{report:r,sessionIds:r.day.workout.sessions.map(s=>s.id),packageId});
                  const s=(await store.read()).package.packets[0],line=s.lines[0].id;
                  await act('append',{sessionId:s.sessionId,id:'fixture-fault-start',kind:'start',fields:{}});
                  const timerId='fixture-fault-timer';
                  const timer=a=>store.timer({...a,packageId,timerId});
                  await timer({type:'create',sessionId:s.sessionId,lineId:line,bout:1,phases:[{kind:'rest',ms:60000}]});
                  await timer({type:'start',revision:0});
                  const old=await store.read(),oldTimer=await timer({type:'read'});
                  // Inject actual transaction abort after the package put is queued. The
                  // earlier guidance write and this package write must both roll back.
                  const original=IDBObjectStore.prototype.put;
                  let injected=false;
                  IDBObjectStore.prototype.put=function(value,key){
                    const req=original.call(this,value,key);
                    if(typeof key==='string'&&key.startsWith('complex-offline:')){
                      injected=true;this.transaction.abort();
                    }
                    return req;
                  };
                  try{ok(await reject(()=>act('pause-day')),'aborted pause must reject');}
                  finally{IDBObjectStore.prototype.put=original;}
                  ok(injected,'fault injection actually executed');
                  ok(JSON.stringify(await store.read())===JSON.stringify(old),'package rollback');
                  ok(JSON.stringify(await timer({type:'read'}))===JSON.stringify(oldTimer),'timer rollback');
                  await act('pause-day');
                  ok((await store.read()).dayPaused,'retry pause committed');
                  ok((await timer({type:'read'})).timer.status==='clock-review','retry hold committed');
                  await act('resume-day',{confirmed:true});
                  const draft={sessionId:s.sessionId,lineId:line,bout:1,status:'completed',values:{jump_mark:'5.6'}};
                  await act('save-draft',{draft});
                  window.now=100000+86400001;
                  const expired=await store.read();
                  ok(expired.lastObservedAt===window.now,'expiry watermark persisted');
                  ok((await timer({type:'read'})).blocked,'expired timer blocked');
                  window.now=100001;
                  const rolled=await store.read();
                  ok(rolled.clockHeld,'rollback after expiry held');
                  ok(rolled.lastObservedAt===expired.lastObservedAt,'watermark retained');
                  ok(JSON.stringify(rolled.drafts)===JSON.stringify([draft]),'draft survives expiry');
                  ok(await reject(()=>act('review-clock',{confirmed:true})),'cannot review back into expiry');
                  ok(await reject(()=>act('save-draft',{draft})),'no draft capture after rollback');
                  ok(await reject(()=>act('append',{sessionId:s.sessionId,id:'fixture-expired-record',kind:'record',fields:{lineId:line,bout:1,status:'completed',values:{jump_mark:5.6},correctionId:null}})),'no new result');
                  ok(await reject(()=>timer({type:'reset',revision:(rolled.revision)})),'no timer mutation');
                  ok((await sync()).status==='held','unfinished draft prevents seal');
                  await act('discard-draft',{...draft,confirmed:true});
                  ok((await sync()).status==='synced','previous valid command can reconcile after expiry');
                  ok((await store.read()).package===null,'verified clear');
                  ok(await reject(()=>timer({type:'read'})),'old timer inaccessible after clear');
                  return n;
                }""")
                assert journal.read(token)['version']==start+1
                assert len(journal.report(token,date=DATE)['ledger']['attemptHeads'])==0
                ctx.close();browser.close()
            print(f'{engine}: {n} atomic abort and irreversible expiry assertions passed; no workout results invented')
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
if __name__=='__main__':run()
