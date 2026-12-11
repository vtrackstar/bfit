"""Offline orchestration contract for the single admitted fictional QA account.
No provider adapter or CLI. Never import credentials here.
"""
import copy
from dataclasses import dataclass
from bounded_qa_operator_core import Head, Lease, Hold, require, integer, digest, BATCH, classify_outcome, retire

HOLD={"status":"review-required","releaseAdmission":False}
@dataclass(frozen=True)
class Consent:
    lifecycle:str
    identity_revision:int
    revision:int
    epoch:int
    enabled:bool
    @classmethod
    def parse(cls,v,status):
        require(isinstance(v,dict) and set(v)=={"status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"},"control shape")
        require(v["status"]==status and v["lifecycle"] in ("active","paused") and all(integer(v[k]) for k in ("identityRevision","consentRevision","epoch")) and type(v["enabled"]) is bool and v["uploadAuthorized"] is False and v["releaseAdmission"] is False,"control scope")
        require(v["lifecycle"]!="paused" or not v["enabled"],"paused consent")
        return cls(v["lifecycle"],v["identityRevision"],v["consentRevision"],v["epoch"],v["enabled"])
    def expected(self,operation):
        require(operation in ("enable-sync","pause"),"control operation")
        require(self.lifecycle=="active" and (operation!="enable-sync" or not self.enabled),"control precondition")
        require(all(integer(x+1) for x in (self.identity_revision,self.revision,self.epoch)),"revision ceiling")
        return Consent("paused" if operation=="pause" else "active",self.identity_revision+1,self.revision+1,self.epoch+1,operation=="enable-sync")

def control_once(ops,before,operation):
    """An uncertain control is reconciled by inspect, never sent twice."""
    want=before.expected(operation)
    observed=None
    try:observed=ops.control(operation,before)
    except Exception:pass
    after=Consent.parse(ops.inspect(),"account-state")
    require(after==want,"control not confirmed; no retry")
    if observed is not None:
        require(Consent.parse(observed,"control-applied")==want,"control response mismatch")
    return after

def one_batch(ops,lease,operation,batch,base,commands):
    """Submit once; recover via exact original intent and authoritative head."""
    require(isinstance(batch,str) and BATCH.fullmatch(batch) and isinstance(commands,list) and 1<=len(commands)<=100,"batch")
    require(lease.issue_allowed(ops.now()),"write window closed")
    require(ops.head()==base,"stale base")
    intent={"batchId":batch,"baseRevision":base.revision,"baseDigest":base.digest,"commands":copy.deepcopy(commands)}
    sent=copy.deepcopy(intent)
    try:ops.write({"operation":operation,**sent,"explicit":True})
    except Exception:pass
    receipt=ops.lookup({"operation":"transition-intent" if operation=="transition" else "append-intent","intent":copy.deepcopy(intent)})
    if receipt==HOLD:receipt=None
    after=ops.head()
    outcome=classify_outcome(operation,batch,base,after,receipt,len(commands))
    require(outcome=="COMMITTED_VERIFIED",outcome)
    # A receipt-only repeat is allowed, but no second write submission.
    again=ops.lookup({"operation":"transition-intent" if operation=="transition" else "append-intent","intent":copy.deepcopy(intent)})
    require(again==receipt and ops.head()==after,"receipt repeat changed head")
    return after

def verify_export(v,head,baseline):
    require(isinstance(v,dict) and set(v)=={"status","export","releaseAdmission"} and v["status"]=="training-export-reviewed" and v["releaseAdmission"] is False,"export status")
    e=v["export"]
    require(isinstance(e,dict) and set(e)=={"format","scope","head","anchors","events","receipts","completeAccountExport","restoreAuthorized","releaseAdmission"},"export shape")
    require(e["format"]=="mixed-history-v1" and e["scope"]=="training-history-only" and all(e[k] is False for k in ("completeAccountExport","restoreAuthorized","releaseAdmission")),"export scope")
    require(e["head"]=={"revision":head.revision,"generation":head.generation,"digest":head.digest},"export head")
    require(isinstance(baseline,dict) and set(baseline)=={"anchors","events"} and isinstance(e["events"],list) and isinstance(e["anchors"],list) and isinstance(e["receipts"],dict),"export baseline")
    require(e["anchors"]==baseline["anchors"] and e["events"][:len(baseline["events"])]==baseline["events"],"native prefix changed")
    return e

def run_journey(ops,lease,owned_names,transition,append):
    """Callbacks must provide authoritative readback and exact scope.
    No live transport is implemented; this is the qualification order.
    """
    require(isinstance(lease,Lease),"lease")
    require(transition[0]!=append[0],"distinct intents")
    initial=Consent.parse(ops.inspect(),"account-state")
    require(initial.lifecycle=="active" and not initial.enabled and ops.head()==lease.baseline,"initial dormant consent")
    baseline=copy.deepcopy(ops.native_prefix())
    # Retirement always attempted once preparation begins, including ambiguity.
    try:
        require(ops.prepare_disabled_lease(lease) is True,"prepare unconfirmed")
        current=control_once(ops,initial,"enable-sync")
        require(ops.open_scoped_write_gate(lease,current) is True,"admission unconfirmed")
        h=one_batch(ops,lease,"transition",transition[0],lease.baseline,transition[1])
        ops.confirm_transition(h)
        h=one_batch(ops,lease,"append",append[0],h,append[1])
        # Explicit scoped denial tests use deliberately invalid requests.
        require(ops.verify_negative_cases(lease,h) is True and ops.head()==h,"negative cases")
        # Close and revoke before privacy checks; restore review requires active consent.
        require(ops.close_write_gate(lease) is True and ops.revoke_exact_keys(lease) is True and ops.verify_database_denial(lease) is True,"write shutdown")
        require(ops.enter_read_only_review(lease) is True,"read-only restore-review runtime")
        require(ops.verify_restore_review(lease,h) is True and ops.head()==h,"restore review changed head")
        require(ops.switch_read_only(lease) is True,"restore review retired")
        control_once(ops,current,"pause")
        verify_export(ops.export(),h,baseline)
        require(ops.verify_paused_write_denial(lease,h) is True and ops.head()==h,"paused write denial")
        result="JOURNEY_VERIFIED"
    finally:
        # Retire callbacks are required to be idempotent for already-closed gates,
        # revoked keys and read-only runtime; no write retry is permitted.
        retired=retire(lease,owned_names,ops)
    return result,retired
