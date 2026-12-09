"""Owner-scoped, bounded read-only revision export rehearsal.
One requested revision per response, plus bounded revision inventory.
No active restore, provider transport, or complete account export.
"""
import json
from .store import connect
from .private_http import ident
from .training_sync_control import require_not_fenced
from .training_sync_snapshot import materialize,digest
from .initial_nine_link_durable import PREFIX,validate_nine,require
from .increment_nine_durable import continuity,MAX_REVISIONS
from .nine_family_server_preflight import exact,integer,hex_digest,snapshot_digest
BOUND=9*1024*1024
def export_nine_history(tenant,owner,*,session_guard,revision=None,fictional=False):
    require(fictional is True and ident(tenant) and ident(owner) and callable(session_guard) and (revision is None or integer(revision) and 1<=revision<=MAX_REVISIONS),"fictional owner review required")
    def guard(db):
        a=session_guard(db)
        require(exact(a,("subject","tenant","epoch","verified","fresh","sessionActive")) and a["subject"]==owner and a["tenant"]==tenant and integer(a["epoch"]) and all(a[k] is True for k in ("verified","fresh","sessionActive")),"owner session required")
        require_not_fenced(db,tenant,owner)
        return a.copy()
    boundary=dict(completeAccountExport=False,uploadAuthorized=False,restoreAuthorized=False,applyAuthorized=False,trainingAuthorized=False,releaseAdmission=False)
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        a=guard(db)
        require(not db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s LIMIT 1",(tenant,owner)).fetchone(),"legacy history requires review")
        manifests=db.execute("SELECT revision,intent,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT %s",(tenant,owner,MAX_REVISIONS+1)).fetchall()
        if not manifests:
            require(revision is None and guard(db)==a,"revision unavailable")
            return dict(status="no_snapshot",**boundary)
        require(len(manifests)<=MAX_REVISIONS and [m["revision"] for m in manifests]==list(range(1,len(manifests)+1)),"history scope requires review")
        selected=revision if revision is not None else len(manifests)
        require(selected<=len(manifests),"requested revision unavailable")
        prior=None;chosen=None;inventory=[];review_bytes=0
        for m in manifests:
            require(m["intent"].startswith(PREFIX),"unrecognized receipt scope")
            receipt=db.execute("SELECT state,base_digest,local_digest,remote_digest FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,m["intent"])).fetchone()
            require(receipt and receipt["state"]=="committed" and all(hex_digest(receipt[k]) for k in ("base_digest","local_digest","remote_digest")),"receipt unavailable")
            p=materialize(db,tenant,owner,m,validator=validate_nine)["payload"]
            review_bytes+=sum(len(k.encode("utf-8"))+len(v.encode("utf-8")) for k,v in p)
            require(review_bytes<=32*1024*1024,"history exceeds review budget")
            cloud=snapshot_digest(dict(subject=owner,revision=m["revision"],quarantined=False,rows=p),owner)
            if prior is not None:
                continuity(prior,p)
                require(receipt["remote_digest"]==inventory[-1]["snapshotDigest"] and receipt["local_digest"]==cloud,"revision receipt chain mismatch")
            else:
                require(receipt["remote_digest"]==snapshot_digest(dict(subject=owner,revision=0,quarantined=False,rows=[]),owner),"initial receipt chain mismatch")
            if m["revision"]==selected:chosen=dict(revision=m["revision"],digest=digest(p),payload=p)
            prior=p
            inventory.append(dict(revision=m["revision"],digest=m["digest"],snapshotDigest=cloud,recordCount=len(p)))
        require(chosen is not None,"requested revision unavailable")
        result=dict(status="fictional-nine-history-export",format="bfit-fictional-nine-history-export-v1",scope="reviewed-synchronized-training-history-only",latestRevision=len(manifests),inventory=inventory,record=chosen,**boundary)
        require(len(json.dumps(result,ensure_ascii=False,separators=(",",":")).encode("utf-8"))<=BOUND,"manual export review required")
        require(guard(db)==a,"session changed")
        return result
