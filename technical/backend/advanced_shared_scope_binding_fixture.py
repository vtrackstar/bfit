"""CI-only identity seam. Engine scope is a stable synthetic namespace, not
authorization. Provider identity, consent epoch and session are separate fences.
Do not map real accounts into a fixture or migrate existing scope IDs."""
import hashlib,json
from .provider_identity_candidate import canonical_uuid
from .nine_family_server_preflight import exact,integer
from .test_provider_sandbox_schema import A,B,X,Y
FIELDS=("account","subject","session","identityRevision","consentRevision","consentEpoch","generation","active","consentEnabled")
def bind(observed,*,fictional=False):
    if fictional is not True or not exact(observed,FIELDS):raise ValueError("synthetic scope only")
    a,s=observed["account"],observed["subject"]
    if (a,s) not in ((X,A),(Y,B)) or not canonical_uuid(observed["session"]):raise ValueError("fixture account")
    if not all(integer(observed[k]) for k in ("identityRevision","consentRevision","consentEpoch","generation")) or observed["identityRevision"]<1 or observed["consentEpoch"]<1 or type(observed["active"]) is not bool or type(observed["consentEnabled"]) is not bool:raise ValueError("account fence")
    # Stable generation namespace. Consent toggles and session refresh must
    # not change historical workout IDs or rewrite old command envelopes.
    raw=json.dumps(["bfit-workspace-scope-v1",a,observed["generation"]],separators=(",",":")).encode()
    scope=dict(tenant="fixture-bfit-personal",subject="fixture-"+hashlib.sha256(raw).hexdigest()[:48],epoch=1)
    return dict(scope=scope,authority=dict(observed),writeAuthorized=False,releaseAdmission=False)
def admit(prior,observed,*,fictional=False):
    current=bind(observed,fictional=fictional)
    if prior!=current or current["authority"]["active"] is not True or current["authority"]["consentEnabled"] is not True:raise ValueError("current authority required")
    return current["scope"]
def qualify_scope(bridge):
    import subprocess
    old=dict(account=X,subject=A,session=A,identityRevision=1,consentRevision=0,consentEpoch=1,generation=0,active=True,consentEnabled=False)
    enabled=dict(old,identityRevision=2,consentRevision=1,consentEpoch=2,consentEnabled=True)
    renewed=dict(enabled,session=B)
    paused=dict(enabled,identityRevision=3,consentRevision=2,consentEpoch=3,active=False,consentEnabled=False)
    resumed=dict(paused,identityRevision=4,consentRevision=3,consentEpoch=4,active=True,consentEnabled=False)
    reenabled=dict(resumed,identityRevision=5,consentRevision=4,consentEpoch=5,consentEnabled=True)
    original=bind(enabled,fictional=True);scope=original["scope"]
    assert all(bind(x,fictional=True)["scope"]==scope for x in (old,renewed,paused,resumed,reenabled))
    assert bind(dict(enabled,generation=1),fictional=True)["scope"]!=scope
    assert bind(dict(enabled,account=Y,subject=B),fictional=True)["scope"]!=scope
    def deny(fn):
        try:fn()
        except ValueError:return
        raise AssertionError("stale authority")
    for x in (old,renewed,paused,resumed,reenabled,dict(enabled,generation=1),dict(enabled,account=Y,subject=B)):
        deny(lambda:admit(original,x,fictional=True))
    deny(lambda:admit(bind(paused,fictional=True),paused,fictional=True))
    deny(lambda:bind(enabled))
    assert admit(bind(reenabled,fictional=True),reenabled,fictional=True)==scope
    command=dict(id="fixture-scope-setup",epoch=1,expectedVersion=0,type="setup",plan=dict(id="fixture-scope-plan",label="Synthetic",mode="season",start="2027-09-01",end="2027-09-07",cycles=[dict(id="fixture-cycle",label="Week",kind="week",start="2027-09-01",end="2027-09-07")]))
    def replay(s,h,c=None):
        return json.loads(subprocess.check_output(["node",str(bridge)],input=json.dumps(dict(scope=s,history=h,command=c,readDate=None)),text=True,timeout=15))
    assert replay(scope,[],command)==dict(status="fixture-validated",version=1)
    before=replay(scope,[command])
    assert before["status"]=="fixture-workspace-report" and before["trainingAuthorized"] is False
    assert replay(admit(bind(reenabled,fictional=True),reenabled,fictional=True),[command])==before
    print("Workspace scope seam: consent epoch changes do not rewrite command IDs; nine stale/invalid authority denials, new generation/rival distinct, actual replay stable; synthetic only")
