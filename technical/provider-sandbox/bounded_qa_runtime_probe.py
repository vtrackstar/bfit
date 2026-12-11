"""Local fixed-scope runtime proof adapter. No secret material or signing.
Requires separately reviewed deployment of qa-runtime-status before live use.
"""
from bounded_qa_operator_core import Lease,require,digest
from bounded_qa_provider_readback import Readback,EDGE,HOLD
VERIFIED={"status":"qa-runtime-verified","releaseAdmission":False,"trainingWrites":False}
class RuntimeProbe:
    def __init__(self,readback,lease,append_commitment,transition_commitment,session_check):
        require(isinstance(readback,Readback) and isinstance(lease,Lease) and (readback.account,readback.subject)==(lease.account,lease.subject),"probe scope")
        require(digest(append_commitment) and digest(transition_commitment) and append_commitment!=transition_commitment and callable(session_check),"commitment scope")
        self.readback=readback;self.lease=lease;self.session_check=session_check
        self._expected={"account":lease.account,"mode":"qa-write","privacyReview":False,"appendKid":lease.append_kid,"transitionKid":lease.transition_kid,"writeFromMs":lease.start,"writeUntilMs":lease.issue_until,"appendCommitment":append_commitment,"transitionCommitment":transition_commitment}
    def __call__(self,mode):
        require(mode in ("disabled","read-only","read-only-review","qa-write") and self.session_check() is True,"probe session or mode")
        expected=dict(self._expected) if mode=="qa-write" else {"account":self.lease.account,"mode":mode}
        code,value=self.readback._post(EDGE,{"operation":"qa-runtime-status","expected":expected},with_status=True)
        # Only 503 proves disabled; a 409 is indistinguishable from mismatch,
        # invalid session or a live runtime denying this request.
        return (code==503 and value==HOLD) if mode=="disabled" else (code==200 and value==VERIFIED)
    def write_ready(self,lease):
        require(lease==self.lease and lease.issue_allowed(self.readback.now()),"probe lease")
        return self("qa-write")
