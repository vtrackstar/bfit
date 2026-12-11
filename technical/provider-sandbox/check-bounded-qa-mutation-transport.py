"""Offline mock transport; never sends provider requests."""
import importlib.util,sys
from pathlib import Path
from types import SimpleNamespace
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
r=load("bounded_qa_provider_readback","bounded_qa_provider_readback.py")
m=load("mut","bounded_qa_mutation_transport.py")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
base=c.Head(2,0,"1"*64);h=c.Head(4,0,"2"*64);l=c.Lease.plan(a,s,base,1796950000000,900000,"a"*24)
tc=[{"id":"fixture-qa-transition"}];ac=[{"id":"fixture-qa-append"}]
plans={"transition":("fixture-provider-transition",m.command_seal(tc)),"append":("fixture-provider-append",m.command_seal(ac))}
class Read(r.Readback):
    def __init__(self):super().__init__(None,None,a,s,"x.y.z");self.h=base;self.calls=[];self.fault=None;self.t=l.start;self.enabled=False
    def inspect(self):return {"status":"account-state","lifecycle":"active","identityRevision":3,"consentRevision":2,"epoch":3,"enabled":self.enabled,"uploadAuthorized":False,"releaseAdmission":False}
    def head(self):return self.h
    def now(self):return self.t
    def _post(self,url,payload):
        self.calls.append((url,payload))
        if self.fault=="lost":raise c.Hold("ambiguous")
        return {"status":"mock"}
    def lookup(self,request):
        if self.fault=="receipt":return r.HOLD
        return {"status":"fixture-receipt-verified","batchId":plans["transition"][0],"revision":4,"digest":h.digest,"writeAuthorized":False,"releaseAdmission":False,"receipt":{"batchId":plans["transition"][0],"baseRevision":2,"baseDigest":base.digest,"finalRevision":4,"finalDigest":h.digest,"bundleDigest":"3"*64}}
def mk():
    x=Read();return x,m.MutationTransport(x,l,plans,lambda lease,op:lease==l and x.fault!="scope")
def req(op="transition",head=base):
    return {"operation":op,"batchId":plans[op][0],"baseRevision":head.revision,"baseDigest":head.digest,"commands":tc if op=="transition" else ac,"explicit":True}
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
x,o=mk();before=SimpleNamespace(lifecycle="active",identity_revision=3,revision=2,epoch=3,enabled=False)
check(o.control("enable-sync",before)=={"status":"mock"})
check(x.calls[-1][0]==r.CONTROL and x.calls[-1][1]["p_account"]==a and x.calls[-1][1]["p_explicit"] is True)
hold(lambda:o.control("enable-sync",before));check(len(x.calls)==1)
hold(lambda:o.control("request-deletion",before));check(len(x.calls)==1)
for patch in ({"explicit":False},{"batchId":"fixture-provider-other"},{"commands":[{"id":"changed"}]},{"baseRevision":3},{"baseDigest":"0"*64},{"account":a}):
    x,o=mk();hold(lambda:o.write({**req(),**patch}));check(not x.calls)
for fault in ("scope","expired"):
    x,o=mk()
    if fault=="expired":x.t=l.issue_until
    else:x.fault=fault
    hold(lambda:o.write(req()));check(not x.calls)
x,o=mk();hold(lambda:o.write(req("append")));check(not x.calls)
x,o=mk();x.fault="lost";hold(lambda:o.write(req()));check(len(x.calls)==1);x.fault=None
hold(lambda:o.write(req()));check(len(x.calls)==1)
x.h=h;x.fault="receipt";hold(lambda:o.confirm_transition(h));hold(lambda:o.write(req("append",h)));check(len(x.calls)==1)
x.fault=None;o.confirm_transition(h);check(o.write(req("append",h))=={"status":"mock"});check(len(x.calls)==2)
hold(lambda:o.write(req("append",h)));check(len(x.calls)==2)
x,o=mk();x.enabled=True;hold(lambda:o.control("enable-sync",before));check(not x.calls)
x,o=mk();x.fault="scope";hold(lambda:o.control("enable-sync",before));check(not x.calls)
print(f"BOUNDED_QA_MUTATION_TRANSPORT_PASS; assertions={n}; mock_only=true; active_signing=false")
