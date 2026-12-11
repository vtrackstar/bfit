"""Composition identity and call-order tests; no credentials or live provider."""
import importlib.util,sys
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
m=load("composed","bounded_qa_composed_operator.py")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";sid="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
l=c.Lease.plan(a,s,c.Head(2,0,"1"*64),1796950000000,900000,"a"*24)
class Session(m.OperatorSession):
    def __init__(self):super().__init__(object(),l,sid);self.ok=True
    def verify(self):return self.ok
class DB(m.ActivationDB):
    def __init__(self,session):super().__init__(session,lambda _:True);self.calls=[]
    def prepare_closed_gate(self,lease):self.calls.append("prepare");return lease==l
    def set_restore_review(self,lease,enabled):self.calls.append(("restore",enabled));return lease==l
    def verify_database_denial(self,lease):self.calls.append("denial");return lease==l
class Runtime(m.RuntimeRetirement):
    def __init__(self,session):super().__init__(None,l,session.verify,lambda _:True,lambda _:True);self.calls=[]
    def begin(self):self.calls.append("begin");return True
    def record_attempt(self,names):self.owned.update(names);self.calls.append("attempt")
    def enter_read_only_review(self,lease,check):self.calls.append("review");return lease==l and check(lease)
    def switch_read_only(self,lease):self.calls.append("read");return lease==l
def mk(fault=None):
    session=Session();db=DB(session);read=m.Readback(session.db,None,a,s,"x.y.z")
    mut=m.MutationTransport(read,l,{"transition":("fixture-provider-a","1"*64),"append":("fixture-provider-b","2"*64)},lambda *_:True)
    runtime=Runtime(session);rec=m.RecoveryTransport(read,l,sid,"3"*64,lambda _:True,lambda _:True)
    def provision(lease,record):
        assert lease==l
        record(m.ALL if fault!="partial" else {next(iter(sorted(m.ALL)))})
        return fault!="unknown"
    args=[session,db,read,mut,runtime,rec,provision,lambda _:True,lambda *_:True,lambda _:False,lambda _:True,lambda *_:True]
    return args
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
args=mk();o=m.ComposedOperator(*args);check(o.owned_names is args[4].owned)
check(o.prepare_disabled_lease(l));check(o.owned_names==m.ALL);check(args[1].calls==["prepare"]);hold(lambda:o.prepare_disabled_lease(l))
check(o.enter_read_only_review(l));check(args[1].calls[-1]==("restore",True));check(args[4].calls[-1]=="review")
check(o.switch_read_only(l));check(args[1].calls[-1]==("restore",False));check(args[4].calls[-1]=="read")
check(o.reconcile_history_and_privacy(l) is False);check(args[1].calls[-1]=="denial")
for fault in ("partial","unknown"):
    args=mk(fault);o=m.ComposedOperator(*args);hold(lambda:o.prepare_disabled_lease(l));check(not args[1].calls);check(bool(o.owned_names))
args=mk();o=m.ComposedOperator(*args);args[0].ok=False;hold(lambda:o.prepare_disabled_lease(l));check(not args[4].calls)
args=mk();args[2].db=object();hold(lambda:m.ComposedOperator(*args))
args=mk();args[3].readback=mk()[2];hold(lambda:m.ComposedOperator(*args))
args=mk();args[5].readback=mk()[2];hold(lambda:m.ComposedOperator(*args))
print(f"BOUNDED_QA_COMPOSITION_PASS; assertions={n}; mock_only=true; live_entry=false")
