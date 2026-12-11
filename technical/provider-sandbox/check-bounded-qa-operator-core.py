"""Synthetic fixture: no network, secret material, DB mutations, or credentials."""
import importlib.util,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location("core",Path(__file__).with_name("bounded-qa-operator-core.py"))
c=importlib.util.module_from_spec(spec);sys.modules[spec.name]=c;spec.loader.exec_module(c)
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
base=c.Head(2,0,"1"*64);now=1796950000000;lease=c.Lease.plan(a,s,base,now,900000,"a"*24)
check(lease.deadline-now==900000)
check(lease.issue_until==lease.deadline-30000)
check(lease.issue_allowed(now));check(lease.issue_allowed(lease.issue_until-1))
check(not lease.issue_allowed(lease.issue_until));check(not lease.issue_allowed(now-1))
check(lease.append_kid!=lease.transition_kid)
for duration in (0,59999,900001,True):hold(lambda:c.Lease.plan(a,s,base,now,duration,"a"*24))
hold(lambda:c.Lease.plan(a,a,base,now,900000,"a"*24))
hold(lambda:c.Lease.plan(a,s,c.Head(2,1,"1"*64),now,900000,"a"*24))
hold(lambda:c.Lease.plan(a,s,base,now,900000,"bad"))
batch="fixture-provider-qa-test";after=c.Head(5,0,"2"*64)
r={"status":"fixture-receipt-verified","batchId":batch,"revision":5,"digest":after.digest,"writeAuthorized":False,"releaseAdmission":False,
   "receipt":{"batchId":batch,"baseRevision":2,"baseDigest":base.digest,"finalRevision":5,"finalDigest":after.digest,"bundleDigest":"3"*64}}
def classify(obs=after,receipt=r,op="transition",count=2):return c.classify_outcome(op,batch,base,obs,receipt,count)
check(classify()=="COMMITTED_VERIFIED")
check(classify(base,None)=="UNCHANGED_NO_RETRY")
check(classify(after,None)=="HOLD_OUTCOME_UNKNOWN")
check(classify(c.Head(5,1,after.digest))=="HOLD_HISTORY_CHANGED")
check(classify(base)=="HOLD_HEAD_DIVERGED")
check(classify(receipt={**r,"releaseAdmission":True})=="HOLD_RECEIPT_MISMATCH")
check(classify(receipt={**r,"receipt":{**r["receipt"],"baseDigest":"0"*64}})=="HOLD_RECEIPT_MISMATCH")
check(classify(op="append",count=3)=="COMMITTED_VERIFIED")
check(classify(op="append",count=2)=="HOLD_RECEIPT_MISMATCH")
check(classify(receipt={**r,"revision":True})=="HOLD_RECEIPT_MISMATCH")
class Ops:
    def __init__(self,retained,fault=None):self.retained=retained;self.fault=fault;self.calls=[];self.removed=None
    def __getattr__(self,name):
        def run(*args):
            self.calls.append(name)
            if name=="remove_exact_owned_names":self.removed=args[0]
            if self.fault==name:return None
            if name=="reconcile_history_and_privacy":return self.retained
            return True
        return run
names=set(c.SIGNING_NAMES+c.CONTEXT_NAMES)
for retained in (False,True):
    ops=Ops(retained)
    check(c.retire(lease,names,ops)==("RETIRED_READ_ONLY" if retained else "RETIRED_DISABLED"))
    check(ops.calls[:4]==["close_write_gate","revoke_exact_keys","verify_database_denial","reconcile_history_and_privacy"])
    check(set(ops.removed)==(set(c.SIGNING_NAMES) if retained else names))
    check(ops.calls[-2:]==["logout_local","verify_final_state"])
    for step in ops.calls:
        fault=Ops(retained,step)
        hold(lambda:c.retire(lease,names,fault))
        check(fault.calls[-1]==("emergency_revoke_exact_keys" if step=="close_write_gate" else step))
        if step=="close_write_gate":check(fault.calls==["close_write_gate","emergency_revoke_exact_keys"])
hold(lambda:c.retire(lease,names|{"UNRELATED"},Ops(False)))
print(f"BOUNDED_QA_OPERATOR_CORE_PASS; assertions={n}; synthetic_only=true; active_signing=false")
