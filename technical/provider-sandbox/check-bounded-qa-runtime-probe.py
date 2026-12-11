"""Synthetic fixed-target runtime proof tests; no network."""
import importlib.util,sys
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
r=load("bounded_qa_provider_readback","bounded_qa_provider_readback.py")
m=load("probe","bounded_qa_runtime_probe.py")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";l=c.Lease.plan(a,s,c.Head(2,0,"1"*64),1796950000000,900000,"a"*24)
class Read(r.Readback):
    def __init__(self):
        super().__init__(None,None,a,s,"x.y.z");self.result=(200,m.VERIFIED);self.calls=[];self.t=l.start;self.session=True
    def now(self):return self.t
    def _post(self,url,payload,with_status=False):
        assert url==r.EDGE and with_status is True
        self.calls.append(payload);return self.result
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
d=Read();o=m.RuntimeProbe(d,l,"2"*64,"3"*64,lambda:d.session)
check(o.write_ready(l));check(d.calls[-1]["expected"]["writeUntilMs"]==l.issue_until)
check(d.calls[-1]["expected"]["appendCommitment"]=="2"*64);check(d.calls[-1]["expected"]["privacyReview"] is False)
check(o("read-only"));check(d.calls[-1]=={"operation":"qa-runtime-status","expected":{"account":a,"mode":"read-only"}})
check(o("read-only-review"));check(d.calls[-1]["expected"]["mode"]=="read-only-review")
for code in (409,503):
    d.result=(code,r.HOLD);check(not o("read-only"));check(o("disabled")== (code==503))
d.result=(200,m.VERIFIED);check(not o("disabled"))
d.result=(200,{**m.VERIFIED,"extra":True});check(not o("read-only"))
d.t=l.issue_until;hold(lambda:o.write_ready(l))
d.session=False;hold(lambda:o("disabled"));d.session=True
hold(lambda:o("other"));hold(lambda:m.RuntimeProbe(d,l,"2"*64,"2"*64,lambda:True))
print(f"BOUNDED_QA_RUNTIME_PROBE_PASS; assertions={n}; mock_only=true; hosted=false")
