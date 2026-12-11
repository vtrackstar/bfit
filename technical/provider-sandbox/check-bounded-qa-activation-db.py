"""Mock only. No network, database connection, material or live activation."""
import importlib.util,sys
from pathlib import Path
from types import SimpleNamespace
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
r=load("bounded_qa_retirement_db","bounded_qa_retirement_db.py")
s=load("bounded_qa_operator_session","bounded_qa_operator_session.py")
m=load("activation","bounded_qa_activation_db.py")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";sub="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";sid="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
base=c.Head(2,0,"1"*64);l=c.Lease.plan(a,sub,base,1796950000000,900000,"a"*24)
class Rows:
    def __init__(self,rows=(),count=0):self.rows=rows;self.rowcount=count
    def fetchone(self):return self.rows[0]
    def fetchall(self):return self.rows
class DB:
    def __init__(self):
        self.gate=[];self.keys=[(l.append_kid,"advanced-append",l.start,l.issue_until,l.deadline,True),(l.transition_kid,"mixed-transition",l.start,l.issue_until,l.deadline,True)]
        self.state=("active",1,False,1,1,2,0,base.digest);self.now=l.start;self.fault=None;self.saved=None;self.commits=0;self.mode=None;self.calls=[]
    def rollback(self):
        if self.saved is not None:self.gate,self.keys=self.saved
        self.saved=None;self.mode=None
    def commit(self):self.saved=None;self.mode=None;self.commits+=1
    def execute(self,q,args=()):
        if q.startswith("SET TRANSACTION"):
            self.mode="write" if q.endswith("WRITE") else "read";self.saved=(self.gate[:],self.keys[:]);return Rows()
        assert self.mode
        if q.startswith("SET LOCAL"):return Rows()
        if q==s.LOCK_HELD:return Rows([(42,self.fault!="lock")])
        if q==r.SCOPE:return Rows([(1,)])
        if q==s.PINS:return Rows([s.EXPECTED if self.fault!="pin" else ("bad",)*3])
        if q==s.ACTIVE:return Rows([(0 if self.fault=="session" else 1,)])
        if q==m.STATE:return Rows([self.state])
        if q==m.CLOCK:return Rows([(self.now,)])
        if q==r.GATE:return Rows(self.gate[:])
        if q==r.KEYS:return Rows(self.keys[:])
        if q.startswith("SELECT pg_advisory_xact_lock"):return Rows()
        assert self.mode=="write"
        self.calls.append(q.split()[0])
        if q.startswith("INSERT"):self.gate=[(a,sub,True,False,False)];return Rows(count=1)
        if "SET revoked=false" in q:
            self.keys=[(*k[:5],False) if k[:5]==args else k for k in self.keys];return Rows(count=1)
        if "SET write_enabled=true" in q:
            if self.fault=="gate-update":return Rows(count=0)
            self.gate=[(a,sub,True,True,False)];return Rows(count=1)
        if "SET restore_enabled" in q:self.gate=[(a,sub,True,False,args[0])];return Rows(count=1)
        raise AssertionError(q)
class Session(s.OperatorSession):
    def __init__(self,d):super().__init__(d,l,sid);self.pid=42
    def verify(self):return self.db.fault!="lock"
    def scope_check(self,lease,op):return lease==l and op=="write-transition" and self.db.gate==[(a,sub,True,True,False)] and all(not k[5] for k in self.db.keys)
def mk():
    d=DB();o=m.ActivationDB(Session(d),lambda _:d.fault!="runtime");return d,o
def consent(d):
    d.state=("active",2,True,2,2,2,0,base.digest)
    return SimpleNamespace(lifecycle="active",enabled=True,identity_revision=2,revision=2,epoch=2)
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
d,o=mk();check(o.prepare_closed_gate(l));check(d.gate==[(a,sub,True,False,False)])
current=consent(d);check(o.open_scoped_write_gate(l,current));check(all(not k[5] for k in d.keys))
hold(lambda:o.open_scoped_write_gate(l,current));hold(lambda:o.set_restore_review(l,True))
d.gate=[(a,sub,True,False,False)];d.keys=[(*k[:5],True) for k in d.keys]
check(o.set_restore_review(l,True));check(d.gate[0][4]);check(o.set_restore_review(l,False));check(not d.gate[0][4])
for fault in ("lock","pin","session","expired","key","gate"):
    d,o=mk()
    if fault=="expired":d.now=l.issue_until
    elif fault=="key":d.keys=d.keys[:1]
    elif fault=="gate":d.gate=[(sub,a,True,False,False)]
    else:d.fault=fault
    hold(lambda:o.prepare_closed_gate(l));check(not d.calls and d.commits==0)
for fault in ("runtime","gate-update","consent","head","expired"):
    d,o=mk();check(o.prepare_closed_gate(l));current=consent(d)
    if fault=="consent":d.state=("active",3,True,2,2,2,0,base.digest)
    elif fault=="head":d.state=("active",2,True,2,2,3,0,"2"*64)
    elif fault=="expired":d.now=l.issue_until
    else:d.fault=fault
    hold(lambda:o.open_scoped_write_gate(l,current));check(not d.gate[0][3] and all(k[5] for k in d.keys))
print(f"BOUNDED_QA_ACTIVATION_DB_PASS; assertions={n}; mock_only=true; hosted=false")
