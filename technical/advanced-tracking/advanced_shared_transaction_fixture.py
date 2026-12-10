"""Separate fictional shared-authority transaction rehearsal. No production adapter or HTTP."""
import hashlib
import json
import re
import secrets
import sqlite3
import subprocess
from contextlib import contextmanager
from pathlib import Path
from workspace_journal_fixture import ROOT, build_hash
from workout_journal_fixture import encode

SCHEMA = """
CREATE TABLE authority (tenant TEXT, subject TEXT, account TEXT NOT NULL UNIQUE, epoch INTEGER NOT NULL, identity_rev INTEGER NOT NULL, consent_rev INTEGER NOT NULL, shared_rev INTEGER NOT NULL, advanced_rev INTEGER NOT NULL, enabled INTEGER NOT NULL, consent INTEGER NOT NULL, safety INTEGER NOT NULL, deletion INTEGER NOT NULL, PRIMARY KEY(tenant,subject));
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, session TEXT NOT NULL UNIQUE, tenant TEXT NOT NULL, subject TEXT NOT NULL, device TEXT NOT NULL, epoch INTEGER NOT NULL, expires INTEGER NOT NULL, active INTEGER NOT NULL, FOREIGN KEY(tenant,subject) REFERENCES authority);
CREATE TABLE events (tenant TEXT,subject TEXT,version INTEGER NOT NULL,command_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(tenant,subject,version),UNIQUE(tenant,subject,command_id),FOREIGN KEY(tenant,subject) REFERENCES authority);
CREATE TABLE receipts (tenant TEXT,subject TEXT,intent TEXT,payload TEXT NOT NULL,PRIMARY KEY(tenant,subject,intent),FOREIGN KEY(tenant,subject) REFERENCES authority);
CREATE TABLE native_events (tenant TEXT,subject TEXT,revision INTEGER NOT NULL,kind TEXT NOT NULL,PRIMARY KEY(tenant,subject,revision),FOREIGN KEY(tenant,subject) REFERENCES authority);
CREATE TRIGGER events_immutable_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER events_immutable_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER receipts_immutable_update BEFORE UPDATE ON receipts BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER receipts_immutable_delete BEFORE DELETE ON receipts BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER native_immutable_update BEFORE UPDATE ON native_events BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER native_immutable_delete BEFORE DELETE ON native_events BEGIN SELECT RAISE(ABORT,'immutable'); END;
"""
def ident(x):return type(x) is str and re.fullmatch(r'fixture-[a-z0-9-]{1,62}',x) is not None
def hash_token(x):return hashlib.sha256(x.encode()).hexdigest()
def seal():
    h=hashlib.sha256(build_hash().encode())
    for p in ('advanced-shared-admission.fixture.mjs','advanced-shared-bridge.fixture.mjs',Path(__file__).name):
        h.update(p.encode()+b'\0'+(ROOT/p).read_bytes())
    return h.hexdigest()

def review(request,observed):
    raw=encode(dict(request=request,observed=observed)).encode()
    if len(raw)>16*1024*1024:raise ValueError('bridge limit')
    result=subprocess.run(['node',str(ROOT/'advanced-shared-bridge.fixture.mjs')],input=raw,capture_output=True,check=True,timeout=15)
    if len(result.stdout)>1024*1024:raise ValueError('bridge output')
    return json.loads(result.stdout)

class SharedRehearsal:
    def __init__(self,path,*,clock,fictional=False):
        if fictional is not True or not callable(clock):raise ValueError('fixture only')
        self.path,self.clock,self.seal=Path(path),clock,seal()
        # A distinct fixture database, not a migration or alternative writer into existing storage.
        with self.tx() as db:
            tables=db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()
            if not tables:
                for statement in self.statements(SCHEMA):db.execute(statement)
                db.execute('CREATE TABLE rehearsal_marker (id INTEGER PRIMARY KEY CHECK(id=1),seal TEXT NOT NULL)')
                db.execute('INSERT INTO rehearsal_marker VALUES(1,?)',(self.seal,))
            self.check_marker(db)
    @staticmethod
    def statements(sql):
        pending=''
        for line in sql.splitlines():
            pending+=line+'\n'
            if sqlite3.complete_statement(pending):
                yield pending;pending=''
        if pending.strip():raise ValueError('schema incomplete')
    @contextmanager
    def tx(self,write=True):
        db=sqlite3.connect(self.path,timeout=5,isolation_level=None)
        db.row_factory=sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('PRAGMA synchronous=FULL')
        try:
            db.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
            yield db
            db.commit()
        except BaseException:
            db.rollback();raise
        finally:db.close()
    def check_marker(self,db):
        row=db.execute('SELECT seal FROM rehearsal_marker WHERE id=1').fetchone()
        if not row or row['seal']!=self.seal or seal()!=self.seal:raise ValueError('unreviewed build')
    def provision(self,tenant,subject,account):
        if not all(map(ident,(tenant,subject,account))):raise ValueError('fixture identity')
        with self.tx() as db:
            self.check_marker(db)
            db.execute('INSERT INTO authority VALUES(?,?,?,1,1,1,0,0,1,1,0,0)',(tenant,subject,account))
    def issue(self,tenant,subject,device):
        if not all(map(ident,(tenant,subject,device))):raise ValueError('fixture identity')
        with self.tx() as db:
            self.check_marker(db)
            a=db.execute('SELECT * FROM authority WHERE tenant=? AND subject=? AND enabled=1 AND deletion=0',(tenant,subject)).fetchone()
            if not a:raise PermissionError('unavailable')
            token=secrets.token_hex(32);sid='fixture-session-'+secrets.token_hex(12)
            db.execute('INSERT INTO sessions VALUES(?,?,?,?,?,?,?,1)',(hash_token(token),sid,tenant,subject,device,a['epoch'],self.clock()+300))
            return token
    def observe(self,db,token,intent):
        self.check_marker(db)
        if type(token) is not str or not re.fullmatch(r'[0-9a-f]{64}',token) or not ident(intent):raise PermissionError('unavailable')
        a=db.execute('SELECT a.*,s.session,s.device,s.active FROM sessions s JOIN authority a USING(tenant,subject) WHERE s.token_hash=? AND s.active=1 AND s.expires>? AND s.epoch=a.epoch',(hash_token(token),self.clock())).fetchone()
        if not a:raise PermissionError('unavailable')
        key=(a['tenant'],a['subject'])
        rows=db.execute('SELECT * FROM events WHERE tenant=? AND subject=? ORDER BY version',key).fetchall()
        history=[json.loads(r['payload']) for r in rows]
        if len(rows)!=a['advanced_rev'] or any(r['version']!=i+1 or r['command_id']!=history[i].get('id') or history[i].get('expectedVersion')!=i for i,r in enumerate(rows)):raise ValueError('journal integrity')
        receipt=db.execute('SELECT payload FROM receipts WHERE tenant=? AND subject=? AND intent=?',(*key,intent)).fetchone()
        return dict(schema=1,account=a['account'],subject=a['subject'],session=a['session'],tenant=a['tenant'],device=a['device'],epoch=a['epoch'],identityRevision=a['identity_rev'],consentRevision=a['consent_rev'],sharedRevision=a['shared_rev'],advancedRevision=a['advanced_rev'],enabled=bool(a['enabled']),active=bool(a['active']),consent=bool(a['consent']),safetyHold=bool(a['safety']),deletionPending=bool(a['deletion']),namespace='self-authored',validatorSeal=self.seal,history=history,receipt=json.loads(receipt['payload']) if receipt else None)
    def control(self,tenant,subject,kind):
        # Trusted fixture-only native control; intentionally not client-facing.
        changes={'native-append':'shared_rev=shared_rev+1','pause':'safety=1,shared_rev=shared_rev+1','consent-off':'consent=0,consent_rev=consent_rev+1,shared_rev=shared_rev+1','consent-on':'consent=1,consent_rev=consent_rev+1,shared_rev=shared_rev+1','delete-review':'deletion=1,shared_rev=shared_rev+1','identity-change':'identity_rev=identity_rev+1,shared_rev=shared_rev+1','revoke':'enabled=0,epoch=epoch+1,shared_rev=shared_rev+1'}
        if kind not in changes:raise ValueError('control')
        with self.tx() as db:
            self.check_marker(db)
            key=(tenant,subject)
            if db.execute('UPDATE authority SET '+changes[kind]+' WHERE tenant=? AND subject=?',key).rowcount!=1:raise ValueError('scope')
            v=db.execute('SELECT shared_rev FROM authority WHERE tenant=? AND subject=?',key).fetchone()[0]
            db.execute('INSERT INTO native_events VALUES(?,?,?,?)',(*key,v,kind))
            if kind=='revoke':db.execute('UPDATE sessions SET active=0 WHERE tenant=? AND subject=?',key)
    def snapshot(self,token,intent):
        with self.tx(write=False) as db:return self.observe(db,token,intent)
    def append(self,token,request,*,between=None,fail_at=None):
        # Test hooks are not part of request; no untrusted runtime can inject them.
        if type(request) is not dict or len(encode(request).encode())>262144:raise ValueError('request bound')
        req=json.loads(encode(request))
        before=self.snapshot(token,req.get('intent'))
        decision=review(req,before) # expensive validation outside write lock
        if decision.get('status') not in ('advanced-append-review-candidate','exact-committed-readback-candidate'):
            return dict(status='held',reason=decision.get('reason'))
        if between:between()
        with self.tx() as db:
            current=self.observe(db,token,req['intent'])
            if encode(current)!=encode(before):return dict(status='held',reason='authority changed before commit')
            if decision['status']=='exact-committed-readback-candidate':
                return dict(status='replayed',receipt=current['receipt'])
            key=(current['tenant'],current['subject'])
            b=decision['binding']
            if any(b[k]!=current[k] for k in ('account','subject','session','tenant','device','epoch','identityRevision','consentRevision','sharedRevision','advancedRevision','validatorSeal')):raise ValueError('binding mismatch')
            for i,c in enumerate(req['commands']):
                db.execute('INSERT INTO events VALUES(?,?,?,?,?)',(*key,current['advancedRevision']+i+1,c['id'],encode(c)))
                if fail_at=='after-first-event' and i==0:raise RuntimeError('injected interruption')
            version=current['advancedRevision']+len(req['commands'])
            if db.execute('UPDATE authority SET advanced_rev=?,shared_rev=shared_rev+1 WHERE tenant=? AND subject=? AND advanced_rev=? AND shared_rev=?',(version,*key,current['advancedRevision'],current['sharedRevision'])).rowcount!=1:raise ValueError('stale head')
            receipt=dict(binding=b,state='committed',committedRevision=version)
            db.execute('INSERT INTO receipts VALUES(?,?,?,?)',(*key,req['intent'],encode(receipt)))
            if fail_at=='after-receipt':raise RuntimeError('injected interruption')
        if fail_at=='lost-response':raise ConnectionError('injected lost acknowledgement')
        return dict(status='applied',receipt=receipt)
