"""Disposable PostgreSQL delta/checkpoint shadow rehearsal.
Only CI-local synthetic records. No live endpoint, active authority, migration,
or actual native semantic approval for the extended sequence.
"""
import os,json,hashlib
from psycopg.types.json import Jsonb
from .store import connect
from .initial_nine_link_durable import require
from .nine_family_server_preflight import exact,integer
from .history_delta_rehearsal import apply,replay,checkpoint,INTERVAL
from .training_sync_snapshot import digest
from .training_sync_control import require_not_fenced,require_sync

def ci_only():
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_COMBINED_DURABLE_HTTP")=="1" and os.environ.get("BFIT_NATIVE_DURABLE_REHEARSAL")=="1","CI shadow only")

def create():
    ci_only()
    with connect() as db,db.transaction():
        db.execute("CREATE SCHEMA bfit_history_shadow")
        db.execute("""CREATE TABLE bfit_history_shadow.head (
            tenant text NOT NULL, owner_id text NOT NULL, revision integer NOT NULL CHECK(revision>=1),
            digest text NOT NULL, PRIMARY KEY(tenant,owner_id))""")
        db.execute("""CREATE TABLE bfit_history_shadow.anchor (
            tenant text NOT NULL, owner_id text NOT NULL, revision integer NOT NULL CHECK(revision>=1),
            digest text NOT NULL, body jsonb NOT NULL, PRIMARY KEY(tenant,owner_id,revision),
            FOREIGN KEY(tenant,owner_id) REFERENCES bfit_history_shadow.head)""")
        db.execute("""CREATE TABLE bfit_history_shadow.event (
            tenant text NOT NULL, owner_id text NOT NULL, revision integer NOT NULL CHECK(revision>=2),
            intent text NOT NULL, body jsonb NOT NULL, fingerprint text NOT NULL,
            PRIMARY KEY(tenant,owner_id,revision), UNIQUE(tenant,owner_id,intent),
            FOREIGN KEY(tenant,owner_id) REFERENCES bfit_history_shadow.head)""")

def lock(db,t,o):
    ci_only()
    require(all(isinstance(x,str) and x.startswith("fixture-scale-") and len(x)<100 for x in (t,o)),"fixture scope only")
    db.execute("SET LOCAL lock_timeout = '5s'")
    db.execute("SET LOCAL statement_timeout = '10s'")
    # Shared with existing control/fence path while qualification is isolated.
    # Owner-scoped lock migration must be coordinated across all writers.
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(t,))

def guard(db,t,o,session_guard,write=False):
    a=session_guard(db)
    require(exact(a,("subject","tenant","epoch","verified","fresh","sessionActive")) and a["subject"]==o and a["tenant"]==t and integer(a["epoch"]) and all(a[k] is True for k in ("verified","fresh","sessionActive")),"owner session required")
    (require_sync if write else require_not_fenced)(db,t,o)
    return a.copy()

def fingerprint(e):
    return hashlib.sha256(json.dumps(e,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()

def seed(t,o,rows,session_guard):
    ci_only();a=checkpoint(rows,1)
    with connect() as db,db.transaction():
        lock(db,t,o);identity=guard(db,t,o,session_guard,True)
        db.execute("INSERT INTO bfit_history_shadow.head VALUES (%s,%s,1,%s)",(t,o,a["digest"]))
        db.execute("INSERT INTO bfit_history_shadow.anchor VALUES (%s,%s,1,%s,%s)",(t,o,a["digest"],Jsonb(a)))
        require(guard(db,t,o,session_guard,True)==identity,"session changed")

def recover(db,t,o,rev):
    a=db.execute("SELECT revision,digest,body FROM bfit_history_shadow.anchor WHERE tenant=%s AND owner_id=%s AND revision<=%s ORDER BY revision DESC LIMIT 1",(t,o,rev)).fetchone()
    require(a and a["revision"]==1+((rev-1)//INTERVAL)*INTERVAL and a["body"]["revision"]==a["revision"],"missing checkpoint")
    if a["revision"]>1:
        e=db.execute("SELECT body,fingerprint FROM bfit_history_shadow.event WHERE tenant=%s AND owner_id=%s AND revision=%s",(t,o,a["revision"])).fetchone()
        require(e and fingerprint(e["body"])==e["fingerprint"] and e["body"]["nextDigest"]==a["digest"],"checkpoint receipt mismatch")
    events=db.execute("SELECT revision,body,fingerprint FROM bfit_history_shadow.event WHERE tenant=%s AND owner_id=%s AND revision>%s AND revision<=%s ORDER BY revision LIMIT %s",(t,o,a["revision"],rev,INTERVAL)).fetchall()
    require([e["revision"] for e in events]==list(range(a["revision"]+1,rev+1)) and all(fingerprint(e["body"])==e["fingerprint"] for e in events),"event inventory mismatch")
    return replay(a["body"],[e["body"] for e in events],rev,expected_anchor_digest=a["digest"])

def read(t,o,rev,session_guard):
    ci_only()
    with connect() as db,db.transaction():
        lock(db,t,o);identity=guard(db,t,o,session_guard)
        h=db.execute("SELECT revision,digest FROM bfit_history_shadow.head WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()
        require(h and integer(rev) and 1<=rev<=h["revision"],"shadow revision unavailable")
        rows=recover(db,t,o,rev)
        require(rev!=h["revision"] or digest(rows)==h["digest"],"head mismatch")
        require(guard(db,t,o,session_guard)==identity,"session changed")
        return rows

def append(t,o,e,intent,session_guard,*,test_interrupt=None):
    ci_only()
    require(isinstance(intent,str) and intent.startswith("fixture-shadow-") and len(intent)<100 and isinstance(e,dict) and integer(e.get("revision")) and e["revision"]>=2,"shadow append only")
    rev=e["revision"];f=fingerprint(e)
    with connect() as db,db.transaction():
        lock(db,t,o);identity=guard(db,t,o,session_guard,True)
        h=db.execute("SELECT revision,digest FROM bfit_history_shadow.head WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()
        require(h,"missing shadow seed")
        prior=db.execute("SELECT revision,body,fingerprint FROM bfit_history_shadow.event WHERE tenant=%s AND owner_id=%s AND intent=%s",(t,o,intent)).fetchone()
        if prior:
            require(prior["revision"]==rev<=h["revision"] and prior["body"]==e and prior["fingerprint"]==f and digest(recover(db,t,o,rev))==e["nextDigest"],"intent conflict")
            require(guard(db,t,o,session_guard,True)==identity,"session changed")
            return "replay-noop"
        require(h["revision"]==rev-1 and h["digest"]==e.get("baseDigest"),"stale shadow revision")
        old=recover(db,t,o,rev-1);next_rows=apply(old,e,rev)
        db.execute("INSERT INTO bfit_history_shadow.event VALUES (%s,%s,%s,%s,%s,%s)",(t,o,rev,intent,Jsonb(e),f))
        if (rev-1)%INTERVAL==0:
            a=checkpoint(next_rows,rev)
            db.execute("INSERT INTO bfit_history_shadow.anchor VALUES (%s,%s,%s,%s,%s)",(t,o,rev,a["digest"],Jsonb(a)))
        if test_interrupt is not None:test_interrupt()
        updated=db.execute("UPDATE bfit_history_shadow.head SET revision=%s,digest=%s WHERE tenant=%s AND owner_id=%s AND revision=%s AND digest=%s",(rev,e["nextDigest"],t,o,rev-1,e["baseDigest"]))
        require(updated.rowcount==1 and recover(db,t,o,rev)==next_rows,"exact append readback")
        require(guard(db,t,o,session_guard,True)==identity,"session changed")
        return "committed"

def drop():
    ci_only()
    with connect() as db,db.transaction():
        db.execute("DROP TABLE bfit_history_shadow.event,bfit_history_shadow.anchor,bfit_history_shadow.head")
        db.execute("DROP SCHEMA bfit_history_shadow")
