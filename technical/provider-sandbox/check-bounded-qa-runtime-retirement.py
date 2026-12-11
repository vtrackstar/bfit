"""Synthetic-only management API and runtime probe fixtures."""
import importlib.util,sys
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
r=load("runtime","bounded_qa_runtime_retirement.py")
l=c.Lease.plan("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",c.Head(2,0,"1"*64),1796950000000,900000,"a"*24)
class API:
    def __init__(self):self.values={"UNRELATED":"fixture"};self.calls=[];self.fault=None;self.session=True;self.denied=True;self.runtime=True
    def names(self):return set(self.values)
    def create(self,v):
        self.calls.append("create");self.values.update(v)
        if self.fault=="create":raise OSError()
    def remove(self,names):
        self.calls.append("remove")
        for n in names:self.values.pop(n,None)
        if self.fault=="remove":raise OSError()
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
def mk(prepared=True):
    a=API();o=r.RuntimeRetirement(a,l,lambda:a.session,lambda x:x==l and a.denied,lambda mode:a.runtime)
    check(o.begin())
    if prepared:
        o.record_attempt(r.ALL)
        a.values.update({n:"fixture" for n in r.ALL})
    return a,o
a,o=mk();hold(lambda:o.enter_read_only_review(l,lambda _:False));check(not a.calls)
check(o.enter_read_only_review(l,lambda x:x==l));check(a.values[r.PRIVACY]=="enabled")
check(o.switch_read_only(l));check(a.values[r.MODE]=="read-only");check(a.values[r.PRIVACY]=="disabled")
hold(lambda:o.remove_exact_owned_names([r.MODE]))
check(o.remove_exact_owned_names(r.SIGN));check(o.verify_secret_absence(r.SIGN));check(set(a.values)==r.CONTEXT|{"UNRELATED"})
check(o.remove_exact_owned_names(r.SIGN));check(a.calls.count("remove")==1)
a,o=mk();check(o.disable_runtime(l));check(o.remove_exact_owned_names(r.ALL));check(o.verify_secret_absence(r.ALL));check(a.values=={"UNRELATED":"fixture"})
a,o=mk(False);check(o.disable_runtime(l));check(not a.calls)
hold(lambda:o.record_attempt(["UNRELATED"]))
for fault in ("session","denied","foreign","runtime","create"):
    a,o=mk()
    if fault=="session":a.session=False
    if fault=="denied":a.denied=False
    if fault=="foreign":a.values[r.PREFIX+"FOREIGN"]="fixture"
    if fault=="runtime":a.runtime=False
    if fault=="create":a.fault="create"
    hold(lambda:o.switch_read_only(l));check("remove" not in a.calls)
a,o=mk();check(o.disable_runtime(l));a.fault="remove";hold(lambda:o.remove_exact_owned_names(r.ALL));check(a.calls.count("remove")==1);check(o.verify_secret_absence(r.ALL))
a,o=mk(False);a.values[r.MODE]="foreign";hold(lambda:o.record_attempt([r.MODE]))
a=API();a.values[r.MODE]="foreign";o=r.RuntimeRetirement(a,l,lambda:True,lambda _:True,lambda _:True);hold(o.begin)
print(f"BOUNDED_QA_RUNTIME_RETIREMENT_PASS; assertions={n}; mock_only=true; activation=false")
