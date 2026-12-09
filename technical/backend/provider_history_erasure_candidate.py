"""Fictional cloud training erasure only; not complete account deletion.
Requires independently reviewed current operator evidence, never request JSON.
"""
from psycopg import sql
from psycopg.types.json import Jsonb
from .contracts import Hold,require
from .provider_identity_candidate import canonical_uuid
from .nine_family_server_preflight import exact,integer,hex_digest
from .history_shadow_rehearsal import ci_only
from .provider_history_transaction_candidate import lock_account,require_unbound
from .initial_nine_link_durable import hash_value

TABLES=("restore_review","initial_receipt","anchor","event","head")
FIELDS=("account","identityRevision","consentRevision","epoch","reviewDigest","confirmed")
def erase(db,request,review,*,fictional=False,interrupt=False):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local fixture only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_training_eraser","restricted eraser required")
    require(exact(request,FIELDS) and canonical_uuid(request["account"]) and all(integer(request[k]) for k in ("identityRevision","consentRevision","epoch")) and hex_digest(request["reviewDigest"]) and request["confirmed"] is True and callable(review),"explicit reviewed deletion required")
    a=request["account"]
    def guard():
        e=review()
        require(exact(e,("account","identityRevision","consentRevision","epoch","verifiedOperator","fresh","requestVerified","retentionReviewed","retentionHold","scope","reviewId")) and all(e[k]==request[k] for k in ("account","identityRevision","consentRevision","epoch")) and all(e[k] is True for k in ("verifiedOperator","fresh","requestVerified","retentionReviewed")) and e["retentionHold"] is False and e["scope"]=="fictional-synchronized-training-only" and isinstance(e["reviewId"],str) and e["reviewId"].startswith("fixture-") and hash_value(e)==request["reviewDigest"],"independent deletion review required")
        i=db.execute("SELECT lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(a,)).fetchone()
        c=db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(a,)).fetchone()
        require(i==dict(lifecycle="deletion-review",revision=request["identityRevision"]) and c==dict(enabled=False,revision=request["consentRevision"],epoch=request["epoch"]),"current deletion fence required")
        return e
    def remaining(table):
        return db.execute(sql.SQL("SELECT account_id FROM bfit_training_candidate.{} WHERE account_id=%s LIMIT 1").format(sql.Identifier(table)),(a,)).fetchone()
    with db.transaction():
        lock_account(db,a);require_unbound(db)
        require(db.execute("SELECT coalesce(current_setting('bfit.erasure_account',true),'') AS a").fetchone()["a"]=="","unexpected erasure binding")
        db.execute("SELECT set_config('bfit.erasure_account',%s,true)",(a,))
        before=guard()
        prior=db.execute("SELECT evidence_digest,identity_revision,consent_revision,epoch,counts FROM bfit_training_candidate.erasure_receipt WHERE account_id=%s",(a,)).fetchone()
        if prior:
            require(prior["evidence_digest"]==request["reviewDigest"] and prior["identity_revision"]==request["identityRevision"] and prior["consent_revision"]==request["consentRevision"] and prior["epoch"]==request["epoch"] and all(remaining(t) is None for t in TABLES),"erasure receipt or retained records conflict")
            counts=prior["counts"];status="replay-noop"
        else:
            counts={}
            for table in TABLES:
                counts[table]=db.execute(sql.SQL("DELETE FROM bfit_training_candidate.{} WHERE account_id=%s").format(sql.Identifier(table)),(a,)).rowcount
                if interrupt and table=="anchor":raise Hold("intentional erasure interruption")
            require(all(remaining(t) is None for t in TABLES),"training rows remain")
            db.execute("INSERT INTO bfit_training_candidate.erasure_receipt VALUES (%s,%s,%s,%s,%s,%s)",(a,request["reviewDigest"],request["identityRevision"],request["consentRevision"],request["epoch"],Jsonb(counts)))
            status="fictional-training-erased"
        require(guard()==before,"deletion review changed")
        db.execute("SELECT set_config('bfit.erasure_account','',true)")
        return dict(status=status,counts=counts,completeAccountDeletion=False,localRecordsChanged=False,productionEnabled=False)
