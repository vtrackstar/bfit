"""Bounded logical archive and durable restore rehearsal, CI-only.
Plain in-memory fictional archive, never a real backup product or live copy.
No changes to the authority, customer data, provider or external storage.
"""
import json,hashlib
from time import perf_counter
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold
from .initial_nine_link_durable import require
from . import history_shadow_rehearsal as shadow
from .history_chain_integrity_rehearsal import (inventory,archive_bytes,verify,
    verify_inventory,reference,MAX_INVENTORY_BYTES)

def decode(raw,t,o,expected):
    shadow.ci_only()
    require(isinstance(raw,bytes) and len(raw)<=MAX_INVENTORY_BYTES,"archive budget")
    require(hashlib.sha256(raw).hexdigest()==expected,"archive seal mismatch")
    a=json.loads(raw)
    require(set(a)=={"tenant","owner","head","anchors","events"} and a["tenant"]==t and a["owner"]==o,"archive owner mismatch")
    inv={k:a[k] for k in ("head","anchors","events")}
    require(archive_bytes(t,o,**inv)==raw,"archive canonical bytes mismatch")
    verify_inventory(t,o,inv,expected)
    return inv

def exists(db):
    return db.execute("SELECT to_regnamespace('bfit_history_restore') IS NOT NULL AS present").fetchone()["present"]

def restore(raw,t,o,expected,auth,*,interrupt=False):
    inv=decode(raw,t,o,expected)
    with connect() as db,db.transaction():
        shadow.lock(db,t,o)
        identity=shadow.guard(db,t,o,auth,True)
        require(not exists(db),"restore target already exists")
        db.execute("CREATE SCHEMA bfit_history_restore")
        # Clone structural constraints and indexes only, never source data.
        for table in ("head","anchor","event"):
            db.execute(f"CREATE TABLE bfit_history_restore.{table} (LIKE bfit_history_shadow.{table} INCLUDING ALL)")
        for table in ("anchor","event"):
            db.execute(f"ALTER TABLE bfit_history_restore.{table} ADD FOREIGN KEY (tenant,owner_id) REFERENCES bfit_history_restore.head")
        h=inv["head"]
        db.execute("INSERT INTO bfit_history_restore.head VALUES (%s,%s,%s,%s)",(t,o,h["revision"],h["digest"]))
        with db.cursor() as cur:
            cur.executemany("INSERT INTO bfit_history_restore.anchor VALUES (%s,%s,%s,%s,%s)",[(t,o,a["revision"],a["digest"],Jsonb(a["body"])) for a in inv["anchors"]])
            if interrupt:raise Hold("intentional restore interruption")
            cur.executemany("INSERT INTO bfit_history_restore.event VALUES (%s,%s,%s,%s,%s,%s)",[(t,o,e["revision"],e["intent"],Jsonb(e["body"]),e["fingerprint"]) for e in inv["events"]])
        require(archive_bytes(t,o,**inventory(db,t,o,"bfit_history_restore"))==raw,"restored bytes mismatch")
        require(shadow.guard(db,t,o,auth,True)==identity,"restore session changed")

def run(t,o,auth,anchors,deltas,latest):
    shadow.ci_only()
    expected=reference(t,o,anchors,deltas)
    with connect() as db,db.transaction():
        shadow.lock(db,t,o);identity=shadow.guard(db,t,o,auth)
        raw=archive_bytes(t,o,**inventory(db,t,o))
        require(shadow.guard(db,t,o,auth)==identity and not exists(db),"source session or restore target")
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected denial: "+str(exc));return
        raise AssertionError("expected denial")
    denied(lambda:decode(raw+b"x",t,o,expected),"archive seal mismatch")
    denied(lambda:decode(raw,t,o+"-foreign",expected),"archive owner mismatch")
    denied(lambda:restore(raw,t,o,expected,auth,interrupt=True),"intentional restore interruption")
    with connect() as db:require(not exists(db),"partial restore committed")
    start=perf_counter()
    restore(raw,t,o,expected,auth)
    elapsed=round((perf_counter()-start)*1000,2)
    try:
        with connect() as db,db.transaction():
            require(verify(db,t,o,auth,expected,"bfit_history_restore")==latest,"restored full chain")
            require(archive_bytes(t,o,**inventory(db,t,o))==raw,"source changed")
        denied(lambda:restore(raw,t,o,expected,auth),"restore target already exists")
    finally:
        with connect() as db,db.transaction():
            shadow.lock(db,t,o)
            db.execute("DROP TABLE bfit_history_restore.event,bfit_history_restore.anchor,bfit_history_restore.head")
            db.execute("DROP SCHEMA bfit_history_restore")
    with connect() as db,db.transaction():
        shadow.lock(db,t,o)
        require(not exists(db) and archive_bytes(t,o,**inventory(db,t,o))==raw,"cleanup or source mismatch")
    print(json.dumps(dict(audit="combined-shadow-logical-restore",archiveBytes=len(raw),restoreMs=elapsed,referenceSeal=expected,exactRestoreAcrossConnections=True,tamperedArchiveDenied=True,foreignOwnerDenied=True,interruptedRestoreRolledBack=True,duplicateRestoreDenied=True,sourceUnchanged=True,restoreNamespaceRemoved=True,encryptedBackup=False,providerBackup=False,activeAuthorityChanged=False,releaseAdmission=False)))
