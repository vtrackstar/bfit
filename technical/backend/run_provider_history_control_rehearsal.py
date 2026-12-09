"""Exercise provider writer and control integration in the same rollback-only fixture."""
import json
import psycopg
from .contracts import Hold,require
from .test_provider_sandbox_schema import A,X,Y
from .provider_history_control_candidate import control
from .provider_history_transaction_candidate import bind,require_unbound

def run(db,root,token,config,proof,active,write,request):
    db.execute((root/"history_control_role_candidate.sql").read_text())
    for role in ("anon","authenticated","service_role","bfit_account_enroller","bfit_training_writer"):
        require(not db.execute("SELECT pg_has_role(%s,'bfit_training_controller','MEMBER') member",(role,)).fetchone()["member"],"controller role reachable")
    def role(name):
        db.execute("RESET ROLE");db.execute("SET LOCAL ROLE "+name)
    def denied(fn,message):
        try:fn()
        except Hold as exc:
            require(str(exc)==message,"unexpected lifecycle denial: "+str(exc));return
        raise AssertionError("expected lifecycle denial")
    role("bfit_training_controller")
    req=dict(account=X,identityRevision=1,consentRevision=1,epoch=2,operation="pause",explicit=True)
    def call(r=req,review=True,interrupt=False,current=lambda _:active):
        return control(db,r,token,config,lambda *a,**k:proof,current,lambda:1000,lambda *_:review,fictional=True,interrupt=interrupt)
    denied(lambda:call(dict(req,account=Y)),"account mapping changed")
    denied(lambda:call(dict(req,explicit=False)),"explicit bound control required")
    denied(lambda:call(interrupt=True),"intentional control interruption")
    count=[]
    def revoked(_):
        count.append(1);return active if len(count)==1 else dict(active,active=False)
    denied(lambda:call(current=revoked),"current verified session required")
    paused=call()
    require(paused["lifecycle"]=="paused" and not paused["enabled"] and paused["epoch"]==3,"pause not fenced")
    denied(call,"stale control revision")
    require_unbound(db)
    # Control role has no raw history privilege even when explicitly bound.
    bind(db,A,X)
    try:
        with db.transaction():db.execute("SELECT * FROM bfit_training_candidate.event")
    except psycopg.errors.InsufficientPrivilege:pass
    else:raise AssertionError("controller raw record access")
    bind(db,"","")
    role("bfit_training_writer")
    denied(write,"account mapping or lifecycle changed")
    role("bfit_training_controller")
    resumed=call(dict(req,operation="resume",identityRevision=2,consentRevision=2,epoch=3))
    require(resumed["lifecycle"]=="active" and not resumed["enabled"] and resumed["epoch"]==4,"resume silently enabled")
    role("bfit_training_writer")
    denied(lambda:write(dict(request,identityRevision=3,consentRevision=3,epoch=4)),"consent or epoch changed")
    role("bfit_training_controller")
    enable=dict(req,operation="enable-sync",identityRevision=3,consentRevision=3,epoch=4)
    denied(lambda:call(enable,review=False),"fresh consent review required")
    enabled=call(enable)
    require(enabled["enabled"] and enabled["epoch"]==5,"explicit enable failed")
    role("bfit_training_writer")
    denied(write,"account mapping or lifecycle changed")
    require(write(dict(request,identityRevision=4,consentRevision=4,epoch=5))["status"]=="replay-noop","verified receipt not preserved")
    role("bfit_training_controller")
    deletion=call(dict(req,operation="request-deletion",identityRevision=4,consentRevision=4,epoch=5))
    require(deletion["lifecycle"]=="deletion-review" and not deletion["enabled"] and not deletion["deleted"],"deletion fence")
    denied(lambda:call(dict(req,operation="resume",identityRevision=5,consentRevision=5,epoch=6)),"deletion review fenced")
    require_unbound(db)
    role("bfit_training_writer")
    denied(lambda:write(dict(request,identityRevision=5,consentRevision=5,epoch=6)),"account mapping or lifecycle changed")
    db.execute("RESET ROLE")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"]==1,"history changed")
    require(db.execute("SELECT revision FROM bfit_training_candidate.head WHERE account_id=%s",(X,)).fetchone()["revision"]==2,"head changed")
    rival=db.execute("SELECT lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(Y,)).fetchone()
    require(rival==dict(lifecycle="active",revision=1),"rival lifecycle changed")
    require(db.execute("SELECT enabled,revision,epoch FROM bfit_training_candidate.consent WHERE account_id=%s",(Y,)).fetchone()==dict(enabled=True,revision=1,epoch=2),"rival consent changed")
    print(json.dumps(dict(audit="provider-history-control-candidate",pauseFenced=True,resumeRequiresConsent=True,staleConsentDenied=True,sessionRevocationRollback=True,interruptedControlRollback=True,deletionReviewFenced=True,historyPreserved=True,otherAccountPreserved=True,rawAccessDenied=True,realDeletion=False,actualProviderSession=False,releaseAdmission=False)))
