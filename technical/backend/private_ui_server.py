"""Dedicated loopback HTTPS browser fixture; never import or run as a production app."""
import hashlib,json,os,secrets,sys,time
from pathlib import Path
import uvicorn
from .private_http import create_private_app
from .private_plan_artifact import artifact_bytes
from .private_sessions import ISSUER,AUDIENCE
from .durable_private_sessions import DurableFixtureSessions
from .store import connect,migrate
def main():
    if os.environ.get("BFIT_PRIVATE_UI_TEST")!="1" or len(sys.argv)!=4:raise RuntimeError("Explicit isolated UI test required")
    cert,key,session_file=sys.argv[1:]
    with connect() as db:migrate(db)
    tenant="fixture-ui-tenant";order_id="fixture-ui-order"
    accounts={};proofs={};issued={}
    clock=lambda:int(time.time()*1000)
    registry=DurableFixtureSessions(generation_key=secrets.token_bytes(32),proof_resolver=proofs.get,account_resolver=lambda t,a:accounts.get(a) if t==tenant else None,clock=clock,fictional=True)
    registry.activate_generation(fictional=True)
    for scenario in ("normal","conflict","postcommit","precommit","reserve-loss","account-a","account-b"):
        owner="fixture-ui-"+scenario
        accounts[owner]=dict(tenant=tenant,actor=owner,role="client",enabled=True,epoch=1)
        handle=secrets.token_hex(32);now=clock()
        proofs[handle]=dict(issuer=ISSUER,audience=AUDIENCE,subject=owner,tenant=tenant,proofId="fixture-proof-"+scenario,verified=True,verifiedAt=now,expires=now+300000,epoch=1)
        issued[scenario]=registry.issue(handle)
    def progress(t,a):
        if t!=tenant or a not in accounts:return None
        return dict(tenant=t,owner=a,revision="fixture-source-a",verified=True,fresh=True,fields={"session-count":2,"planned-session-count":None,"training-minutes":45})
    def plans(t,a,o):
        if t!=tenant or a!="fixture-ui-normal" or o!=order_id:return None
        b=dict(tenant=t,owner=a,order=o)
        r=dict(schema=1,kind="personalized",planId="fixture-plan",instanceId="fixture-instance",revision="fixture-r1",parentRevision=None,adapter="fixture-personalized-adapter")
        order=dict(b,service="fixture-service",terms="fixture-terms",quote="fixture-quote",case="fixture-case",intakeVersion="fixture-intake",accepted=True,status="accepted",total=6999,currency="USD",acceptedDay="2026-12-01")
        payload=artifact_bytes(r,"a"*64)
        manifest=dict(artifactHash=hashlib.sha256(payload).hexdigest(),artifactBytes=len(payload))
        return dict(rawReference=json.dumps(r,separators=(",",":")),catalog=dict(service=order["service"],kind="personalized",verified=True,fresh=True,admitted=True,mappingRevision="fixture-map"),order=order,payment=dict(b,provider="stripe",verified=True,fresh=True,reference="fixture-payment",status="paid",uniqueOrder=True,quote=order["quote"],amount=order["total"],currency="USD",refund="none",dispute="none",paidDay="2026-12-02"),intake=dict(b,case=order["case"],version=order["intakeVersion"],accepted=True,safety="clear",acceptedDay="2026-12-03"),approval=dict(b,case=order["case"],intakeVersion=order["intakeVersion"],service=order["service"],terms=order["terms"],humanApproved=True,verified=True,approvalId="fixture-approval",reference=r,snapshotHash="a"*64,approvedDay="2026-12-04",**manifest),delivery=dict(b,verified=True,fresh=True,recipient=a,restricted=True,publicOrigin=False,privateCache=False,isolatedCopy=True,readback=True,right="verified",record="fixture-delivery",reference=r,snapshotHash="a"*64,approvalId="fixture-approval",deliveredDay="2026-12-05",**manifest))
    def artifacts(t,a,o,record,reference):
        if (t,a,o,record)!=(tenant,"fixture-ui-normal",order_id,"fixture-delivery"):return None
        return dict(tenant=t,owner=a,order=o,record=record,reference=reference,bytes=artifact_bytes(reference,"a"*64))
    # Exact fictional sample only. Native server validation is a separate admission gate.
    sample=[["bfit-first-pushup-v1",'{"history":[{"sample":1}]}']]
    def sync_review(binding,prior,candidate):
        ok=binding["owner"] in ("fixture-ui-account-a","fixture-ui-account-b") and not prior and candidate==sample
        return dict(binding=binding,verified=ok,observedHistoryPreserved=ok)
    app=create_private_app(session=registry.resolve,resource=lambda _:None,evidence=lambda *_:None,clock=clock,fictional=True,progress_source=progress,plan_source=plans,ui_order=order_id,fixture_origin="https://127.0.0.1:8766",revoke_session=registry.revoke,session_guard_factory=registry.transaction_guard,artifact_source=artifacts,training_sync_enabled=True,training_sync_review=sync_review,training_sync_ui=True)
    fd=os.open(session_file,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    with os.fdopen(fd,"w") as f:json.dump({k:{"token":v["token"]} for k,v in issued.items()},f)
    uvicorn.run(app,host="127.0.0.1",port=8766,ssl_certfile=cert,ssl_keyfile=key,access_log=False,proxy_headers=False)
if __name__=="__main__":main()
