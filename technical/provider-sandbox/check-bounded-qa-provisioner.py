"""Mock only: fixed synthetic bytes, no database or provider access."""
import importlib.util,sys
from pathlib import Path
root=Path(__file__).parent
def load(n,p):
    s=importlib.util.spec_from_file_location(n,root/p);m=importlib.util.module_from_spec(s);sys.modules[n]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
m=load("provisioner","bounded_qa_provisioner.py")
from bounded_qa_operator_session import OperatorSession
from bounded_qa_activation_db import ActivationDB
from bounded_qa_runtime_retirement import RuntimeRetirement,ALL,MODE
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";sid="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
l=c.Lease.plan(a,s,c.Head(2,0,"1"*64),1796950000000,900000,"a"*24)
class Rows:
    def __init__(self,v):self.v=v
    def fetchone(self):return self.v
class Session(OperatorSession):
    def __init__(self):super().__init__(None,l,sid)
    def verify(self):return True
class DB(ActivationDB):
    def __init__(self):
        super().__init__(Session(),lambda _:True);self.db=self;self.keys=[];self.calls=[];self.fault=None
    def _account_lock(self):pass
    def _state(self):return (1,False,1,1)
    def _rows(self):return [],self.keys[:]
    def _tx(self,write,fn):
        saved=self.keys[:]
        try:return fn()
        except Exception:self.keys=saved;raise
    def execute(self,q,args):
        assert q==m.GENERATE and len(args)==5 and all(not isinstance(v,bytes) for v in args)
        self.calls.append(args[0])
        self.keys.append((args[0],args[4],args[1],args[2],args[3],True))
        return Rows((bytes([1 if len(self.keys)==1 or self.fault=="duplicate" else 2])*32,))
class API:
    def __init__(self):self.v={};self.calls=[];self.fault=None
    def names(self):return set(self.v)
    def create(self,v):
        self.calls.append(tuple(sorted(v)));self.v.update(v)
        if self.fault=="stage" or (self.fault=="mode" and MODE in v):raise OSError()
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
def mk(fault=None):
    d=DB();api=API();probes=[];bindings=[]
    def probe(mode):
        probes.append(mode);return fault!=mode
    r=RuntimeRetirement(api,l,lambda:True,lambda _:True,probe);r.begin()
    def bind(lease,*h):
        assert lease==l and len(h)==2 and h[0]!=h[1] and all(c.digest(x) for x in h)
        bindings.append(h);return fault!="bind"
    o=m.Provisioner(d,r,lambda _:fault!="custody",bind)
    return d,api,r,o,probes,bindings
d,api,r,o,probes,bindings=mk();check(o(l,r.record_attempt));check(len(d.keys)==2 and all(k[5] for k in d.keys));check(set(api.v)==ALL and api.v[MODE]=="qa-write")
check(len(api.calls)==2 and MODE not in api.calls[0] and api.calls[1]==(MODE,))
check(probes==["disabled","qa-write"] and len(bindings)==1);check(r.owned==ALL)
hold(lambda:o(l,r.record_attempt));check(len(api.calls)==2)
for fault,count in (("custody",0),("bind",0),("disabled",1),("qa-write",2)):
    d,api,r,o,probes,bindings=mk(fault);hold(lambda:o(l,r.record_attempt));check(len(api.calls)==count);check(all(k[5] for k in d.keys))
for fault,count in (("stage",1),("mode",2)):
    d,api,r,o,probes,bindings=mk();api.fault=fault;hold(lambda:o(l,r.record_attempt));check(len(api.calls)==count);check(set(api.v)<=r.owned);check(all(k[5] for k in d.keys))
d,api,r,o,probes,bindings=mk();d.fault="duplicate";hold(lambda:o(l,r.record_attempt));check(not d.keys and not api.calls)
d,api,r,o,probes,bindings=mk();hold(lambda:o(l,lambda _:None));check(not d.calls)
print(f"BOUNDED_QA_PROVISIONER_PASS; assertions={n}; mock_only=true; activation=false")
