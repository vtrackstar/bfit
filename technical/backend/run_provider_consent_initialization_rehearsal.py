"""Disabled-by-default consent initialization and separate opt-in, rollback-only."""
import json
import psycopg
from .contracts import Hold,require
from .test_provider_sandbox_schema import X,Y,A
from .provider_history_control_candidate import initialize_consent,control
from .provider_history_transaction_candidate import bind,require_unbound

def run(db,token,config,proof,active):
    req=dict(account=X,identityRevision=1)
    def denied(fn,message):
        try:fn()
        except Hold as exc:
            require(str(exc)==message,"unexpected onboarding denial: "+str(exc));return
        raise AssertionError("expected onboarding denial")
    with db.transaction(force_rollback=True):
        db.execute("SET LOCAL ROLE bfit_training_controller")
        def init(r=req,session=lambda _:active,interrupt=False):
            return initialize_consent(db,r,token,config,lambda *a,**k:proof,session,lambda:1000,fictional=True,interrupt=interrupt)
        denied(lambda:init(dict(req,account=Y)),"new active account required")
        denied(lambda:init(dict(req,enabled=True)),"initial consent metadata only")
        denied(lambda:init(interrupt=True),"intentional consent initialization interruption")
        calls=[]
        def revoked(_):
            calls.append(1);return active if len(calls)==1 else dict(active,active=False)
        denied(lambda:init(session=revoked),"current verified session required")
        require_unbound(db)
        bind(db,A,X)
        try:
            with db.transaction():db.execute("INSERT INTO bfit_training_candidate.consent VALUES (%s,true,0,1)",(X,))
        except psycopg.errors.InsufficientPrivilege:pass
        else:raise AssertionError("database admitted enabled initialization")
        bind(db,"","")
        got=init();require(got["status"]=="initialized" and not got["enabled"] and init()["status"]=="replay-noop","initial consent not disabled/idempotent")
        request=dict(account=X,identityRevision=1,consentRevision=0,epoch=1,operation="enable-sync",explicit=True)
        def enable(review=True):
            return control(db,request,token,config,lambda *a,**k:proof,lambda _:active,lambda:1000,lambda *_:review,fictional=True)
        denied(lambda:enable(False),"fresh consent review required")
        yes=enable()
        require(yes["enabled"] is True and yes["identityRevision"]==2 and yes["consentRevision"]==1 and yes["epoch"]==2,"separate opt-in failed")
        denied(init,"new active account required")
        db.execute("RESET ROLE")
        require(db.execute("SELECT count(*) n FROM bfit_training_candidate.head").fetchone()["n"]==0,"enrollment created training history")
        require(db.execute("SELECT count(*) n FROM bfit_training_candidate.consent WHERE account_id=%s",(Y,)).fetchone()["n"]==0,"rival consent created")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.consent").fetchone()["n"]==0,"onboarding scenario not rolled back")
    require(db.execute("SELECT revision FROM bfit_account.identity WHERE account_id=%s",(X,)).fetchone()["revision"]==1,"onboarding identity not rolled back")
    print(json.dumps(dict(audit="provider-consent-initialization-candidate",disabledByDefault=True,separateOptIn=True,enabledInsertDenied=True,rollbackExact=True,denials=7,trainingHistoryCreated=False,actualProviderSession=False,releaseAdmission=False)))
