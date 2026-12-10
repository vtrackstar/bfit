"""Erase only fictional candidate rows after the actual candidate deletion fence."""
import json
import psycopg
from .contracts import Hold,require
from .test_provider_sandbox_schema import X,Y
from .initial_nine_link_durable import hash_value
from .provider_history_erasure_candidate import erase,TABLES

def run(db,root):
    db.execute((root/"history_erasure_role_candidate.sql").read_text())
    for role in ("anon","authenticated","service_role","bfit_account_enroller","bfit_training_writer","bfit_training_linker","bfit_training_reader","bfit_training_controller"):
        require(not db.execute("SELECT pg_has_role(%s,'bfit_training_eraser','MEMBER') member",(role,)).fetchone()["member"],"eraser role exposed")
    evidence=dict(account=X,identityRevision=5,consentRevision=5,epoch=6,verifiedOperator=True,fresh=True,requestVerified=True,retentionReviewed=True,retentionHold=False,scope="fictional-synchronized-training-only",reviewId="fixture-deletion-reviewed")
    request=dict(account=X,identityRevision=5,consentRevision=5,epoch=6,reviewDigest=hash_value(evidence),confirmed=True)
    db.execute("SET LOCAL ROLE bfit_training_eraser")
    def call(r=request,e=evidence,interrupt=False,review=None):
        return erase(db,r,review or (lambda:e),fictional=True,interrupt=interrupt)
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected erasure denial: "+str(exc));return
        raise AssertionError("expected hold")
    denied(lambda:call(dict(request,confirmed=False)),"explicit reviewed deletion required")
    hold=dict(evidence,retentionHold=True)
    denied(lambda:call(dict(request,reviewDigest=hash_value(hold)),hold),"independent deletion review required")
    rival=dict(evidence,account=Y)
    denied(lambda:call(dict(request,account=Y,reviewDigest=hash_value(rival)),rival),"current deletion fence required")
    denied(lambda:call(interrupt=True),"intentional erasure interruption")
    for flag in ("verifiedOperator","fresh","requestVerified","retentionReviewed"):
        bad=dict(evidence,**{flag:False})
        denied(lambda:call(dict(request,reviewDigest=hash_value(bad)),bad),"independent deletion review required")
    denied(lambda:call(dict(request,reviewDigest="0"*64)),"independent deletion review required")
    n=[]
    def revoke():
        n.append(1);return evidence if len(n)==1 else dict(evidence,fresh=False)
    denied(lambda:call(review=revoke),"independent deletion review required")
    db.execute("RESET ROLE")
    for table in TABLES:
        require(db.execute("SELECT count(*) n FROM bfit_training_candidate."+table+" WHERE account_id=%s",(X,)).fetchone()["n"]==1,"interruption lost history: "+table)
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.erasure_receipt WHERE account_id=%s",(X,)).fetchone()["n"]==0,"failed erasure left receipt")
    db.execute("SET LOCAL ROLE bfit_training_eraser")
    db.execute("SELECT set_config('bfit.erasure_account',%s,true)",(X,))
    try:
        with db.transaction():db.execute("SELECT body FROM bfit_training_candidate.anchor")
    except psycopg.errors.InsufficientPrivilege:pass
    else:raise AssertionError("eraser can read raw history")
    db.execute("SELECT set_config('bfit.erasure_account','',true)")
    got=call()
    require(got["status"]=="fictional-training-erased" and got["counts"]==dict(restore_review=1,initial_receipt=1,anchor=1,event=1,head=1) and not got["completeAccountDeletion"],"erasure count mismatch")
    require(call()["status"]=="replay-noop","erasure replay")
    db.execute("RESET ROLE")
    for t in TABLES:
        require(db.execute("SELECT count(*) n FROM bfit_training_candidate."+t+" WHERE account_id=%s",(X,)).fetchone()["n"]==0,"erased rows remain")
    require(db.execute("SELECT lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(X,)).fetchone()==dict(lifecycle="deletion-review",revision=5),"deletion fence lost")
    require(db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(X,)).fetchone()==dict(enabled=False,revision=5,epoch=6),"consent fence lost")
    require(db.execute("SELECT revision FROM bfit_training_candidate.head WHERE account_id=%s",(Y,)).fetchone()["revision"]==1,"rival history changed")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.erasure_receipt").fetchone()["n"]==1,"erasure receipt missing")
    from .run_provider_history_backup_admission_rehearsal import run as backup_rehearsal
    backup_rehearsal(db,evidence,got["counts"])
    print(json.dumps(dict(audit="provider-history-erasure-candidate",fictionalRowsRemoved=got["counts"],fencePreserved=True,retentionHoldDenied=True,interruptionRolledBack=True,revokedReviewRolledBack=True,rawAccessDenied=True,replayNoop=True,rivalPreserved=True,completeAccountDeletion=False,providerUserDeleted=False,backupReconciliationImplemented=False,releaseAdmission=False)))
