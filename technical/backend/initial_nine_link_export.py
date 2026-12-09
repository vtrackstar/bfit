"""Read-only owner-scoped export rehearsal for the initial-link manifest.
No live API, provider adapter, destination writes, or restore clearance.
Pause stops transfers, not owner export. Deletion access fence still wins.
"""
import json
from .store import connect
from .contracts import Hold
from .private_http import ident
from .training_sync_control import require_not_fenced
from .training_sync_snapshot import materialize,digest
from .initial_nine_link_durable import PREFIX,validate_nine,require
from .nine_family_server_preflight import integer,hex_digest,exact

BOUND=9*1024*1024
def export_initial(tenant,owner,*,session_guard,fictional=False):
    require(fictional is True and ident(tenant) and ident(owner) and callable(session_guard),"fictional owner review required")
    def guard(db):
        a=session_guard(db)
        require(exact(a,("subject","tenant","epoch","verified","fresh","sessionActive")) and a["subject"]==owner and a["tenant"]==tenant and integer(a["epoch"]) and all(a[k] is True for k in ("verified","fresh","sessionActive")),"owner session required")
        require_not_fenced(db,tenant,owner)
        return a.copy()
    boundary=dict(completeAccountExport=False,uploadAuthorized=False,restoreAuthorized=False,applyAuthorized=False,trainingAuthorized=False,releaseAdmission=False)
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        a=guard(db)
        legacy=db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s LIMIT 1",(tenant,owner)).fetchone()
        manifests=db.execute("SELECT revision,intent,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT 2",(tenant,owner)).fetchall()
        if not manifests and not legacy:
            require(guard(db)==a,"session changed")
            return dict(status="no_snapshot",**boundary)
        require(not legacy and len(manifests)==1,"history scope requires reconciliation")
        m=manifests[0]
        require(m["revision"]==1 and m["intent"].startswith(PREFIX),"initial-link scope required")
        r=db.execute("SELECT state,base_digest,local_digest,remote_digest FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,m["intent"])).fetchone()
        require(r and r["state"]=="committed" and all(hex_digest(r[k]) for k in ("base_digest","local_digest","remote_digest")),"receipt unavailable")
        payload=materialize(db,tenant,owner,m,validator=validate_nine)["payload"]
        record=dict(revision=1,digest=digest(payload),payload=payload)
        require(record["digest"]==m["digest"],"manifest digest conflict")
        result=dict(status="fictional-initial-export",format="bfit-fictional-initial-training-export-v1",scope="initial-synchronized-training-only",record=record,**boundary)
        require(len(json.dumps(result,ensure_ascii=False,separators=(",",":")).encode("utf-8"))<=BOUND,"manual export review required")
        require(guard(db)==a,"session changed")
        return result
