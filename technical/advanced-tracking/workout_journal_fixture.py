"""Isolated SQLite fixture, no network, real accounts, or production integration."""
import hashlib
import json
import re
import secrets
import sqlite3
from contextlib import contextmanager

SCHEMA = """
CREATE TABLE IF NOT EXISTS account (tenant TEXT, subject TEXT, epoch INTEGER NOT NULL, active INTEGER NOT NULL CHECK(active IN(0,1)), version INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(tenant,subject));
CREATE TABLE IF NOT EXISTS session_token (digest TEXT PRIMARY KEY, tenant TEXT NOT NULL, subject TEXT NOT NULL, epoch INTEGER NOT NULL, expires INTEGER NOT NULL, FOREIGN KEY(tenant,subject) REFERENCES account(tenant,subject));
CREATE TABLE IF NOT EXISTS fence (tenant TEXT, subject TEXT, PRIMARY KEY(tenant,subject), FOREIGN KEY(tenant,subject) REFERENCES account(tenant,subject));
CREATE TABLE IF NOT EXISTS journal (tenant TEXT, subject TEXT, version INTEGER NOT NULL CHECK(version>0), command_id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(tenant,subject,version), UNIQUE(tenant,subject,command_id), FOREIGN KEY(tenant,subject) REFERENCES account(tenant,subject));
CREATE TRIGGER IF NOT EXISTS journal_no_update BEFORE UPDATE ON journal BEGIN SELECT RAISE(ABORT,'immutable journal'); END;
CREATE TRIGGER IF NOT EXISTS journal_no_delete BEFORE DELETE ON journal BEGIN SELECT RAISE(ABORT,'immutable journal'); END;
CREATE TRIGGER IF NOT EXISTS fence_no_delete BEFORE DELETE ON fence BEGIN SELECT RAISE(ABORT,'immutable fence'); END;
CREATE TRIGGER IF NOT EXISTS fence_no_update BEFORE UPDATE ON fence BEGIN SELECT RAISE(ABORT,'immutable fence'); END;
CREATE TRIGGER IF NOT EXISTS journal_fence BEFORE INSERT ON journal WHEN EXISTS(SELECT 1 FROM fence WHERE tenant=NEW.tenant AND subject=NEW.subject) BEGIN SELECT RAISE(ABORT,'fenced'); END;
"""

def ident(value):
    return isinstance(value,str) and re.fullmatch(r'fixture-[a-z0-9-]{1,90}',value) is not None

def encode(value):
    return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

class Journal:
    def __init__(self,path,*,clock,validate,fictional=False):
        if fictional is not True or not callable(clock) or not callable(validate): raise ValueError('fixture only')
        self.path,self.clock,self.validate=path,clock,validate
        with self.tx() as db: db.executescript(SCHEMA)

    @contextmanager
    def tx(self):
        db=sqlite3.connect(self.path,timeout=5,isolation_level=None)
        db.row_factory=sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('PRAGMA synchronous=FULL')
        try:
            db.execute('BEGIN IMMEDIATE')
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally: db.close()

    def provision(self,tenant,subject,*,fictional=False):
        if fictional is not True or not all(map(ident,(tenant,subject))): raise ValueError('fixture identity')
        with self.tx() as db: db.execute('INSERT INTO account(tenant,subject,epoch,active) VALUES(?,?,1,1)',(tenant,subject))

    def issue(self,tenant,subject,*,fictional=False):
        if fictional is not True: raise PermissionError('fixture only')
        with self.tx() as db:
            a=db.execute('SELECT * FROM account WHERE tenant=? AND subject=? AND active=1 AND NOT EXISTS(SELECT 1 FROM fence WHERE tenant=? AND subject=?)',(tenant,subject,tenant,subject)).fetchone()
            if not a: raise PermissionError('unavailable')
            token=secrets.token_hex(32)
            db.execute('INSERT INTO session_token VALUES(?,?,?,?,?)',(digest(token),tenant,subject,a['epoch'],self.clock()+300))
            return token

    def _resolve(self,db,token):
        if not isinstance(token,str) or re.fullmatch(r'[a-f0-9]{64}',token) is None: raise PermissionError('unavailable')
        a=db.execute('SELECT a.* FROM session_token s JOIN account a USING(tenant,subject) WHERE s.digest=? AND s.expires>? AND s.epoch=a.epoch AND a.active=1 AND NOT EXISTS(SELECT 1 FROM fence f WHERE f.tenant=a.tenant AND f.subject=a.subject)',(digest(token),self.clock())).fetchone()
        if not a: raise PermissionError('unavailable')
        return a

    def _history(self,db,a):
        rows=db.execute('SELECT version,command_id,payload FROM journal WHERE tenant=? AND subject=? ORDER BY version',(a['tenant'],a['subject'])).fetchall()
        if len(rows)!=a['version'] or any(r['version']!=i+1 for i,r in enumerate(rows)): raise ValueError('journal integrity')
        return [json.loads(r['payload']) for r in rows]

    def read(self,token):
        with self.tx() as db:
            a=self._resolve(db,token)
            return {'version':a['version'],'commands':self._history(db,a)}

    def append(self,token,command):
        if not isinstance(command,dict) or not ident(command.get('id')) or type(command.get('expectedVersion')) is not int or command['expectedVersion']<0: raise ValueError('command shape')
        payload=encode(command)
        if len(payload.encode())>65536: raise ValueError('command limit')
        with self.tx() as db:
            a=self._resolve(db,token)
            if command.get('epoch')!=a['epoch'] or type(command.get('epoch')) is not int: raise PermissionError('stale grant')
            key=(a['tenant'],a['subject'])
            old=db.execute('SELECT version,payload FROM journal WHERE tenant=? AND subject=? AND command_id=?',(*key,command['id'])).fetchone()
            if old:
                if old['payload']!=payload: raise ValueError('idempotency conflict')
                return {'status':'replayed','version':old['version']}
            if a['version']!=command['expectedVersion']: raise ValueError('stale version')
            if a['version']>=1000: raise ValueError('fixture quota')
            history=self._history(db,a)
            # Server-owned callback, never provided by a request. Must validate full domain history.
            if self.validate({'tenant':key[0],'subject':key[1],'epoch':a['epoch']},history,json.loads(payload)) is not True: raise ValueError('domain rejected')
            version=a['version']+1
            db.execute('INSERT INTO journal VALUES(?,?,?,?,?)',(*key,version,command['id'],payload))
            db.execute('UPDATE account SET version=? WHERE tenant=? AND subject=? AND version=?',(version,*key,a['version']))
            return {'status':'applied','version':version}

    def revoke(self,tenant,subject,*,fence=False,fictional=False):
        if fictional is not True: raise PermissionError('fixture only')
        with self.tx() as db:
            if fence: db.execute('INSERT INTO fence VALUES(?,?)',(tenant,subject))
            db.execute('UPDATE account SET active=0,epoch=epoch+1 WHERE tenant=? AND subject=?',(tenant,subject))
            db.execute('DELETE FROM session_token WHERE tenant=? AND subject=?',(tenant,subject))
