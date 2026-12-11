"""Loopback-only fictional browser harness. Never deploy or use real records."""
import json
import hashlib
import secrets
import time
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from workspace_journal_fixture import WorkspaceJournal, run_bridge

ROOT=Path(__file__).resolve().parent
DAY='2027-09-01'
SCOPE=dict(tenant='fixture-team',subject='fixture-owner',epoch=1)
ASSETS={'/offline-workout.fixture.html':'text/html; charset=utf-8',
        '/durable-workout-ui.fixture.mjs':'text/javascript',
        '/workspace-prescription-cache.fixture.mjs':'text/javascript',
        '/workspace-outbox.fixture.mjs':'text/javascript',
        '/complex-workspace-ownership.fixture.mjs':'text/javascript',
        '/complex-offline-store.fixture.mjs':'text/javascript',
        '/complex-offline-envelope.fixture.mjs':'text/javascript',
        '/complex-offline-drafts.fixture.mjs':'text/javascript',
        '/complex-offline-recording.fixture.mjs':'text/javascript',
        '/complex-offline-preflight.fixture.mjs':'text/javascript',
        '/complex-offline-sync.fixture.mjs':'text/javascript',
        '/complex-offline-ui.fixture.mjs':'text/javascript',
        '/complex-guidance-timer-registry.fixture.mjs':'text/javascript',
        '/offline-workout-batch.fixture.mjs':'text/javascript',
        '/offline-workout-ui.fixture.mjs':'text/javascript',
        '/offline-guidance-timer-ui.fixture.mjs':'text/javascript',
        '/guidance-timer-shared-registry.fixture.mjs':'text/javascript',
        '/guidance-timer-current-context.fixture.mjs':'text/javascript',
        '/guidance-timer-workout-binding.fixture.mjs':'text/javascript',
        '/durable-guidance-timer.fixture.mjs':'text/javascript',
        '/durable-guidance-timer-store.fixture.mjs':'text/javascript',
        '/attempt-contract.mjs':'text/javascript',
        '/durable-workout-editor.fixture.mjs':'text/javascript',
        '/guided-context.fixture.mjs':'text/javascript',
        '/multisession-day.fixture.mjs':'text/javascript',
        '/prescription-interpreter.fixture.mjs':'text/javascript',
        '/durable-workspace-client.fixture.mjs':'text/javascript',
        '/personal-training.fixture.css':'text/css',
        '/unified-workout.fixture.css':'text/css'}

def seed(j,token):
    if j.read(token)['version']:return
    version=0
    def add(kind,**kw):
        nonlocal version
        j.append(token,dict(id=f'fixture-seed-{version+1}',epoch=1,expectedVersion=version,type=kind,**kw))
        version+=1
    add('setup',plan=dict(id='fixture-plan',label='Fictional week',mode='cycle',start=DAY,end='2027-09-03',cycles=[]))
    add('save-day',date=DAY,raw='Session 1: Strength\nSquat 2x5 @60 kg total')
    add('review-day',date=DAY,resolutions=[])
    line=j.report(token,date=DAY)['day']['source']['review']['candidate']['sessions'][0]['blocks'][0]['lines'][0]
    add('assign-day',date=DAY,confirmed=True,rows=[dict(draftLineId=line['id'],exercise='fixture-squat',role='develop',quality='strength',basis='total',confirmed=True,setup=dict(sourceExercise='squat',equipment='fixture-barbell',target='fixture-quads',setType='working',loadConvention='total-external'))])
    add('save-day',date='2027-09-02',raw='off')

def create_server(path,*,fictional=False):
    if fictional is not True:raise ValueError('fixture only')
    journal=WorkspaceJournal(path,clock=lambda:int(time.monotonic()),fictional=True)
    with journal.tx() as db:
        exists=db.execute('SELECT 1 FROM account WHERE tenant=? AND subject=?',(SCOPE['tenant'],SCOPE['subject'])).fetchone()
    if not exists:journal.provision(SCOPE['tenant'],SCOPE['subject'],fictional=True)
    token=journal.issue(SCOPE['tenant'],SCOPE['subject'],fictional=True)
    seed(journal,token)
    nonce=secrets.token_hex(32)
    worker=(ROOT/'workspace-shell-worker.fixture.js').read_text()
    build=hashlib.sha256(worker.encode()+b''.join((ROOT/p[1:]).read_bytes() for p in sorted(ASSETS))).hexdigest()[:24]
    worker=worker.replace('__SHELL_BUILD__',build).encode()
    failure_lock=threading.Lock()
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def reply(self,status,body,kind='application/json'):
            if not isinstance(body,bytes):body=json.dumps(body,separators=(',',':')).encode()
            self.send_response(status);self.send_header('Content-Type',kind)
            self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
            self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
        def host_ok(self):
            return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}'
        def authorized(self):
            return self.host_ok() and secrets.compare_digest(self.headers.get('X-Fixture-Nonce',''),nonce)
        def do_GET(self):
            if not self.server.fixture_network_available:
                self.close_connection=True
                return
            if not self.host_ok():return self.reply(403,dict(status='unavailable'))
            u=urlsplit(self.path)
            if self.server.fixture_service_unavailable:return self.reply(503,dict(status='unavailable'))
            if u.path=='/' and not u.query:
                page=(ROOT/'durable-workout.fixture.html').read_text().replace('__FIXTURE_NONCE__',nonce)
                return self.reply(200,page.encode(),'text/html; charset=utf-8')
            if u.path=='/workspace-shell-worker.fixture.js' and not u.query:
                return self.reply(200,worker,'text/javascript')
            if u.path in ASSETS and not u.query:
                return self.reply(200,(ROOT/u.path[1:]).read_bytes(),ASSETS[u.path])
            if u.path!='/fixture/report' or not self.authorized():return self.reply(403,dict(status='unavailable'))
            q=parse_qs(u.query,strict_parsing=False)
            if set(q)!={'date'} or len(q['date'])!=1:return self.reply(400,dict(status='unavailable'))
            try:return self.reply(200,journal.report(token,date=q['date'][0]))
            except (PermissionError,ValueError):return self.reply(403,dict(status='unavailable'))
        def do_POST(self):
            if not self.server.fixture_network_available:
                self.close_connection=True
                return
            if self.server.fixture_service_unavailable:return self.reply(503,dict(status='unavailable'))
            if self.path not in ('/fixture/command','/fixture/preview') or not self.authorized() or self.headers.get('Origin')!=f'http://127.0.0.1:{self.server.server_port}' or self.headers.get_content_type()!='application/json':
                return self.reply(403,dict(status='unavailable'))
            try:
                size=int(self.headers.get('Content-Length','-1'))
                if not 0<size<=65536:raise ValueError('size')
                c=json.loads(self.rfile.read(size))
                if not isinstance(c,dict):raise ValueError('command')
            except (ValueError,TypeError):return self.reply(400,dict(status='unavailable'))
            try:
                if self.path=='/fixture/preview':
                    # Read-only validation with the same scoped history and version as a real command.
                    with journal.tx() as db:
                        a=journal._resolve(db,token)
                        scope={k:a[k] for k in ('tenant','subject','epoch')}
                        if c.get('expectedVersion')!=a['version']:
                            return self.reply(409,dict(status='review',reason='Refresh saved records before preview.'))
                        result=run_bridge(scope,journal._history(db,a),c)
                        return self.reply(200,result)
                r=journal.append(token,c)
                # Deterministic synthetic failure after the durable commit, before a usable receipt.
                with failure_lock:
                    lose=self.server.fixture_lose_next_receipt
                    self.server.fixture_lose_next_receipt=False
                if lose:return self.reply(503,dict(status='unavailable'))
                return self.reply(200,dict(**r,scope=SCOPE,commandId=c['id']))
            except PermissionError:return self.reply(403,dict(status='unavailable'))
            except ValueError:
                # Journal rejected the transaction. No automatic rebase.
                return self.reply(409,dict(status='rejected',scope=SCOPE,commandId=c.get('id')))
            except Exception:return self.reply(503,dict(status='unavailable'))
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    server.fixture_network_available=True
    server.fixture_service_unavailable=False
    server.fixture_lose_next_receipt=False
    return server,journal,token
