"""Pure launch-QA plan and retirement contracts. No network, credentials or live CLI.
A separate reviewed operator must implement the callbacks. Do not use this
module as authorization to enable signing, commit consent or change records.
"""
from dataclasses import dataclass
import re

MAX_WINDOW=900_000
TICKET_MAX=30_000
PREFIX="BFIT_MIXED_QA_"
SIGNING_NAMES=tuple(PREFIX+n for n in ("APPEND_KID","TRANSITION_KID","APPEND_KEY_HEX","TRANSITION_KEY_HEX","WRITE_FROM_MS","WRITE_UNTIL_MS"))
CONTEXT_NAMES=tuple(PREFIX+n for n in ("MODE","PUBLISHABLE_KEY","ACCOUNT","SUBJECT","PRIVACY_REVIEW"))
HEX=re.compile(r"[a-f0-9]{64}\Z")
UUID=re.compile(r"[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\Z")
BATCH=re.compile(r"fixture-provider-[a-z0-9-]{1,63}\Z")
class Hold(Exception):pass
def require(ok,reason):
    if not ok:raise Hold(reason)
def integer(x):return type(x) is int and 0<=x<=9_007_199_254_740_991
def digest(x):return isinstance(x,str) and HEX.fullmatch(x) is not None
@dataclass(frozen=True)
class Head:
    revision:int
    generation:int
    digest:str
    def __post_init__(self):
        require(integer(self.revision) and integer(self.generation) and digest(self.digest),"head shape")
@dataclass(frozen=True)
class Lease:
    account:str
    subject:str
    baseline:Head
    start:int
    deadline:int
    issue_until:int
    append_kid:str
    transition_kid:str
    @classmethod
    def plan(cls,account,subject,baseline,now,duration_ms,suffix):
        require(isinstance(account,str) and UUID.fullmatch(account) and isinstance(subject,str) and UUID.fullmatch(subject) and account!=subject,"fixed QA identity")
        require(isinstance(baseline,Head) and baseline.generation==0,"native baseline")
        require(integer(now) and integer(duration_ms) and 2*TICKET_MAX<=duration_ms<=MAX_WINDOW and integer(now+duration_ms),"window")
        require(isinstance(suffix,str) and re.fullmatch(r"[a-f0-9]{24}",suffix),"unique lease ID")
        # Conservative issuance cutoff: any ticket issued strictly before this
        # time expires no later than deadline. SQL verification uses deadline
        # as verify_until, not deadline + grace.
        return cls(account,subject,baseline,now,now+duration_ms,now+duration_ms-TICKET_MAX,
                   "fixture-qa-"+suffix+"-a","fixture-qa-"+suffix+"-t")
    def issue_allowed(self,now):
        return integer(now) and self.start<=now<self.issue_until
    def metadata(self):
        return {"write_from_ms":self.start,"runtime_write_until_ms":self.issue_until,
                "db_issue_until_ms":self.issue_until,"db_verify_until_ms":self.deadline,
                "append_kid":self.append_kid,"transition_kid":self.transition_kid}

def classify_outcome(operation,batch,base,observed,receipt,expected_commands):
    """Reconcile only after authoritative read, never resend a write.
    receipt must come from verified original-intent lookup, not HTTP success alone.
    """
    require(operation in ("transition","append") and isinstance(batch,str) and BATCH.fullmatch(batch),"intent shape")
    require(isinstance(base,Head) and isinstance(observed,Head) and integer(expected_commands) and 1<=expected_commands<=100,"baseline")
    if observed.generation!=base.generation:return "HOLD_HISTORY_CHANGED"
    if receipt is None:
        return "UNCHANGED_NO_RETRY" if observed==base else "HOLD_OUTCOME_UNKNOWN"
    keys={"status","batchId","revision","digest","writeAuthorized","releaseAdmission","receipt"}
    if not isinstance(receipt,dict) or set(receipt)!=keys:return "HOLD_RECEIPT_MISMATCH"
    r=receipt["receipt"]
    final=base.revision+expected_commands+(operation=="transition")
    if (receipt["status"]!="fixture-receipt-verified" or receipt["batchId"]!=batch or
        not integer(receipt["revision"]) or receipt["revision"]!=final or not digest(receipt["digest"]) or
        receipt["writeAuthorized"] is not False or receipt["releaseAdmission"] is not False or
        not isinstance(r,dict) or set(r)!={"batchId","baseRevision","baseDigest","finalRevision","finalDigest","bundleDigest"} or
        r["batchId"]!=batch or not integer(r["baseRevision"]) or r["baseRevision"]!=base.revision or r["baseDigest"]!=base.digest or
        not integer(r["finalRevision"]) or r["finalRevision"]!=final or r["finalDigest"]!=receipt["digest"] or not digest(r["bundleDigest"])):
        return "HOLD_RECEIPT_MISMATCH"
    return "COMMITTED_VERIFIED" if observed.revision==final and observed.digest==receipt["digest"] else "HOLD_HEAD_DIVERGED"

def retire(lease,owned_names,ops):
    """Fail-closed retirement orchestration. No blind deletes, reverse or retry.
    ops callbacks MUST be bound to the independently verified disposable
    identity and exact lease; callbacks may be real only after separate review.
    A confirmed database shutdown is mandatory before secret removal.
    Keep read/export configuration only when authoritative history requires it.
    """
    require(isinstance(lease,Lease),"lease")
    names=set(owned_names)
    require(names<=set(SIGNING_NAMES+CONTEXT_NAMES),"unexpected secret names")
    # All callbacks return exact bool; exceptions abort. Never silently proceed.
    try:
        require(ops.close_write_gate(lease) is True,"close write gate unconfirmed")
    except (Exception,KeyboardInterrupt):
        # A gate failure must not prevent an independent exact-key emergency
        # revocation attempt. Still HOLD; do not remove secrets or claim cleanup.
        try:ops.emergency_revoke_exact_keys(lease)
        except (Exception,KeyboardInterrupt):pass
        raise Hold("gate closure unconfirmed; emergency revocation attempted; retain recovery evidence") from None
    require(ops.revoke_exact_keys(lease) is True,"key revocation unconfirmed")
    require(ops.verify_database_denial(lease) is True,"DB write denial unconfirmed")
    # This callback checks committed history even after an ambiguous response,
    # and either keeps explicit recovery access or proves it is unnecessary.
    retained=ops.reconcile_history_and_privacy(lease)
    require(type(retained) is bool,"history reconciliation unconfirmed")
    if retained:
        require(ops.switch_read_only(lease) is True,"read-only runtime unconfirmed")
        remove=names&set(SIGNING_NAMES)
    else:
        require(ops.disable_runtime(lease) is True,"runtime disabled unconfirmed")
        remove=names
    require(ops.remove_exact_owned_names(tuple(sorted(remove))) is True,"secret cleanup unconfirmed")
    require(ops.verify_secret_absence(tuple(sorted(remove))) is True,"secret residue")
    require(ops.logout_local(lease) is True,"local logout unconfirmed")
    require(ops.verify_final_state(lease,retained) is True,"final state unconfirmed")
    return "RETIRED_READ_ONLY" if retained else "RETIRED_DISABLED"
