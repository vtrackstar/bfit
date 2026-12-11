"""CI-only actual browser-source proof composition. No database or network."""
import json,os,sys
from .customer_initial_link_review import prepare_initial_link,raw
from .customer_native_replay_review import sha

def main():
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_CUSTOMER_SUBSET_SOURCE")=="1"
    packet=json.loads(sys.stdin.buffer.read(9000000))
    source,proof=packet["snapshot"],packet["proof"]
    t=1797010000
    claims=dict(sub=proof["subject"],session_id="44444444-4444-4444-8444-444444444444",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",role="authenticated",is_anonymous=False,iat=t-1,exp=t+240)
    consent=dict(subject=claims["sub"],session=claims["session_id"],account="33333333-3333-4333-8333-333333333333",request="55555555-5555-4555-8555-555555555555",identityRevision=2,consentRevision=1,epoch=2,sourceRevision=proof["sourceRevision"],sourceDigest=proof["sourceDigest"],nextDigest=proof["nextDigest"],explicit=True)
    now=[t]
    # This fixture uses exact proof from the sealed native reviewer invoked
    # in the same browser qualification. Production cannot accept this packet
    # from a client; it needs its own trusted native review invocation.
    def review(subject,source_raw):
        assert subject==proof["subject"] and sha(source_raw)==proof["sourceDigest"]
        return proof
    def prepare(c=claims,p=consent,s=raw(source),r=review):
        return prepare_initial_link(claims=c,consent=p,source_json=s,review_native=r,clock=lambda:now[0])
    command,check=prepare()
    evidence=raw({"subject":claims["sub"],"session":claims["session_id"],"review":command["review"]})
    assert check(evidence) and command["review"]["nextRaw"]==proof["nextRaw"]
    assert command["review"]["sourceDigest"]==proof["sourceDigest"]
    count=0
    for key,value in (("account",claims["sub"]),("request",claims["sub"]),("identityRevision",3),("consentRevision",2),("epoch",3),("sourceDigest","0"*64),("nextDigest","0"*64),("nextRaw","[]"),("explicit",False)):
        changed=json.loads(evidence);changed["review"][key]=value
        assert not check(raw(changed));count+=1
    for key,value in (("subject",claims["session_id"]),("session",claims["sub"])):
        changed=json.loads(evidence);changed[key]=value
        assert not check(raw(changed));count+=1
    for c,p,s,r in (
        (claims,dict(consent,explicit=False),raw(source),review),
        (claims,dict(consent,sourceDigest="0"*64),raw(source),review),
        (claims,dict(consent,sourceRevision=0),raw(source),review),
        (dict(claims,session_id=claims["sub"]),consent,raw(source),review),
        (claims,consent,raw(source).replace('"schema":1','"schema":1,"schema":1',1),review),
        (claims,consent,raw(source),lambda *_:dict(proof,uploadAuthorized=True)),
        (claims,consent,raw(source),lambda *_:dict(proof,nextRaw="[]")),
    ):
        try:prepare(c,p,s,r)
        except (ValueError,TypeError,AssertionError):count+=1
        else:raise AssertionError("invalid proof accepted")
    now[0]=t+60;assert not check(evidence);count+=1
    print("BFIT_CUSTOMER_INITIAL_LINK_BINDING_PASS; denials="+str(count)+"; native_proof=browser_fixture; sql=false; releaseAdmission=false")
    if os.environ.get("BFIT_CUSTOMER_SUBSET_SQL")=="1":
        import unittest
        from . import test_customer_account_session_candidate as suite
        assert os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
        suite._native_browser_packet=packet
        try:
            test=suite.CustomerSessionCandidateTests("test_customer_admission_is_private_and_disabled")
            result=unittest.TextTestRunner(verbosity=1).run(unittest.TestSuite([test]))
            assert result.wasSuccessful() and result.testsRun==1 and not result.skipped
        finally:
            suite._native_browser_packet=None
if __name__=="__main__":main()
