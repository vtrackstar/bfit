"""Actual browser-origin CI bridge rehearsal, no writes or deployed signer.
Only sanitized status leaves this process; ticket and ephemeral key stay local.
"""
import json,os,secrets,sys
from .contracts import Hold,require
from .hosted_native_admission_bridge_fixture import issue_reviewed_fixture,SEAL
from .hosted_increment_admission_ticket import verify
from .nine_family_server_preflight import exact,raw_digest,integer

def run():
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_SERVER_NATIVE_REVIEW")=="1" and os.environ.get("BFIT_NATIVE_DURABLE_REHEARSAL")=="1","isolated fixture required")
    raw=sys.stdin.buffer.read(8_000_001);require(len(raw)<=8_000_000,"bounded evidence")
    q=json.loads(raw);require(exact(q,("base","packet","fixtureNow","runningObservation")),"fixture input")
    b,p=q["base"],q["packet"]
    require(b["subject"]=="fixture-release-two" and integer(b["revision"]) and 1<=b["revision"]<=10,"fixed owner")
    rev=b["revision"];intent="fixture-native-increment-"+str(rev)
    # Fixed synthetic context owned by this harness, not a live identity proof.
    require(p.get("kind")=="fictional-native-increment-v1" and p.get("explicit") is True and p.get("consentIdentity")==dict(subject="fixture-release-two",tenant="fixture-aggregate-tenant",epoch=2,intent=intent,verified=True,fresh=True,sessionActive=True),"fixture consent")
    c=dict(subject="fixture-release-two",session="fixture-bridge-session",account="fixture-bridge-account",intent=intent,expectedRevision=rev,identityRevision=1,consentRevision=1,epoch=2,enabled=True,active=True)
    key=secrets.token_bytes(32)
    now=1000000
    t=issue_reviewed_fixture(key,context=c,base=b,packet=p,fixture_now=q["fixtureNow"],clock=lambda:now,running_observation=q["runningObservation"])
    # Reconstruct the expected writer context from raw rows and fixed server
    # values, never simply use the ticket's own envelope as observed state.
    e=dict(subject=c["subject"],session=c["session"],account=c["account"],intent=intent,expectedRevision=rev,baseDigest=raw_digest(b["rows"]),candidateDigest=raw_digest(p["rows"]),scope=p["binding"]["scope"],identityRevision=1,consentRevision=1,epoch=2,validatorSeal=SEAL,issuedAt=now,expiresAt=now+120000)
    require(verify(key,t,e,now),"exact writer binding")
    for f,v in (("candidateDigest","0"*64),("baseDigest","0"*64),("session","fixture-rival-session"),("epoch",3),("expectedRevision",rev+1),("validatorSeal","0"*64)):
        require(not verify(key,t,dict(e,**{f:v}),now),"altered writer context")
    require(not verify(key,t,e,now+120000),"expired ticket accepted")
    result=dict(status="fixture-native-admission-bridge-reviewed",scope=e["scope"],baseRevision=rev,denials=7,releaseAdmission=False,hostedWriteEnabled=False)
    if os.environ.get("BFIT_NATIVE_ADMISSION_WRITER")=="1":
        from .native_admission_writer_rehearsal import rehearse_reviewed_writer
        result["writer"]=rehearse_reviewed_writer(key,t,e,b,p,now)
    print(json.dumps(result,separators=(",",":")))

if __name__=="__main__":
    try:run()
    except Exception:
        # Never emit a raw traceback, packet, key, or child output.
        sys.exit("native admission bridge fixture rejected")
