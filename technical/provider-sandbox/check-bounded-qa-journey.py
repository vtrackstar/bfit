"""Synthetic only, all provider callbacks mocked."""
import sys,importlib.util,copy
from pathlib import Path
root=Path(__file__).resolve().parent
def load(name,file):
    s=importlib.util.spec_from_file_location(name,root/file);m=importlib.util.module_from_spec(s);sys.modules[name]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
j=load("journey","bounded-qa-journey.py")
n=0
def check(v):
    global n
    assert v;n+=1
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";base=c.Head(2,0,"1"*64)
lease=c.Lease.plan(a,s,base,1796950000000,900000,"a"*24)
transition=("fixture-provider-transition",[{"id":"synthetic-one"}]);append=("fixture-provider-append",[{"id":"synthetic-two"}])
names=c.SIGNING_NAMES+c.CONTEXT_NAMES
class Ops:
    def __init__(self,fault=None):
        self.fault=fault;self.h=base;self.state=j.Consent("active",10,9,10,False);self.calls=[];self.writes=[];self.receipts={};self.gate=False;self.keys=False;self.mode="disabled";self.prefix={"anchors":[{"native":"anchor"}],"events":[{"native":"event"}]}
    def response(self,status):return {"status":status,"lifecycle":self.state.lifecycle,"identityRevision":self.state.identity_revision,"consentRevision":self.state.revision,"epoch":self.state.epoch,"enabled":self.state.enabled,"uploadAuthorized":False,"releaseAdmission":False}
    def inspect(self):return self.response("account-state")
    def control(self,op,before):
        self.calls.append(op);assert self.state==before
        if self.fault=="control-no-commit":raise OSError()
        self.state=before.expected(op)
        if self.fault=="control-lost":raise OSError()
        return self.response("control-applied")
    def head(self):return self.h
    def now(self):return lease.issue_until if self.fault=="expired" else lease.start+100
    def native_prefix(self):return self.prefix
    def prepare_disabled_lease(self,_):self.calls.append("prepare");self.keys=True;return True
    def open_scoped_write_gate(self,*_):self.calls.append("open");self.gate=True;self.mode="write";return True
    def write(self,v):
        assert self.gate and self.keys and self.state.enabled and self.mode=="write";self.writes.append(v["batchId"])
        if v["operation"]=="append":assert "transition-confirmed" in self.calls
        if self.fault=="write-no-commit":raise OSError()
        b=self.h;self.h=c.Head(b.revision+len(v["commands"])+(v["operation"]=="transition"),0,("2" if v["operation"]=="transition" else "3")*64)
        self.receipts[v["batchId"]]={"status":"fixture-receipt-verified","batchId":v["batchId"],"revision":self.h.revision,"digest":self.h.digest,"writeAuthorized":False,"releaseAdmission":False,"receipt":{"batchId":v["batchId"],"baseRevision":b.revision,"baseDigest":b.digest,"finalRevision":self.h.revision,"finalDigest":self.h.digest,"bundleDigest":"4"*64}}
        if self.fault=="write-lost":raise OSError()
        return self.receipts[v["batchId"]]
    def lookup(self,v):
        assert self.state.enabled
        if self.fault=="unknown-receipt":return j.HOLD
        return copy.deepcopy(self.receipts.get(v["intent"]["batchId"],j.HOLD))
    def confirm_transition(self,h):
        assert h==self.h and transition[0] in self.receipts
        self.calls.append("transition-confirmed")
        if self.fault=="transition-confirm":raise c.Hold("confirmation failed")
    def verify_negative_cases(self,*_):return self.fault!="negative"
    def close_write_gate(self,_):self.calls.append("close");self.gate=False;return True
    def revoke_exact_keys(self,_):self.calls.append("revoke");self.keys=False;return True
    def verify_database_denial(self,_):return not self.keys and not self.gate
    def switch_read_only(self,_):assert not self.keys and not self.gate;self.mode="read";return True
    def enter_read_only_review(self,lease):return self.switch_read_only(lease)
    def verify_restore_review(self,*_):assert self.state.enabled and self.mode=="read";return self.fault!="restore"
    def export(self):
        assert not self.state.enabled and self.mode=="read"
        return {"status":"training-export-reviewed","releaseAdmission":False,"export":{"format":"mixed-history-v1","scope":"training-history-only","head":{"revision":self.h.revision,"generation":0,"digest":self.h.digest},"anchors":self.prefix["anchors"],"events":([] if self.fault=="prefix" else self.prefix["events"])+[{"synthetic":True}],"receipts":self.receipts,"completeAccountExport":False,"restoreAuthorized":False,"releaseAdmission":False}}
    def verify_paused_write_denial(self,*_):return not self.state.enabled and not self.gate
    def reconcile_history_and_privacy(self,_):self.calls.append("reconcile");self.state=j.Consent("paused",99,99,99,False);return self.h!=base
    def disable_runtime(self,_):self.mode="disabled";return True
    def remove_exact_owned_names(self,names):assert not self.gate and not self.keys;self.removed=names;return True
    def verify_secret_absence(self,_):return True
    def logout_local(self,_):self.calls.append("logout");return True
    def verify_final_state(self,_,retained):return not self.state.enabled and not self.keys and not self.gate and self.mode==("read" if retained else "disabled")
for fault in (None,"control-lost","write-lost"):
    o=Ops(fault);check(j.run_journey(o,lease,names,transition,append)==("JOURNEY_VERIFIED","RETIRED_READ_ONLY"));check(o.writes==[transition[0],append[0]]);check(o.calls.index("close")<o.calls.index("pause"));check(o.calls.count("enable-sync")==1 and o.calls.count("pause")==1);check("logout" in o.calls)
for fault in ("control-no-commit","expired","write-no-commit","unknown-receipt","transition-confirm","negative","restore","prefix"):
    o=Ops(fault)
    try:j.run_journey(o,lease,names,transition,append)
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
    check(len(o.writes)==len(set(o.writes)));check(not o.keys and not o.gate and not o.state.enabled);check("logout" in o.calls);check(o.mode==("read" if o.h!=base else "disabled"))
print(f"BOUNDED_QA_JOURNEY_PASS; assertions={n}; synthetic_only=true; provider_calls=false")
