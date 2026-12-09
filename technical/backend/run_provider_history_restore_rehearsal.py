"""Review the linked and incremented native-origin history without applying it."""
import json,copy
import psycopg
from .contracts import Hold,require
from .test_provider_sandbox_schema import X,Y
from .training_sync_snapshot import digest
from .provider_history_transaction_candidate import require_unbound
from .provider_history_restore_candidate import preview,confirm

def run(db,root,token,config,proof,active,next_rows):
    db.execute((root/"history_reader_role_candidate.sql").read_text())
    for role in ("anon","authenticated","service_role","bfit_account_enroller","bfit_training_writer","bfit_training_linker"):
        require(not db.execute("SELECT pg_has_role(%s,'bfit_training_reader','MEMBER') member",(role,)).fetchone()["member"],"reader membership exposed")
    db.execute("SET LOCAL ROLE bfit_training_reader")
    r=dict(account=X,identityRevision=1,consentRevision=1,epoch=2,generation=0,revision=2,digest=digest(next_rows),device="fixture-new-device",observationDigest="a"*64)
    d=dict(device=r["device"],authority="missing",legacy="verified-empty",existingRecordsDeclaration="no-known-earlier-records",observationDigest=r["observationDigest"])
    args=(token,config,lambda *a,**k:proof,lambda _:active)
    kw=dict(clock=lambda:1000,destination=lambda:d,review=lambda e,p:p==next_rows,fictional=True)
    def p(req=r,**patch):return preview(db,req,*args,**(kw|patch))
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected restore denial: "+str(exc));return
        raise AssertionError("expected hold")
    denied(lambda:p(dict(r,account=Y)),"account mapping or lifecycle changed")
    denied(lambda:p(dict(r,revision=1)),"restore head changed")
    denied(lambda:p(destination=lambda:dict(d,authority="present")),"destination requires review")
    denied(lambda:p(review=lambda *_:False),"native restore review required")
    # Review expires at 1070 while the provider proof stays valid until 1100.
    superseded=p(clock=lambda:950);prior=p(clock=lambda:950)
    require(superseded["reviewDigest"]!=prior["reviewDigest"],"review handle reused")
    require("payload" not in prior and "record" not in prior,"preview contains records")
    c=dict(reviewDigest=prior["reviewDigest"],explicit=True)
    def finish(consent=c,handle=prior["reviewDigest"],session_check=lambda _:active,**patch):
        return confirm(db,r,handle,consent,token,config,lambda *a,**k:proof,session_check,**(kw|patch))
    denied(lambda:finish(dict(reviewDigest=superseded["reviewDigest"],explicit=True),handle=superseded["reviewDigest"]),"restore review unavailable or consumed")
    denied(lambda:finish(dict(reviewDigest="f"*64,explicit=True),handle="f"*64),"restore review unavailable or consumed")
    denied(lambda:finish(dict(c,explicit=False)),"explicit restore consent required")
    denied(lambda:finish(clock=lambda:1071),"restore review expired or changed")
    denied(lambda:finish(session_check=lambda _:dict(active,active=False)),"current verified session required")
    sessions=[]
    def revoked(_):
        sessions.append(1)
        return active if len(sessions)<4 else dict(active,active=False)
    denied(lambda:finish(session_check=revoked),"current verified session required")
    seen=[]
    def changed():
        seen.append(1);return d if len(seen)==1 else dict(d,legacy="unknown")
    denied(lambda:finish(destination=changed),"destination requires review")
    got=finish()
    require(got["record"]["payload"]==next_rows and not any(got[k] for k in ("localRecordsChanged","restoreAuthorized","applyAuthorized","trainingAuthorized","productionEnabled")),"restore review changed records or authority")
    denied(lambda:finish(),"restore review unavailable or consumed")
    require_unbound(db)
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.restore_review").fetchone()["n"]==0,"unbound review visible")
    try:
        with db.transaction():db.execute("UPDATE bfit_training_candidate.head SET revision=3")
    except psycopg.errors.InsufficientPrivilege:pass
    else:raise AssertionError("reader may mutate")
    db.execute("RESET ROLE")
    stored=db.execute("SELECT consumed,body FROM bfit_training_candidate.restore_review WHERE account_id=%s",(X,)).fetchone()
    require(stored and stored["consumed"] is True and "payload" not in stored["body"],"single-use metadata not consumed")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.restore_review").fetchone()["n"]==1,"unbounded review inventory")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"]==1,"read mutated history")
    print(json.dumps(dict(audit="provider-history-restore-review-candidate",revision=2,recordCount=len(next_rows),exactRead=True,previewRawRecordsAbsent=True,explicitConsent=True,changedDestinationDenied=True,foreignOwnerDenied=True,readerMutationDenied=True,denials=12,midConfirmationRevocationDenied=True,failedConfirmationPreservesReview=True,deviceWrite=False,serverSingleUseReviewImplemented=True,supersededReviewDenied=True,replayDenied=True,actualProviderSession=False,releaseAdmission=False)))
