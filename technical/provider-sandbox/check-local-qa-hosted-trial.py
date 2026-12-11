"""Offline-only qualification of candidate hosted CLI. No provider credentials."""
import hashlib,importlib.util,json,subprocess,sys,tempfile
from pathlib import Path
from types import SimpleNamespace
from bounded_qa_operator_core import Hold
path=Path(__file__).with_name("local-qa-hosted-trial.py")
spec=importlib.util.spec_from_file_location("trial",path)
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
n=0
def check(v):
    global n
    assert v;n+=1
def denied(f):
    try:f()
    except Hold:check(True)
    else:raise AssertionError("unexpected approval")
now=1796950000000
m.time=SimpleNamespace(time=lambda:now/1000)
check(m.helper_blob(Path(__file__).with_name('local-revoked-secret-canary.py').read_bytes())==m.BASE_BLOB)
check(m.helper_blob(b'')=='e69de29bb2d1d6434b8b29ae775ad8c2e48c5391')
base={"schema":1,"project":m.PROJECT,"function":m.EDGE,"bundle":m.BUNDLE,
      "runtimeVersion":2,"custodyEvidence":"1"*64,"deploymentEvidence":"2"*64,
      "reviewedAtMs":now-1000,"expiresAtMs":now+600000,"activation":True,
      "scope":"single-disposable-hosted-trial"}
def encode(v):return json.dumps(v,separators=(",",":")).encode()
def pin(b):return hashlib.sha256(b).hexdigest()
raw=encode(base)
check(m.approved_evidence(raw,pin(raw),now)==base)
for change in ({"schema":True},{"project":"wrong"},{"function":"wrong"},{"bundle":"0"*64},
               {"activation":False},{"scope":"customer"},{"runtimeVersion":True},
               {"custodyEvidence":"missing"},{"deploymentEvidence":"missing"},
               {"expiresAtMs":now},{"reviewedAtMs":now+1},{"expiresAtMs":now+3600001}):
    b=encode({**base,**change});denied(lambda:m.approved_evidence(b,pin(b),now))
bad=b'{"schema":1,"schema":1}'
denied(lambda:m.approved_evidence(bad,pin(bad),now))
denied(lambda:m.approved_evidence(raw,None,now))
denied(lambda:m.approved_evidence(raw,"0"*64,now))
p=subprocess.run([sys.executable,str(path),"--execute"],input="",text=True,capture_output=True,timeout=5)
check(p.returncode==2 and "no credentials or network" in p.stdout and not p.stderr)
# The unapproved direct call must not invoke the bootstrap either.
calls=[]
def bootstrap(*args):
    calls.append("bootstrap")
    return SimpleNamespace(lease=SimpleNamespace(deadline=now+180000)),SimpleNamespace(now=lambda:now)
m.qualify_local_session=bootstrap
denied(lambda:m.execute(None,None,None,None,raw,None,confirmed=True))
check(calls==[])
# Inject a fictional approval only into this test module. Source pin stays None.
m.APPROVAL_SHA256=pin(raw)
denied(lambda:m.execute(None,None,None,None,b'{}',None,confirmed=True))
check(calls==[])
def runner(session,readback,api,device,observation,custody,journal,confirmed=False):
    calls.append("run");check(confirmed and custody(session.lease))
    check(len(device)==36 and len(observation)==64)
    return ("JOURNEY_VERIFIED","RETIRED_READ_ONLY")
m.run_attended=runner
with tempfile.TemporaryDirectory() as tmp:
    j=Path(tmp)/"journal.jsonl"
    check(m.execute(None,None,None,None,raw,j,confirmed=True)==("JOURNEY_VERIFIED","RETIRED_READ_ONLY"))
    check(calls==["bootstrap","run"])
    denied(lambda:m.execute(None,None,None,None,raw,j,confirmed=False))
    check(calls==["bootstrap","run"])
    b=encode({**base,"expiresAtMs":now+1000});m.APPROVAL_SHA256=pin(b)
    denied(lambda:m.execute(None,None,None,None,b,j,confirmed=True))
    check(calls==["bootstrap","run","bootstrap"])
    b=encode({**base,"expiresAtMs":now});m.APPROVAL_SHA256=pin(b)
    denied(lambda:m.execute(None,None,None,None,b,j,confirmed=True))
    check(calls==["bootstrap","run","bootstrap"])
# Fixed disposable login, only fictional responses; never contact provider.
from bounded_qa_provider_readback import BASE,PUBLIC,EMAIL
target=BASE+"/auth/v1/token?grant_type=password"
fake_token="fixture.header.signature"
payload={"access_token":fake_token,"refresh_token":"fictional-not-retained","user":{"email":EMAIL,"id":"11111111-1111-1111-1111-111111111111"}}
class Reply:
    def __init__(self,raw,url=target,status=200,ctype="application/json"):
        self.raw=raw;self.url=url;self.status=status;self.headers={"Content-Type":ctype}
    def geturl(self):return self.url
    def read(self,n):return self.raw[:n]
    def __enter__(self):return self
    def __exit__(self,*args):return False
class Opener:
    def __init__(self,reply):self.reply=reply;self.calls=0
    def open(self,req,timeout):
        self.calls+=1
        check(req.full_url==target and req.get_method()=="POST" and timeout==12)
        check(req.get_header("Apikey")==PUBLIC and req.get_header("Authorization") is None)
        check(json.loads(req.data)=={"email":EMAIL,"password":"fictional-password-only"})
        return self.reply
def login(reply):
    o=Opener(reply)
    try:return m.login_disposable(o,"fictional-password-only")
    finally:check(o.calls==1)
check(login(Reply(encode(payload)))==fake_token)
for reply in (Reply(encode(payload),url="https://foreign.invalid"),Reply(encode(payload),status=401),Reply(encode(payload),ctype="text/plain"),Reply(b"x"*65537),Reply(b'{"access_token":"x","access_token":"y"}'),Reply(encode({**payload,"access_token":"bad"})),Reply(encode({**payload,"user":{"email":"foreign@example.invalid","id":payload["user"]["id"]}})),Reply(encode({**payload,"user":{"email":EMAIL,"id":"invalid"}}))):
    denied(lambda:login(reply))
o=Opener(Reply(encode(payload)))
denied(lambda:m.login_disposable(o,"short"));check(o.calls==0)
print(f"HOSTED_TRIAL_ENTRY_CANDIDATE_PASS; assertions={n}; mock_only=true; approval_pin_in_source=false; hosted=false")
