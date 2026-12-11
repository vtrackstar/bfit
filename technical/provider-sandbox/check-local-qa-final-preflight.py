"""Synthetic tests of local nonsecret-only preflight. No network or credentials."""
import importlib.util
from pathlib import Path
p=Path(__file__).with_name("local-qa-final-preflight.py")
spec=importlib.util.spec_from_file_location("preflight",p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Rows:
    def __init__(self,v):self.v=v
    def fetchone(self):return self.v
class DB:
    def __init__(self):self.mode=None;self.lock=False;self.pid=42;self.rows=0;self.fault=None;self.calls=[]
    def rollback(self):self.mode=None;self.rows=0
    def execute(self,q,args=()):
        self.calls.append(q)
        if q.startswith("SET TRANSACTION"):
            self.mode=q.split()[-1];return Rows(None)
        assert self.mode is not None
        if q.startswith("SELECT pg_backend_pid(),pg_try"):self.lock=self.fault!="occupied";return Rows((self.pid,self.lock))
        if q==m.CHECK_LOCK:return Rows((self.pid,self.lock))
        if q.startswith("SELECT pg_advisory_unlock"):
            assert self.lock;self.lock=False;return Rows((True,))
        if q.startswith("DO $$"):assert self.mode=="WRITE";return Rows(None)
        if q==m.GENERATE:
            assert self.mode=="WRITE" and len(args)==1
            self.rows=1
            if self.fault=="generate":raise OSError()
            return Rows((b"x"*32,))
        if q.startswith("SELECT count(*)"):
            return Rows((0 if self.fault=="expired" else self.rows,))
        raise AssertionError(q)
class API:
    def __init__(self):self.nameset=set()
    def names(self):return self.nameset
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except (m.Hold,OSError):check(True)
    else:raise AssertionError("failed open")
def preflight(db):assert db.mode=="ONLY" and db.rows==0
d=DB();a=API();suffix="a"*24
control,result=m.rehearsal(d,a,preflight,suffix)
check(control=="BFIT_LOG_CONTROL_"+suffix);check(result=="78"*32);check(not d.lock and d.rows==0);check(sum(q==m.GENERATE for q in d.calls)==1)
for fault in ("occupied","generate","expired"):
    d=DB();d.fault=fault;hold(lambda:m.rehearsal(d,a,preflight,suffix));check(not d.lock and d.rows==0)
d=DB();a.nameset={"BFIT_MIXED_QA_MODE"};hold(lambda:m.rehearsal(d,a,preflight,suffix));check(not d.lock and m.GENERATE not in d.calls)
print(f"LOCAL_QA_FINAL_PREFLIGHT_PASS; assertions={n}; mock_only=true; activation=false")
