"""Mock only; no database connections, credentials, or live calls."""
import importlib.util,sys
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
r=load("retirement","bounded_qa_retirement_db.py")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
l=c.Lease.plan(a,s,c.Head(2,0,"1"*64),1796950000000,900000,"a"*24)
class Rows:
    def __init__(self,rows=(),count=0):self.rows=rows;self.rowcount=count
    def fetchall(self):return self.rows
    def fetchone(self):return self.rows[0]
class DB:
    def __init__(self):
        self.gate=[(a,s,True,True,True)];self.keys=[(l.append_kid,"advanced-append",l.start,l.issue_until,l.deadline,False),(l.transition_kid,"mixed-transition",l.start,l.issue_until,l.deadline,False)]
        self.mode=None;self.ops=[];self.scope=1;self.fault=None;self.saved=None
    def rollback(self):
        if self.saved is not None:self.gate,self.keys=self.saved
        self.saved=None;self.mode=None;self.ops.append("rollback")
    def commit(self):
        assert self.mode=="write";self.ops.append("commit");self.saved=None;self.mode=None
        if self.fault=="commit-lost":raise OSError()
    def execute(self,q,args=()):
        if q.startswith("SET TRANSACTION"):
            self.mode="write" if q.endswith("WRITE") else "read";self.saved=(self.gate[:],self.keys[:]);return Rows()
        assert self.mode is not None
        if q.startswith("SET LOCAL"):return Rows()
        if q==r.SCOPE:return Rows([(self.scope,)])
        if q==r.GATE:return Rows(self.gate[:])
        if q==r.KEYS:return Rows(self.keys[:])
        if q.startswith("SELECT pg_advisory"):assert self.mode=="write" and args==(a,);self.ops.append("account-lock");return Rows()
        if q.startswith("UPDATE"):
            assert self.mode=="write"
            if "admission" in q:
                assert args==(a,s);self.ops.append("close");g=self.gate[0];self.gate=[(*g[:3],False,g[4])];return Rows(count=1)
            assert len(args)==5;self.ops.append("revoke")
            self.keys=[(*k[:5],True) if k[:5]==args else k for k in self.keys];return Rows(count=1)
        raise AssertionError(q)
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
db=DB();op=r.RetirementDB(db,l)
check(not op.verify_database_denial(l));hold(lambda:op.revoke_exact_keys(l))
check(op.close_write_gate(l));check(db.gate==[(a,s,True,False,True)])
check(op.revoke_exact_keys(l));check(op.verify_database_denial(l))
check(db.ops.index("close")<db.ops.index("commit")<db.ops.index("revoke"))
check(all(k[5] for k in db.keys))
check(op.close_write_gate(l));check(op.revoke_exact_keys(l))
for fault in ("foreign-gate","foreign-key","time","scope"):
    db=DB();op=r.RetirementDB(db,l)
    if fault=="foreign-gate":db.gate=[(s,a,True,True,False)]
    if fault=="foreign-key":db.keys[0]=("foreign",*db.keys[0][1:])
    if fault=="time":db.keys[0]=(*db.keys[0][:2],l.start+1,*db.keys[0][3:])
    if fault=="scope":db.scope=0
    hold(lambda:op.close_write_gate(l));check("close" not in db.ops and "revoke" not in db.ops)
db=DB();op=r.RetirementDB(db,l);db.fault="commit-lost"
hold(lambda:op.close_write_gate(l));check(not db.gate[0][3]);check("revoke" not in db.ops)
db=DB();db.gate=[];db.keys=[];op=r.RetirementDB(db,l)
check(op.close_write_gate(l));check(op.revoke_exact_keys(l));check(op.verify_database_denial(l))
check("close" not in db.ops and "revoke" not in db.ops)
db=DB();op=r.RetirementDB(db,l)
check(op.emergency_revoke_exact_keys(l));check(all(k[5] for k in db.keys))
check(db.gate[0][3] and not op.verify_database_denial(l))
check("account-lock" not in db.ops and "close" not in db.ops)
check(op.close_write_gate(l));check(op.verify_database_denial(l))
db=DB();op=r.RetirementDB(db,l);db.keys[0]=("foreign",*db.keys[0][1:])
hold(lambda:op.emergency_revoke_exact_keys(l));check("revoke" not in db.ops)
print(f"BOUNDED_QA_RETIREMENT_DB_PASS; assertions={n}; mock_only=true; live_writes=false")
