"""Owner-only synthetic controls, export and durable open-receipt discovery."""
from .store import connect
from .contracts import Hold
from .private_http import ident
from .app_progress import verified_owner
def require_owner(tenant,owner,identity,fictional):
    if fictional is not True or not ident(tenant) or not ident(owner) or not verified_owner(identity,tenant,owner):raise Hold("owner required")
def require_not_fenced(db,tenant,owner):
    if db.execute("SELECT 1 FROM bfit_synthetic.app_account_access_fence WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone():raise Hold("account access fenced")
def require_sync(db,tenant,owner):
    require_not_fenced(db,tenant,owner)
    if db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s AND state<>'not-paused'",(tenant,owner)).fetchone():raise Hold("synchronization paused")
def control(tenant,owner,identity,operation,*,expected=None,fictional=False,session_guard=None):
    require_owner(tenant,owner,identity,fictional)
    if operation not in ("read","pause","request-deletion","resume"):raise Hold("invalid operation")
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        if session_guard is not None:session_guard(db)
        require_not_fenced(db,tenant,owner)
        row=db.execute("SELECT state,revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        if operation=="resume":
            if not row or row["state"]!="paused" or type(expected) is not int or expected!=row["revision"]:raise Hold("fresh paused revision required")
            db.execute("UPDATE bfit_synthetic.app_training_sync_control SET state='not-paused',revision=revision+1 WHERE tenant=%s AND owner_id=%s",(tenant,owner))
            if session_guard is not None:session_guard(db)
            row=db.execute("SELECT state,revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        elif operation!="read":
            state="deletion-review" if operation=="request-deletion" or row and row["state"]=="deletion-review" else "paused"
            if not row or row["state"]!=state:
                db.execute("INSERT INTO bfit_synthetic.app_training_sync_control VALUES (%s,%s,%s,1) ON CONFLICT(tenant,owner_id) DO UPDATE SET state=EXCLUDED.state,revision=app_training_sync_control.revision+1",(tenant,owner,state))
            db.execute("UPDATE bfit_synthetic.app_training_sync_receipt SET state='abandoned' WHERE tenant=%s AND owner_id=%s AND state='open'",(tenant,owner))
            if session_guard is not None:session_guard(db)
            row=db.execute("SELECT state,revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        if row and row["state"]=="deletion-review":
            db.execute("INSERT INTO bfit_synthetic.app_account_deletion_review(tenant,owner_id,control_revision,state) VALUES (%s,%s,%s,'requested') ON CONFLICT(tenant,owner_id) DO NOTHING",(tenant,owner,row["revision"]))
        pending=db.execute("SELECT intent,base_digest,local_digest,remote_digest FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND state='open'",(tenant,owner)).fetchone()
        return dict(state=row["state"] if row else "not-paused",revision=row["revision"] if row else 0,pending=dict(pending) if pending else None,deleted=False,localRecordsChanged=False)
def export_latest(tenant,owner,identity,*,fictional=False):
    require_owner(tenant,owner,identity,fictional)
    from .training_sync_snapshot import read_snapshot
    snapshot=read_snapshot(tenant,owner,identity,fictional=True)
    return dict(format="bfit-fictional-training-export-v1",scope="latest-training-snapshot-only",snapshot=snapshot,completeAccountExport=False,trainingAuthorized=False)

def export_training_history(tenant,owner,identity,*,fictional=False):
    """Bounded owner-only complete synchronization history, not entire commercial account."""
    require_owner(tenant,owner,identity,fictional)
    from .training_sync_snapshot import find_snapshot
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        require_not_fenced(db,tenant,owner)
        revisions=db.execute("""SELECT revision,intent FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s
            UNION ALL SELECT revision,intent FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision LIMIT 1001""",(tenant,owner,tenant,owner)).fetchall()
        if len(revisions)>1000:raise Hold("manual export required")
        items=[];total=0
        from .training_sync_snapshot import digest,validate
        import json
        for r in revisions:
            record=find_snapshot(db,tenant,owner,r["intent"])
            if not record or record["revision"]!=len(items)+1 or digest(validate(record["payload"]))!=record["digest"]:raise Hold("history reconciliation required")
            item={k:record[k] for k in ("revision","digest","payload")}
            total+=len(json.dumps(item,ensure_ascii=False).encode())
            if total>8*1024*1024:raise Hold("manual export required")
            items.append(item)
        return dict(format="bfit-fictional-training-history-v1",scope="synchronized-training-history-only",revisions=items,completeAccountExport=False,trainingAuthorized=False)
