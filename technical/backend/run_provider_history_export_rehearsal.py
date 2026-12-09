"""Exercise actual candidate rows, active/paused access and deletion-review fence."""
import copy,json
from .contracts import Hold,require
from .test_provider_sandbox_schema import X,Y
from .provider_history_export_candidate import page
from .provider_history_transaction_candidate import require_unbound
from .training_sync_snapshot import digest

def run(db,token,config,proof,active,base,next_rows):
    secret=b"fictional-test-only-export-cursor-key"
    request=dict(account=X,identityRevision=1,consentRevision=1,epoch=2,explicit=True)
    def role(name):
        db.execute("RESET ROLE");db.execute("SET LOCAL ROLE "+name)
    def call(r=request,cursor=None,now=1000,session=active):
        return page(db,r,token,config,lambda *a,**k:proof,lambda _:session,lambda:now,secret,cursor=cursor,fictional=True)
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected export denial: "+str(exc));return
        raise AssertionError("expected hold")
    role("bfit_training_reader")
    denied(lambda:call(dict(request,account=Y)),"export account requires review")
    denied(lambda:call(dict(request,explicit=False)),"explicit export required")
    denied(lambda:call(session=dict(active,active=False)),"current verified session required")
    # Keep the cursor expiry strictly inside the still-valid provider proof window.
    first=call(now=950);cursor=first["nextCursor"]
    require(first["record"]==dict(revision=1,digest=digest(base),payload=base) and cursor and not first["traversalComplete"],"first page mismatch")
    changed=copy.deepcopy(cursor);changed["body"]["afterDigest"]="b"*64
    denied(lambda:call(cursor=changed),"invalid or expired export cursor")
    denied(lambda:call(cursor=cursor,now=1071),"invalid or expired export cursor")
    last=call(cursor=cursor)
    require(last["record"]==dict(revision=2,digest=digest(next_rows),payload=next_rows) and last["nextCursor"] is None and last["traversalComplete"] and not last["completeAccountExport"],"final page mismatch")
    require_unbound(db);db.execute("RESET ROLE")
    # Temporary control-state scenarios are rolled back; never simulate erasure.
    with db.transaction(force_rollback=True):
        db.execute("UPDATE bfit_account.identity SET lifecycle='paused',revision=2 WHERE account_id=%s",(X,))
        db.execute("UPDATE bfit_training_candidate.consent SET enabled=false,revision=2,epoch=3 WHERE account_id=%s",(X,))
        role("bfit_training_reader")
        paused=dict(request,identityRevision=2,consentRevision=2,epoch=3)
        denied(lambda:call(),"export revision changed")
        denied(lambda:call(paused,cursor=cursor),"invalid or expired export cursor")
        f=call(paused);l=call(paused,cursor=f["nextCursor"])
        require(f["record"]==first["record"] and l["record"]==last["record"],"paused export changed")
        db.execute("RESET ROLE")
        db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=3 WHERE account_id=%s",(X,))
        db.execute("UPDATE bfit_training_candidate.consent SET revision=3,epoch=4 WHERE account_id=%s",(X,))
        role("bfit_training_reader")
        denied(lambda:call(dict(paused,identityRevision=3,consentRevision=3,epoch=4)),"export account requires review")
        db.execute("RESET ROLE")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"]==1,"export modified history")
    require(db.execute("SELECT lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(X,)).fetchone()==dict(lifecycle="active",revision=1),"temporary lifecycle not rolled back")
    print(json.dumps(dict(audit="provider-history-export-candidate",exactRevisions=2,pages=2,pausedExportPreserved=True,denials=8,cursorBoundToSessionAndEpoch=True,readOnly=True,deletionReviewFenced=True,completeAccountExport=False,actualProviderSession=False,releaseAdmission=False)))
