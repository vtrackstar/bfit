"""Disposable native assignment transaction experiment, not a production migration.
The review payload is a trusted fixture seam, not the JS semantic validator or an API.
"""
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SCHEMA = """
CREATE TABLE occurrence(tenant TEXT, id TEXT, program TEXT NOT NULL, version INTEGER NOT NULL, revision INTEGER NOT NULL, context_revision INTEGER NOT NULL, active INTEGER NOT NULL, PRIMARY KEY(tenant,id));
CREATE TABLE grant_row(tenant TEXT, occurrence TEXT, actor TEXT, athlete TEXT, PRIMARY KEY(tenant,occurrence,actor,athlete), FOREIGN KEY(tenant,occurrence) REFERENCES occurrence(tenant,id));
CREATE TABLE assignment(tenant TEXT, occurrence TEXT, athlete TEXT, id TEXT UNIQUE NOT NULL, version INTEGER NOT NULL, state TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,athlete), FOREIGN KEY(tenant,occurrence) REFERENCES occurrence(tenant,id));
CREATE TABLE receipt(tenant TEXT, occurrence TEXT, request TEXT, actor TEXT NOT NULL, digest TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,request), FOREIGN KEY(tenant,occurrence) REFERENCES occurrence(tenant,id));
"""

class Held(Exception):
    pass


def connect(path):
    db = sqlite3.connect(path, timeout=10, isolation_level=None)
    db.execute('PRAGMA foreign_keys=ON')
    return db


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True)


def submit(db, tenant, occurrence, actor, request, review, fault=None):
    # Trusted fixture review: expected occurrence/context revisions and exact proposed
    # recipient partition. Real service must recompute semantic review in this transaction.
    digest = hashlib.sha256(canonical(review).encode()).hexdigest()
    db.execute('BEGIN IMMEDIATE')
    try:
        row = db.execute('SELECT program,version,revision,context_revision,active FROM occurrence WHERE tenant=? AND id=?', (tenant, occurrence)).fetchone()
        allowed = {a[0] for a in db.execute('SELECT athlete FROM grant_row WHERE tenant=? AND occurrence=? AND actor=?', (tenant, occurrence, actor))}
        if not row or not row[4] or not allowed:
            raise Held('scope held')
        prior = db.execute('SELECT actor,digest,result FROM receipt WHERE tenant=? AND occurrence=? AND request=?', (tenant, occurrence, request)).fetchone()
        if prior:
            result = json.loads(prior[2])
            if prior[:2] != (actor, digest) or not set(result['recipients']) <= allowed:
                raise Held('receipt held')
            db.commit()
            return result, 'retry'
        if [review['program'], review['version'], review['base'], review['context']] != list(row[:4]):
            raise Held('stale review')
        groups = [review[k] for k in ('add', 'retain', 'exclude')]
        recipients = [a for group in groups for a in group]
        if not review['add'] or len(recipients) > 1000 or len(set(recipients)) != len(recipients) or not set(recipients) <= allowed:
            raise Held('invalid partition')
        existing = {a[0]: list(a[1:]) for a in db.execute('SELECT athlete,id,version,state FROM assignment WHERE tenant=? AND occurrence=?', (tenant, occurrence))}
        if set(existing) != set(review['retain']) or not set(existing) <= allowed:
            raise Held('changed existing assignments')
        accepted = []
        for athlete in review['add']:
            identity = hashlib.sha256(canonical([tenant, occurrence, athlete]).encode()).hexdigest()
            db.execute('INSERT INTO assignment VALUES(?,?,?,?,?,?)', (tenant, occurrence, athlete, identity, row[1], 'scheduled'))
            accepted.append([athlete, identity])
        result = {'revision': row[2]+1, 'recipients': recipients, 'accepted': accepted, 'retained': existing, 'excluded': review['exclude']}
        if fault == 'crash':
            os._exit(71)
        if fault == 'rollback':
            raise Held('injected interruption')
        if db.execute('UPDATE occurrence SET revision=revision+1 WHERE tenant=? AND id=? AND revision=? AND context_revision=?', (tenant, occurrence, row[2], row[3])).rowcount != 1:
            raise Held('revision fence')
        db.execute('INSERT INTO receipt VALUES(?,?,?,?,?,?)', (tenant, occurrence, request, actor, digest, canonical(result)))
        db.commit()
        if fault == 'lost-ack':
            os._exit(72)
        return result, 'new'
    except BaseException:
        db.rollback()
        raise


def qualify(path):
    db = connect(path)
    db.executescript(SCHEMA)
    for tenant, occurrence in [('org','day'), ('org','other-day'), ('other','day')]:
        db.execute('INSERT INTO occurrence VALUES(?,?,?,2,0,1,1)', (tenant, occurrence, 'plan'))
        for actor in ('coach','assistant'):
            for athlete in ('old','a','b','c','d','e'):
                db.execute('INSERT INTO grant_row VALUES(?,?,?,?)', (tenant, occurrence, actor, athlete))
    db.execute("INSERT INTO assignment VALUES('org','day','old','original',1,'pending-offline')")
    n = 0
    def check(name, condition):
        nonlocal n
        assert condition, name
        n += 1
        print('PASS', name)
    def rejected(fn):
        try:
            fn()
        except (Held, sqlite3.IntegrityError):
            return True
        return False
    def review(base=0, add=None, retain=None, exclude=None, context=1):
        return dict(program='plan', version=2, base=base, context=context, add=['a','b'] if add is None else add, retain=['old'] if retain is None else retain, exclude=['c'] if exclude is None else exclude)
    def send(req, r, actor='coach', fault=None):
        return submit(db,'org','day',actor,req,r,fault)
    def count(table):
        return db.execute(f"SELECT count(*) FROM {table} WHERE tenant='org' AND occurrence='day'").fetchone()[0]
    r = review()
    check('failure rolls back entire bulk batch', rejected(lambda:send('first',r,fault='rollback')) and count('assignment')==1 and count('receipt')==0)
    result, status = send('first',r)
    check('two additions, retained original and exact excluded receipt', status=='new' and len(result['accepted'])==2 and result['retained']['old']==['original',1,'pending-offline'] and result['excluded']==['c'])
    db.close(); db=connect(path)
    check('reopen and retry identical request', send('first',r)==(result,'retry') and count('assignment')==3)
    check('changed payload held', rejected(lambda:send('first',review(exclude=['d']))))
    check('other coach cannot read receipt', rejected(lambda:send('first',r,'assistant')))
    check('stale review held', rejected(lambda:send('new',r)))
    db.execute("UPDATE occurrence SET context_revision=2 WHERE tenant='org' AND id='day'")
    check('changed permission or inventory fence held', rejected(lambda:send('stale-context',review(1,['c'],['old','a','b'],[]))))
    db.execute("DELETE FROM grant_row WHERE tenant='org' AND occurrence='day' AND actor='coach' AND athlete='c'")
    check('revoked excluded recipient denies receipt disclosure', rejected(lambda:send('first',r)))
    db.execute("INSERT INTO grant_row VALUES('org','day','coach','c')")
    def writer(actor):
        c=connect(path)
        try:
            return submit(c,'org','day',actor,'race-'+actor,review(1,['c'],['old','a','b'],[],2))[1]
        except Held:
            return 'held'
        finally:
            c.close()
    with ThreadPoolExecutor(max_workers=2) as pool:
        race=list(pool.map(writer,['coach','assistant']))
    check('two competing coaches exactly one commit', sorted(race)==['held','new'] and count('assignment')==4 and count('receipt')==2)
    check('pending offline original still intact', db.execute("SELECT version,state FROM assignment WHERE id='original'").fetchone()==(1,'pending-offline'))
    check('duplicate logical athlete rejected by database constraint', rejected(lambda:db.execute("INSERT INTO assignment VALUES('org','day','a','duplicate',2,'scheduled')")))
    check('same athlete different occurrence permitted', submit(db,'org','other-day','coach','separate',review(0,['a'],[],[]))[1]=='new')
    check('same occurrence label different tenant isolated', submit(db,'other','day','coach','separate',review(0,['a'],[],[]))[1]=='new')
    rr=review(2,['d','e'],['old','a','b','c'],[],2)
    def child(fault):
        code='from assignment_store_qualification import connect,submit; import sys,json; submit(connect(sys.argv[1]),"org","day","coach","crash",json.loads(sys.argv[2]),sys.argv[3])'
        return subprocess.run([sys.executable,'-c',code,str(path),canonical(rr),fault],cwd=Path(__file__).parent,timeout=15).returncode
    check('real process exits before commit', child('crash')==71)
    db.close(); db=connect(path)
    check('crash leaves no partial assignment or receipt', count('assignment')==4 and count('receipt')==2)
    check('real process exits after commit before acknowledgement', child('lost-ack')==72)
    db.close(); db=connect(path)
    check('lost acknowledgement returns durable receipt', send('crash',rr)[1]=='retry' and count('assignment')==6 and count('receipt')==3)
    db.execute("UPDATE occurrence SET active=0 WHERE tenant='org' AND id='day'")
    check('retired occurrence denies receipt', rejected(lambda:send('crash',rr)))
    # Exercise the same 400-recipient shape as the organizational preview, without
    # claiming real equipment semantics or production throughput.
    db.execute("INSERT INTO occurrence VALUES('scale','day','plan',2,0,1,1)")
    cohort = [f'athlete-{i:04d}' for i in range(400)]
    db.executemany("INSERT INTO grant_row VALUES('scale','day','coach',?)", [(a,) for a in cohort])
    large = review(0,cohort[:200],[],cohort[200:])
    def large_send(req, r, fault=None):
        return submit(db,'scale','day','coach',req,r,fault)
    def large_count():
        return db.execute("SELECT count(*) FROM assignment WHERE tenant='scale' AND occurrence='day'").fetchone()[0]
    check('400-recipient bulk fault leaves zero assignments', rejected(lambda:large_send('bulk',large,'rollback')) and large_count()==0)
    bulk, status = large_send('bulk',large)
    check('400-recipient reviewed partition stored exactly', status=='new' and large_count()==200 and len(bulk['accepted'])==200 and len(bulk['excluded'])==200)
    check('large retry leaves exactly 200 assignments', large_send('bulk',large)==(bulk,'retry') and large_count()==200)
    db.execute("DELETE FROM grant_row WHERE tenant='scale' AND occurrence='day' AND actor='coach' AND athlete=?", (cohort[-1],))
    db.execute("UPDATE occurrence SET context_revision=2 WHERE tenant='scale' AND id='day'")
    follow = review(1,cohort[200:],cohort[:200],[],2)
    check('one revoked recipient holds entire second batch', rejected(lambda:large_send('follow',follow)) and large_count()==200)
    db.execute("INSERT INTO grant_row VALUES('scale','day','coach',?)", (cohort[-1],))
    check('second authorized reviewed batch preserves first 200', large_send('follow',follow)[1]=='new' and large_count()==400)
    check('large assignment identities globally distinct', db.execute("SELECT count(DISTINCT id) FROM assignment WHERE tenant='scale'").fetchone()==(400,))
    db.close()
    print(f'{n}/{n} native assignment transaction assertions passed')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        qualify(Path(tmp)/'assignment.sqlite')
