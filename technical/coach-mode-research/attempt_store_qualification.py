"""Disposable SQLite transaction experiment; fictional reps only, not an app migration."""
import json
import os
import subprocess
import sys
import sqlite3
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE attempt(scope TEXT PRIMARY KEY, revision INTEGER NOT NULL, active INTEGER NOT NULL);
CREATE TABLE membership(scope TEXT REFERENCES attempt, actor TEXT, PRIMARY KEY(scope,actor));
CREATE TABLE step(scope TEXT REFERENCES attempt, id TEXT, PRIMARY KEY(scope,id));
CREATE TABLE event(scope TEXT, id TEXT, step TEXT, previous TEXT, actor TEXT, reps INTEGER NOT NULL CHECK(reps BETWEEN 0 AND 999), PRIMARY KEY(scope,id), FOREIGN KEY(scope,step) REFERENCES step(scope,id), FOREIGN KEY(scope,previous) REFERENCES event(scope,id));
CREATE TABLE head(scope TEXT, step TEXT, event TEXT NOT NULL, PRIMARY KEY(scope,step), FOREIGN KEY(scope,step) REFERENCES step(scope,id), FOREIGN KEY(scope,event) REFERENCES event(scope,id));
CREATE TABLE receipt(scope TEXT REFERENCES attempt, request TEXT, actor TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(scope,request));
"""

class Held(Exception):
    pass


def connect(path):
    db = sqlite3.connect(path, timeout=5, isolation_level=None)
    db.execute('PRAGMA foreign_keys=ON')
    return db


def submit(db, scope, actor, request, base, changes, fault=False):
    # actor stands for independently resolved fixture principal; never a public API.
    payload = json.dumps([base, changes], sort_keys=True, separators=(',', ':'))
    db.execute('BEGIN IMMEDIATE')
    try:
        row = db.execute('SELECT revision,active FROM attempt WHERE scope=?', (scope,)).fetchone()
        if not row or not row[1] or not db.execute('SELECT 1 FROM membership WHERE scope=? AND actor=?', (scope, actor)).fetchone():
            raise Held('access held')
        old = db.execute('SELECT actor,payload,revision FROM receipt WHERE scope=? AND request=?', (scope, request)).fetchone()
        if old:
            if old[:2] != (actor, payload):
                raise Held('receipt collision')
            db.commit()
            return old[2], 'retry'
        if row[0] != base or not changes:
            raise Held('stale or empty')
        for event, step, previous, reps in changes:
            if type(reps) is not int or not 0 <= reps <= 999:
                raise Held('invalid measured reps')
            head = db.execute('SELECT event FROM head WHERE scope=? AND step=?', (scope, step)).fetchone()
            if (head[0] if head else None) != previous:
                raise Held('stale result head')
            db.execute('INSERT INTO event VALUES(?,?,?,?,?,?)', (scope,event,step,previous,actor,reps))
            db.execute('INSERT INTO head VALUES(?,?,?) ON CONFLICT(scope,step) DO UPDATE SET event=excluded.event', (scope,step,event))
        if fault == 'crash':
            os._exit(71)
        if fault:
            raise Held('injected interruption')
        if db.execute('UPDATE attempt SET revision=revision+1 WHERE scope=? AND revision=? AND active=1', (scope,base)).rowcount != 1:
            raise Held('revision fence')
        db.execute('INSERT INTO receipt VALUES(?,?,?,?,?)', (scope,request,actor,payload,base+1))
        db.commit()
        return base+1, 'new'
    except BaseException:
        db.rollback()
        raise


def qualify(path):
    db = connect(path)
    db.executescript(SCHEMA)
    for s in ('a','b'):
        db.execute('INSERT INTO attempt VALUES(?,0,1)', (s,))
        db.execute('INSERT INTO membership VALUES(?,?)', (s,s+'-athlete'))
        db.execute('INSERT INTO step VALUES(?,?)', (s,'set1'))
    checks = []
    def check(name, condition):
        assert condition, name
        checks.append(name)
    def rejected(fn):
        try:
            fn()
        except (Held, sqlite3.IntegrityError):
            return True
        return False
    def send(req, base, change, **kw):
        return submit(db,'a','a-athlete',req,base,change,**kw)
    original = [('e1','set1',None,6)]
    check('original committed', send('r1',0,original)==(1,'new'))
    db.close()
    db = connect(path)
    check('reopen and lost acknowledgement retry', send('r1',0,original)==(1,'retry'))
    check('changed receipt held', rejected(lambda:send('r1',0,[('e1','set1',None,7)])))
    check('foreign actor held', rejected(lambda:submit(db,'a','b-athlete','r1',0,original)))
    check('fault rolls back event and receipt', rejected(lambda:send('r2',1,[('e2','set1','e1',8)],fault=True)))
    check('rollback preserves revision and head', db.execute("SELECT revision FROM attempt WHERE scope='a'").fetchone()==(1,) and db.execute("SELECT event FROM head WHERE scope='a'").fetchone()==('e1',) and db.execute("SELECT count(*) FROM receipt WHERE scope='a'").fetchone()==(1,))
    def writer(n):
        c=connect(path)
        try:
            return submit(c,'a','a-athlete','race'+str(n),1,[('e'+str(n),'set1','e1',n)])
        except Held:
            return 'held'
        finally:
            c.close()
    with ThreadPoolExecutor(max_workers=2) as pool:
        race=list(pool.map(writer,[7,8]))
    check('two writers one commit', race.count((2,'new'))==1 and race.count('held')==1)
    check('original result remains', db.execute("SELECT reps FROM event WHERE scope='a' AND id='e1'").fetchone()==(6,))
    check('exactly one correction event', db.execute("SELECT count(*) FROM event WHERE scope='a'").fetchone()==(2,))
    check('stale head held even with fresh revision', rejected(lambda:send('r3',2,[('e3','set1','e1',9)])))
    current=db.execute("SELECT event FROM head WHERE scope='a'").fetchone()[0]
    check('multi-event batch rollback', rejected(lambda:send('r4',2,[('e4','set1',current,9),('e5','unknown',None,2)])))
    check('no partial batch state', db.execute("SELECT event FROM head WHERE scope='a'").fetchone()==(current,) and db.execute("SELECT count(*) FROM event WHERE scope='a'").fetchone()==(2,))
    child = "from attempt_store_qualification import connect,submit; import sys; submit(connect(sys.argv[1]),'a','a-athlete','crash',2,[('crash-event','set1',sys.argv[2],10)],fault='crash')"
    p = subprocess.run([sys.executable,'-c',child,str(path),current], cwd=Path(__file__).parent, timeout=10)
    check('actual child process terminated before commit', p.returncode==71)
    db.close()
    db=connect(path)
    check('process crash leaves no partial write', db.execute("SELECT event FROM head WHERE scope='a'").fetchone()==(current,) and db.execute("SELECT count(*) FROM event WHERE scope='a'").fetchone()==(2,) and db.execute("SELECT revision FROM attempt WHERE scope='a'").fetchone()==(2,))
    check('crashed request can be retried cleanly', send('crash',2,[('crash-event','set1',current,10)])==(3,'new'))
    child = "from attempt_store_qualification import connect,submit; import os,sys; submit(connect(sys.argv[1]),'a','a-athlete','lost-ack',3,[('ack-event','set1','crash-event',11)]); os._exit(72)"
    p = subprocess.run([sys.executable,'-c',child,str(path)], cwd=Path(__file__).parent, timeout=10)
    check('process terminated after commit before acknowledgement', p.returncode==72)
    db.close()
    db=connect(path)
    check('lost acknowledgement replays durable receipt', send('lost-ack',3,[('ack-event','set1','crash-event',11)])==(4,'retry'))
    check('exactly four event records after crash and retry', db.execute("SELECT count(*) FROM event WHERE scope='a'").fetchone()==(4,))
    check('other scope isolated', db.execute("SELECT revision FROM attempt WHERE scope='b'").fetchone()==(0,))
    db.execute("UPDATE attempt SET active=0 WHERE scope='a'")
    check('retired scope denies old receipt', rejected(lambda:send('r1',0,original)))
    db.close()
    print(f'{len(checks)}/{len(checks)} SQLite transaction assertions passed')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        qualify(Path(tmp)/'fixture.sqlite')
