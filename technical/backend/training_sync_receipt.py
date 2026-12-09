"""Synthetic receipt reservations only; no synchronization commit or training authorization."""
import re
from .store import connect
from .contracts import Hold
from .private_http import ident,exact
from .app_progress import verified_owner

def operate(tenant,owner,identity,binding,operation,*,fictional=False,session_guard=None):
    if fictional is not True or not ident(tenant) or not ident(owner) or not verified_owner(identity,tenant,owner):
        raise Hold("sync_owner_required")
    keys=["subject","intent","baseDigest","localDigest","remoteDigest"]
    if not exact(binding,keys) or binding["subject"]!=owner or not ident(binding["intent"]) or not all(isinstance(binding[k],str) and re.fullmatch("[a-f0-9]{64}",binding[k]) for k in keys[2:]) or operation not in ("reserve","readback","abandon"):
        raise Hold("sync_request_invalid")
    intent=binding["intent"]
    if intent.startswith("fixture-nine-link-"):raise Hold("separate initial link receipt scope")
    values=(binding["baseDigest"],binding["localDigest"],binding["remoteDigest"])
    def result(status):return dict(status=status,applyAuthorized=False,trainingAuthorized=False,uploadAuthorized=False)
    with connect() as db,db.transaction():
        # Tenant-scoped lock serializes intent collisions and owner reservations.
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        if session_guard is not None:session_guard(db)
        from .training_sync_control import require_sync,require_not_fenced
        require_not_fenced(db,tenant,owner)
        if operation=="reserve":
            require_sync(db,tenant,owner)
        row=db.execute("SELECT * FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND intent=%s",(tenant,intent)).fetchone()
        if row:
            if row["owner_id"]!=owner:
                if operation=="readback":return result("receipt-unknown")
                raise Hold("sync_receipt_conflict")
            if tuple(row[k] for k in ("base_digest","local_digest","remote_digest"))!=values:
                raise Hold("sync_receipt_conflict")
            if row["state"]=="committed":return result("already-committed")
            if row["state"]=="abandoned":return result("already-abandoned")
            if operation=="abandon":
                db.execute("UPDATE bfit_synthetic.app_training_sync_receipt SET state='abandoned' WHERE tenant=%s AND intent=%s AND state='open'",(tenant,intent))
                if session_guard is not None:session_guard(db)
                return result("abandoned")
            return result("open-unconfirmed")
        if operation=="abandon":
            # Durable cancellation fence even if the original reserve never arrived.
            db.execute("INSERT INTO bfit_synthetic.app_training_sync_receipt VALUES (%s,%s,%s,%s,%s,%s,'abandoned')",(tenant,owner,intent,*values))
            if session_guard is not None:session_guard(db)
            return result("abandoned")
        if operation!="reserve":return result("receipt-unknown")
        if db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND state='open'",(tenant,owner)).fetchone():
            raise Hold("sync_open_conflict")
        db.execute("INSERT INTO bfit_synthetic.app_training_sync_receipt VALUES (%s,%s,%s,%s,%s,%s,'open')",(tenant,owner,intent,*values))
        if session_guard is not None:session_guard(db)
        return result("reserved")
