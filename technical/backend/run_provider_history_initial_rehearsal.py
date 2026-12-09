"""Rollback-only initial native-origin link followed by the existing append tests."""
import json
from .contracts import Hold,require
from .test_provider_sandbox_schema import X,Y
from .nine_family_server_preflight import raw_digest
from .provider_history_initial_candidate import link
from .provider_history_transaction_candidate import require_unbound

def run(db,root,base,token,config,proof,active):
    db.execute((root/"history_initial_role_candidate.sql").read_text())
    for role in ("anon","authenticated","service_role","bfit_account_enroller","bfit_training_writer"):
        require(not db.execute("SELECT pg_has_role(%s,'bfit_training_linker','MEMBER') member",(role,)).fetchone()["member"],"linker role reachable")
    r=dict(account=X,identityRevision=1,consentRevision=1,epoch=2,intent="fixture-native-first-link",destinationRevision=0,sourceRevision=1,sourceDigest=raw_digest(base),recordCount=len(base),retainedLocal=dict(baseline=1,receipts=0),explicit=True)
    db.execute("SET LOCAL ROLE bfit_training_linker")
    def call(req=r,review=True,interrupt=False,current=lambda _:active):
        def native(e,p):
            return dict(envelope=e,nativeValid=review and p==base,observedHistoryPreserved=True,sourceReviewed=True,safetyClear=True,attemptAbsent=True)
        return link(db,req,base,token,config,lambda *a,**k:proof,current,lambda:1000,native,fictional=True,interrupt=interrupt)
    def denied(fn,reason):
        try:fn()
        except Hold as exc:
            require(str(exc)==reason,"unexpected first-link denial: "+str(exc));return
        raise AssertionError("expected hold")
    denied(lambda:call(dict(r,account=Y)),"account mapping or lifecycle changed")
    denied(lambda:call(dict(r,explicit=False)),"explicit initial link required")
    denied(lambda:call(dict(r,sourceDigest="a"*64)),"source records mismatch")
    denied(lambda:call(review=False),"independent native review required")
    denied(lambda:call(interrupt=True),"intentional initial interruption")
    count=[]
    def revoked(_):
        count.append(1);return active if len(count)==1 else dict(active,active=False)
    denied(lambda:call(current=revoked),"current verified session required")
    require(call()["status"]=="committed" and call()["status"]=="replay-noop","initial commit/replay")
    denied(lambda:call(dict(r,intent="fixture-second-initial")),"initial receipt conflict")
    require_unbound(db);db.execute("RESET ROLE")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.head").fetchone()["n"]==2,"initial head inventory")
    require(db.execute("SELECT count(*) n FROM bfit_training_candidate.initial_receipt").fetchone()["n"]==1,"initial receipt inventory")
    require(db.execute("SELECT body FROM bfit_training_candidate.anchor WHERE account_id=%s AND revision=1",(X,)).fetchone()["body"]["rows"]==base,"initial raw rows changed")
    print(json.dumps(dict(audit="provider-history-initial-candidate",nativeOriginRecords=len(base),initialReceiptPreserved=True,replayNoop=True,denials=7,interruptedLinkRollback=True,sessionRevocationRollback=True,foreignOwnerDenied=True,explicitConsent=True,actualNativeReview=False,actualProviderSession=False,localRecordsChanged=False,hostedWriteEnabled=False,releaseAdmission=False)))
