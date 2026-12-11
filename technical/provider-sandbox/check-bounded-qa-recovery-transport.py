"""Offline fixed response fixtures. No provider, no credential use."""
import importlib.util,sys,hashlib
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
r=load("bounded_qa_provider_readback","bounded_qa_provider_readback.py")
m=load("recovery","bounded_qa_recovery_transport.py")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";device="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
base=c.Head(2,0,"1"*64);payload='{"fictional":true}';h=c.Head(5,0,hashlib.sha256(payload.encode()).hexdigest());l=c.Lease.plan(a,s,base,1796950000000,900000,"a"*24)
class Read(r.Readback):
    def __init__(self):super().__init__(None,None,a,s,"x.y.z");self.calls=[];self.fault=None;self.h=h;self.scope=True
    def head(self):return self.h
    def _post(self,url,p,with_status=False):
        assert url==r.EDGE and with_status
        self.calls.append(p)
        if p["operation"]=="append":
            assert p["commands"]==[]
            return (409,r.HOLD)
        q=p["review"];assert q["device"]==device and q["revision"]==h.revision and q["digest"]==h.digest
        common={"revision":h.revision,"digest":h.digest,"historyVerified":True,"destinationVerified":False,"restoreAuthorized":False,"releaseAdmission":False}
        if q["operation"]=="preview":
            assert q["handle"] is None and q["explicit"] is False
            if self.fault=="preview-lost":raise c.Hold("unknown")
            return 200,{**common,"status":"restore-preview","reviewDigest":"2"*64,"expiresInSeconds":120}
        assert q["handle"]=="2"*64 and q["explicit"] is True
        if len(self.calls)==3:return (200,{}) if self.fault=="replay" else (409,r.HOLD)
        if self.fault=="confirm-lost":raise c.Hold("unknown")
        return 200,{**common,"status":"restore-copy-reviewed","localRecordsChanged":False,"applyAuthorized":self.fault=="apply","trainingAuthorized":False,"record":{"revision":h.revision,"digest":h.digest,"payload":"wrong" if self.fault=="digest" else payload}}
def mk():
    d=Read();return d,m.RecoveryTransport(d,l,device,"3"*64,lambda _:d.scope,lambda _:d.scope)
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
d,o=mk();check(o.verify_restore_review(l,h));check(len(d.calls)==3);hold(lambda:o.verify_restore_review(l,h));check(len(d.calls)==3)
check(o.verify_paused_write_denial(l,h));check(len(d.calls)==4)
for fault,count in (("preview-lost",1),("confirm-lost",2),("apply",2),("digest",2),("replay",3)):
    d,o=mk();d.fault=fault;hold(lambda:o.verify_restore_review(l,h));check(len(d.calls)==count);hold(lambda:o.verify_restore_review(l,h));check(len(d.calls)==count)
d,o=mk();d.scope=False;hold(lambda:o.verify_restore_review(l,h));hold(lambda:o.verify_paused_write_denial(l,h));check(not d.calls)
d,o=mk();d.h=base;hold(lambda:o.verify_restore_review(l,h));check(not d.calls)
hold(lambda:m.RecoveryTransport(d,l,a,"3"*64,lambda _:True,lambda _:True))
print(f"BOUNDED_QA_RECOVERY_TRANSPORT_PASS; assertions={n}; mock_only=true; local_apply=false")
