"""Offline assembly binding checks; no live credentials or requests."""
from bounded_qa_operator_core import Lease,Head,Hold
from bounded_qa_operator_session import OperatorSession
from bounded_qa_provider_readback import Readback,HOLD
from bounded_qa_runtime_probe import VERIFIED
from bounded_qa_mutation_transport import command_seal
from bounded_qa_operator_assembly import assemble,ProbeBinding
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";sid="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
l=Lease.plan(a,s,Head(2,0,"1"*64),1796950000000,900000,"a"*24)
class Session(OperatorSession):
    def __init__(self):super().__init__(object(),l,sid);self.ok=True
    def verify(self):return self.ok
    def scope_check(self,lease,op):return self.ok and lease==l and op=="write-append"
class Read(Readback):
    def __init__(self,session):super().__init__(session.db,None,a,s,"x.y.z");self.h=l.baseline;self.calls=[];self.result=(503,HOLD)
    def head(self):return self.h
    def now(self):return l.start
    def native_prefix(self):return {"anchors":[{}],"events":[{}]}
    def _post(self,url,payload,with_status=False):
        assert with_status is True;self.calls.append(payload);return self.result
def mk():
    session=Session();r=Read(session)
    plans={"transition":("fixture-provider-test-a",[{"id":"a"}]),"append":("fixture-provider-test-b",[{"id":"b"}])}
    seals={k:command_seal(p[1]) for k,p in plans.items()}
    return session,r,plans,seals
def build(session,r,plans,seals):return assemble(session,r,object(),plans,seals,sid,"3"*64,lambda _:False)
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except Hold:check(True)
    else:raise AssertionError("failed open")
s1,r,plans,seals=mk();o,p=build(s1,r,plans,seals)
check(o.db.session is s1 and o.readback is r and o.runtime.lease==l and o.mutation.lease==l)
check(o.owned_names is o.runtime.owned and not o.owned_names)
check(not r.calls and p==plans and p is not plans)
plans["transition"][1][0]["id"]="changed";check(p["transition"][1][0]["id"]=="a")
hold(lambda:build(s1,r,plans,seals))
b=o.runtime.probe;check(isinstance(b,ProbeBinding));check(b("disabled"));hold(lambda:b("qa-write"));check(len(r.calls)==1)
check(b.bind(l,"2"*64,"3"*64));hold(lambda:b.bind(l,"4"*64,"5"*64))
r.result=(200,VERIFIED);check(b.write_ready(l));check(r.calls[-1]["expected"]["appendCommitment"]=="2"*64)
s1.ok=False;hold(lambda:b("disabled"));s1.ok=True
r.h=Head(5,0,"4"*64);r.result=(409,HOLD)
check(o.negative(l,r.h));check(len(r.calls)==5);hold(lambda:o.negative(l,r.h));check(len(r.calls)==5)
s1,r,plans,seals=mk();o,p=build(s1,r,plans,seals);r.h=Head(5,0,"4"*64)
r.result=(200,VERIFIED);hold(lambda:o.negative(l,r.h));check(len(r.calls)==1)
s1,r,plans,seals=mk();s1.ok=False;hold(lambda:build(s1,r,plans,seals));check(not r.calls)
s1,r,plans,seals=mk();r.db=object();hold(lambda:build(s1,r,plans,seals))
s1,r,plans,seals=mk();r.h=Head(3,0,"4"*64);hold(lambda:build(s1,r,plans,seals))
print(f"BOUNDED_QA_ASSEMBLY_PASS; assertions={n}; mock_only=true; activation=false")
