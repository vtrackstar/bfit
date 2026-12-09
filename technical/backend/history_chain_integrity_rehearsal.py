"""Independent full-chain integrity check for disposable CI history only.
The expected seal is generated from the rehearsal's reference inputs, not
from the database being checked. No production backup or authority switch.
"""
import json,hashlib
from .store import connect
from .contracts import Hold
from .initial_nine_link_durable import require
from .history_delta_rehearsal import apply,checkpoint,replay,INTERVAL
from .training_sync_snapshot import digest
from . import history_shadow_rehearsal as shadow

MAX_REVISIONS=1024
MAX_INVENTORY_BYTES=32*1024*1024

def archive_bytes(t,o,head,anchors,events):
    raw=json.dumps(dict(tenant=t,owner=o,head=head,anchors=anchors,events=events),
        ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()
    require(len(raw)<=MAX_INVENTORY_BYTES,"chain inventory byte budget")
    return raw

def seal(t,o,head,anchors,events):
    return hashlib.sha256(archive_bytes(t,o,head,anchors,events)).hexdigest()

def reference(t,o,anchors,deltas):
    require(set(deltas)==set(range(2,MAX_REVISIONS+1)),"reference event inventory")
    a=[dict(revision=r,digest=anchors[r]["digest"],body=anchors[r]) for r in sorted(anchors)]
    e=[dict(revision=r,intent="fixture-shadow-"+str(r),body=deltas[r],fingerprint=shadow.fingerprint(deltas[r])) for r in sorted(deltas)]
    head=dict(revision=MAX_REVISIONS,digest=deltas[MAX_REVISIONS]["nextDigest"])
    return seal(t,o,head,a,e)

def inventory(db,t,o,namespace="bfit_history_shadow"):
    shadow.ci_only()
    require(namespace in ("bfit_history_shadow","bfit_history_restore"),"isolated namespace only")
    head=db.execute(f"SELECT revision,digest FROM {namespace}.head WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()
    require(head and head["revision"]==MAX_REVISIONS,"chain head missing or changed")
    a=db.execute(f"SELECT revision,digest,body FROM {namespace}.anchor WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT %s",(t,o,MAX_REVISIONS+1)).fetchall()
    e=db.execute(f"SELECT revision,intent,body,fingerprint FROM {namespace}.event WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT %s",(t,o,MAX_REVISIONS+1)).fetchall()
    return dict(head=dict(head),anchors=[dict(x) for x in a],events=[dict(x) for x in e])

def verify_inventory(t,o,inv,expected):
    head,a,e=inv["head"],inv["anchors"],inv["events"]
    require(head["revision"]==MAX_REVISIONS and [x["revision"] for x in a]==list(range(1,MAX_REVISIONS+1,INTERVAL)) and [x["revision"] for x in e]==list(range(2,MAX_REVISIONS+1)),"chain inventory")
    require(seal(t,o,head,a,e)==expected,"independent chain seal mismatch")
    by_revision={x["revision"]:x for x in a}
    rows=replay(a[0]["body"],[],1,expected_anchor_digest=a[0]["digest"])
    require(checkpoint(rows,1)==a[0]["body"] and digest(rows)==a[0]["digest"],"initial exact checkpoint")
    for x in e:
        r=x["revision"];require(shadow.fingerprint(x["body"])==x["fingerprint"],"receipt fingerprint")
        rows=apply(rows,x["body"],r)
        if r in by_revision:
            c=by_revision[r]
            require(checkpoint(rows,r)==c["body"] and digest(rows)==c["digest"],"checkpoint disagrees with full replay")
    require(digest(rows)==head["digest"],"final chain mismatch")
    return rows

def verify(db,t,o,session_guard,expected,namespace="bfit_history_shadow"):
    shadow.ci_only()
    shadow.lock(db,t,o)
    identity=shadow.guard(db,t,o,session_guard)
    rows=verify_inventory(t,o,inventory(db,t,o,namespace),expected)
    require(shadow.guard(db,t,o,session_guard)==identity,"session changed")
    return rows

def run(t,o,session_guard,anchors,deltas,latest):
    expected=reference(t,o,anchors,deltas)
    with connect() as db,db.transaction():
        require(verify(db,t,o,session_guard,expected)==latest,"full exact chain")
    # Deliberately change an old intent in a transaction, while leaving the
    # delta bytes and recent recovery untouched. Always roll back the probe.
    denied=False
    try:
        with connect() as db,db.transaction():
            shadow.lock(db,t,o)
            row=db.execute("UPDATE bfit_history_shadow.event SET intent=%s WHERE tenant=%s AND owner_id=%s AND revision=2",("fixture-shadow-tamper-probe",t,o))
            require(row.rowcount==1,"tamper fixture missing")
            require(shadow.recover(db,t,o,MAX_REVISIONS)==latest,"recent recovery changed")
            try:verify(db,t,o,session_guard,expected)
            except Hold as exc:
                if str(exc)!="independent chain seal mismatch":raise
                denied=True
            require(denied,"tampered old receipt accepted")
            raise Hold("rollback intentional probe")
    except Hold as exc:
        require(str(exc)=="rollback intentional probe" and denied,"unexpected probe failure")
    with connect() as db,db.transaction():
        require(verify(db,t,o,session_guard,expected)==latest,"chain not restored")
    print(json.dumps(dict(audit="combined-shadow-full-chain-integrity",revisions=MAX_REVISIONS,events=MAX_REVISIONS-1,checkpoints=len(anchors),referenceSeal=expected,exactReplay=True,oldReceiptTamperDenied=True,recentReadAloneInsufficient=True,rollbackExact=True,productionBackup=False,activeAuthorityChanged=False,releaseAdmission=False)))
