"""Offline mock session lock and fixed account scope tests."""
import importlib.util,sys
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
r=load("bounded_qa_retirement_db","bounded_qa_retirement_db.py")
m=load("session","bounded_qa_operator_session.py")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";sid="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
base=c.Head(2,0,"1"*64);l=c.Lease.plan(a,s,base,1796950000000,900000,"a"*24)
class Rows:
    def __init__(self,rows):self.rows=rows
    def fetchall(self):return self.rows
    def fetchone(self):return self.rows[0]
class DB:
    def __init__(self):
        self.ro=False;self.pid=42;self.lock=False;self.closed=False;self.occupied=False;self.fault=None
        self.gate=[];self.keys=[(l.append_kid,"advanced-append",l.start,l.issue_until,l.deadline,True),(l.transition_kid,"mixed-transition",l.start,l.issue_until,l.deadline,True)]
        self.state=("active",False,2,0,base.digest);self.now=l.start;self.acqs=0
    def rollback(self):self.ro=False
    def close(self):self.closed=True;self.lock=False
    def execute(self,q,args=()):
        assert not self.closed
        if q=="SET TRANSACTION READ ONLY":self.ro=True;return
        assert self.ro
        if q=="SHOW transaction_read_only":return Rows([("on",)])
        if q.startswith("SELECT pg_backend_pid(),pg_try"):
            assert args==m.LOCK;self.acqs+=1
            self.lock=not self.occupied
            if self.fault=="acquire-lost":raise OSError()
            return Rows([(self.pid,self.lock)])
        if q==m.LOCK_HELD:return Rows([(self.pid,self.lock)])
        if q.startswith('SELECT pg_advisory_unlock'):
            assert args==m.LOCK
            had=self.lock;self.lock=False;return Rows([(had,)])
        if q==m.PINS:return Rows([m.EXPECTED if self.fault!="pin" else ("0",)*3])
        if q==m.SCOPE:return Rows([(0 if self.fault=="scope" else 1,)])
        if q==m.ACTIVE:return Rows([(0 if self.fault=="session" else 1,)])
        if q==m.STATE:return Rows([self.state])
        if q==m.GATE:return Rows(self.gate)
        if q==m.KEYS:return Rows(self.keys)
        if "clock_timestamp" in q:return Rows([(self.now,)])
        raise AssertionError(q)
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
def mk():
    d=DB();o=m.OperatorSession(d,l,sid);check(o.acquire());return d,o
d,o=mk();check(o.verify());check(d.acqs==1);hold(o.acquire);check(d.acqs==1)
check(o.scope_check(l,"consent-enable-sync"))
check(not o.scope_check(l,"write-transition"))
d.gate=[(a,s,True,True,True)];d.keys=[(*x[:5],False) for x in d.keys];d.state=("active",True,2,0,base.digest)
check(o.scope_check(l,"write-transition"));check(not o.scope_check(l,"write-append"));check(not o.scope_check(l,"consent-pause"))
d.state=("active",True,4,0,"2"*64);check(o.scope_check(l,"write-append"));check(not o.scope_check(l,"write-transition"))
d.gate=[(a,s,True,False,True)];d.keys=[(*x[:5],True) for x in d.keys];d.now=l.deadline
check(o.scope_check(l,"consent-pause"));hold(lambda:o.scope_check(l,"write-append"))
o.close();check(d.closed and not d.lock);hold(o.verify)
for fault in ("pin","scope","session"):
    d,o=mk();d.fault=fault;hold(lambda:o.scope_check(l,"consent-enable-sync"));o.close()
for fault in ("pid","lock","foreign-key","foreign-gate","expired"):
    d,o=mk()
    if fault=="pid":d.pid+=1
    if fault=="lock":d.lock=False
    if fault=="foreign-key":d.keys[0]=("unknown",*d.keys[0][1:])
    if fault=="foreign-gate":d.gate=[(s,a,True,False,False)]
    if fault=="expired":d.now=l.issue_until
    hold(lambda:o.scope_check(l,"consent-enable-sync"))
    if fault in ("pid","lock"):hold(o.close)
    else:o.close()
    check(d.closed)
for fault in ("occupied","acquire-lost"):
    d=DB();o=m.OperatorSession(d,l,sid)
    if fault=="occupied":d.occupied=True
    else:d.fault=fault
    hold(o.acquire);check(d.closed and not d.lock)
print(f"BOUNDED_QA_OPERATOR_SESSION_PASS; assertions={n}; mock_only=true; activation=false")
