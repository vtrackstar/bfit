"""CI-only migration staging of existing authoritative fixture histories.
Never switches readers/writers, deletes legacy data, or activates a second authority.
Preserves original receipt identifiers and fields, rather than synthetic intent replacements.
"""
import json,hashlib
from time import perf_counter
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold
from .initial_nine_link_durable import require,validate_nine,PREFIX
from .increment_nine_durable import MAX_REVISIONS
from .nine_family_server_preflight import snapshot_digest,hex_digest
from .training_sync_snapshot import materialize,digest
from .history_delta_rehearsal import event,apply,checkpoint,replay,INTERVAL
from . import history_shadow_rehearsal as shadow

SCOPES={("fixture-aggregate-tenant","fixture-release-two"):11,
        ("fixture-scale-shared","fixture-scale-a"):64}
BUDGET=32*1024*1024

def guard(db,t,o,auth):
    shadow.ci_only()
    require((t,o) in SCOPES,"migration fixture scope")
    return shadow.guard(db,t,o,auth)

def lock(db,t):
    # The existing source writer/control gate must stay exclusive during
    # migration staging; never acquire a shared gate then upgrade it.
    db.execute("SET LOCAL lock_timeout = '5s'")
    db.execute("SET LOCAL statement_timeout = '15s'")
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(t,))

def checksum(value):
    raw=json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()
    require(len(raw)<=BUDGET,"migration byte budget")
    return hashlib.sha256(raw).hexdigest()

def source(db,t,o,auth,expected_revision):
    identity=guard(db,t,o,auth)
    require(not db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s LIMIT 1",(t,o)).fetchone(),"legacy snapshot requires review")
    manifests=db.execute("SELECT revision,intent,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT %s",(t,o,MAX_REVISIONS+1)).fetchall()
    require(expected_revision==SCOPES[(t,o)] and [m["revision"] for m in manifests]==list(range(1,expected_revision+1)),"source revision changed")
    receipts=db.execute("SELECT intent,state,base_digest,local_digest,remote_digest FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s ORDER BY intent LIMIT %s",(t,o,MAX_REVISIONS+1)).fetchall()
    by_intent={x["intent"]:dict(x) for x in receipts}
    require(len(receipts)==len(manifests) and set(by_intent)=={m["intent"] for m in manifests},"unmapped receipt or pending intent")
    prior=None;out=[];payloads=[]
    cloud=snapshot_digest(dict(subject=o,revision=0,quarantined=False,rows=[]),o)
    for m in manifests:
        rev=m["revision"];receipt=by_intent[m["intent"]]
        require(m["intent"].startswith(PREFIX) and receipt["state"]=="committed" and all(hex_digest(receipt[k]) for k in ("base_digest","local_digest","remote_digest")) and receipt["remote_digest"]==cloud,"source receipt chain")
        rows=materialize(db,t,o,m,validator=validate_nine)["payload"]
        cloud=snapshot_digest(dict(subject=o,revision=rev,quarantined=False,rows=rows),o)
        require(rev==1 or receipt["local_digest"]==cloud,"source local digest")
        out.append(dict(revision=rev,receipt=receipt,sourceDigest=m["digest"],snapshotDigest=cloud,anchor=checkpoint(rows,rev) if (rev-1)%INTERVAL==0 else None,delta=event(prior,rows,rev) if prior is not None else None))
        payloads.append(rows);prior=rows
    require(checksum(out) and guard(db,t,o,auth)==identity,"source session changed")
    return out,payloads

def stored(db,t,o):
    return [dict(x["body"]) for x in db.execute("SELECT body FROM bfit_history_migration.stage WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT %s",(t,o,MAX_REVISIONS+1)).fetchall()]

def verify(out,payloads):
    require(len(out)==len(payloads),"stage inventory")
    prior=None
    for i,x in enumerate(out,1):
        require(x["revision"]==i,"stage revision sequence")
        rows=replay(x["anchor"],[],1,expected_anchor_digest=x["sourceDigest"]) if i==1 else apply(prior,x["delta"],i)
        require(rows==payloads[i-1] and digest(rows)==x["sourceDigest"],"exact migrated revision mismatch")
        if (i-1)%INTERVAL==0:require(x["anchor"]==checkpoint(rows,i),"migration checkpoint mismatch")
        else:require(x["anchor"] is None,"unexpected checkpoint")
        prior=rows

def run(identity,next_rows):
    shadow.ci_only()
    with connect() as db,db.transaction():
        db.execute("CREATE SCHEMA bfit_history_migration")
        db.execute("""CREATE TABLE bfit_history_migration.stage (
            tenant text NOT NULL,owner_id text NOT NULL,revision integer NOT NULL,
            intent text NOT NULL,body jsonb NOT NULL,
            PRIMARY KEY(tenant,owner_id,revision),UNIQUE(tenant,owner_id,intent))""")
    reports=[]
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected migration denial: "+str(exc));return
        raise AssertionError("expected migration denial")
    try:
        for (t,o),n in SCOPES.items():
            auth=lambda db:identity(t,o)
            with connect() as db,db.transaction():
                lock(db,t);out,payloads=source(db,t,o,auth,n)
            expected=checksum(out);verify(out,payloads)
            def stage(interrupt=False):
                with connect() as db,db.transaction():
                    lock(db,t);before=guard(db,t,o,auth)
                    now,rows=source(db,t,o,auth,n)
                    require(checksum(now)==expected and rows==payloads,"source changed after review")
                    require(not stored(db,t,o),"stage already exists")
                    with db.cursor() as cur:
                        cur.executemany("INSERT INTO bfit_history_migration.stage VALUES (%s,%s,%s,%s,%s)",[(t,o,x["revision"],x["receipt"]["intent"],Jsonb(x)) for x in now])
                    if interrupt:raise Hold("intentional stage interruption")
                    require(stored(db,t,o)==now and guard(db,t,o,auth)==before,"stage readback mismatch")
            def read_source(who,revision):
                with connect() as db,db.transaction():
                    lock(db,t);return source(db,t,o,who,revision)
            denied(lambda:read_source(auth,n-1),"source revision changed")
            denied(lambda:read_source(lambda db:identity(t,o+"-foreign"),n),"owner session required")
            denied(lambda:stage(True),"intentional stage interruption")
            with connect() as db:require(not stored(db,t,o),"partial migration committed")
            start=perf_counter();stage();ms=round((perf_counter()-start)*1000,2)
            with connect() as db,db.transaction():
                lock(db,t);original,rows=source(db,t,o,auth,n);staged=stored(db,t,o)
                require(checksum(original)==checksum(staged)==expected and original==staged and rows==payloads,"migration source or receipt changed")
                verify(staged,rows)
            denied(stage,"stage already exists")
            if n==64:
                from .history_cutover_gate_rehearsal import run as cutover_gate
                cutover_gate(t,o,auth,out,payloads,next_rows)
            reports.append(dict(revisions=n,receiptCount=len(out),checkpoints=sum(x["anchor"] is not None for x in out),exactAllRevisions=True,originalReceiptsPreserved=True,sourceUnchanged=True,interruptedStageRolledBack=True,duplicateDenied=True,foreignOwnerDenied=True,staleRevisionDenied=True,stageMs=ms,referenceSeal=expected,nativeSource=n==11))
    finally:
        with connect() as db,db.transaction():
            db.execute("DROP TABLE bfit_history_migration.stage")
            db.execute("DROP SCHEMA bfit_history_migration")
    print(json.dumps(dict(audit="combined-history-migration-staging",sources=reports,sourceAuthorityPreserved=True,authoritySwitch=False,productionMigration=False,releaseAdmission=False)))
