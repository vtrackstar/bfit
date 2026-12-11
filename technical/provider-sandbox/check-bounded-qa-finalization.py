"""Mock-only finalization tests, no credentials, no provider access."""
import sys,importlib.util
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
m=load("finalization","bounded_qa_finalization.py")
from bounded_qa_operator_session import OperatorSession
from bounded_qa_activation_db import ActivationDB
from bounded_qa_provider_readback import Readback
from bounded_qa_mutation_transport import MutationTransport
from bounded_qa_runtime_retirement import RuntimeRetirement,ALL
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";sid="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
base=c.Head(2,0,"1"*64);h=c.Head(5,0,"2"*64);l=c.Lease.plan(a,s,base,1796950000000,900000,"a"*24)
prefix={"anchors":[{"a":1}],"events":[{"e":1}]}
class Session(OperatorSession):
    def __init__(self):super().__init__(object(),l,sid);self.ok=True
    def verify(self):return self.ok
class DB(ActivationDB):
    def __init__(self,session):super().__init__(session,lambda _:True);self.gate=[(a,s,True,False,True)];self.keys=[(l.append_kid,"advanced-append",l.start,l.issue_until,l.deadline,True)];self.state=m.Consent("active",2,2,2,True);self.h=h;self.mixed=3;self.sessions=1;self.denied=True
    def verify_database_denial(self,_):return self.denied
    def set_restore_review(self,lease,enabled):self.gate=[(a,s,True,False,enabled)];return True
class Resp:
    status=204
    def geturl(self):return m.LOGOUT
    def __enter__(self):return self
    def __exit__(self,*_):pass
class Read(Readback):
    def __init__(self,db):super().__init__(db.db,self,a,s,"x.y.z");self.d=db;self.fault=None;self.calls=0
    def inspect(self):
        q=self.d.state
        return {"status":"account-state","lifecycle":q.lifecycle,"identityRevision":q.identity_revision,"consentRevision":q.revision,"epoch":q.epoch,"enabled":q.enabled,"uploadAuthorized":False,"releaseAdmission":False}
    def head(self):return self.d.h
    def native_prefix(self):return prefix
    def export(self):
        return {"status":"training-export-reviewed","releaseAdmission":False,"export":{"format":"mixed-history-v1","scope":"training-history-only","head":{"revision":self.d.h.revision,"generation":0,"digest":self.d.h.digest},"anchors":prefix["anchors"],"events":prefix["events"] if self.fault!="prefix" else [],"receipts":{},"completeAccountExport":False,"restoreAuthorized":False,"releaseAdmission":False}}
    def open(self,req,timeout):
        self.calls+=1;assert req.full_url==m.LOGOUT
        self.d.sessions=0
        if self.fault=="logout":raise OSError()
        return Resp()
class Mut(MutationTransport):
    def __init__(self,read):super().__init__(read,l,{"transition":("fixture-provider-a","1"*64),"append":("fixture-provider-b","2"*64)},lambda *_:True);self.calls=0
    def control(self,op,before):
        self.calls+=1;assert op=="pause";self.readback.d.state=before.expected(op)
        return {**self.readback.inspect(),"status":"control-applied"}
class Runtime(RuntimeRetirement):
    def __init__(self):super().__init__(None,l,lambda:True,lambda _:True,lambda _:True);self.owned.update(ALL);self.clean=True
    def verify_secret_absence(self,names):return self.clean
class Final(m.Finalization):
    def _snapshot(self):
        d=self.db
        return d.state,d.h,d.gate,d.keys,d.mixed,d.sessions,d.sessions
def mk():
    d=DB(Session());r=Read(d);u=Mut(r);v=Runtime();return d,r,u,v,Final(d,r,u,v,prefix)
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
d,r,u,v,o=mk();check(o.reconcile(l));check(not d.gate[0][4] and not d.state.enabled and u.calls==1);check(o.denial_scope(l));check(o.logout(l));check(r.calls==1);check(o.final_audit(l,True));hold(lambda:o.logout(l))
d,r,u,v,o=mk();d.h=base;d.mixed=0;d.gate=[];d.keys=[];d.state=m.Consent("active",1,1,1,False)
check(o.reconcile(l) is False);check(u.calls==0);check(o.logout(l));check(o.final_audit(l,False))
for fault in ("denied","history","mixed","session"):
    d,r,u,v,o=mk()
    if fault=="denied":d.denied=False
    elif fault=="history":d.h=c.Head(1,1,"3"*64)
    elif fault=="mixed":d.mixed=2
    else:d.sessions=0
    hold(lambda:o.reconcile(l));check(r.calls==0)
for fault in ("prefix","logout","secret"):
    d,r,u,v,o=mk();check(o.reconcile(l))
    if fault=="secret":v.clean=False
    else:r.fault=fault
    hold(lambda:o.logout(l));check(r.calls==(1 if fault=="logout" else 0));hold(lambda:o.final_audit(l,True))
    if fault=="logout":hold(lambda:o.logout(l));check(r.calls==1)
d,r,u,v,o=mk();check(o.reconcile(l));check(o.logout(l));d.sessions=1;hold(lambda:o.final_audit(l,True))
print(f"BOUNDED_QA_FINALIZATION_PASS; assertions={n}; mock_only=true; hosted=false")
