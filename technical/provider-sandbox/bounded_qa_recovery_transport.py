"""Fixed fictional recovery review transport. No local restore/apply or CLI.
Caller must prove the exclusive operator lock and closed write authority.
No automatic retry of preview or confirmation after ambiguous responses.
"""
import hashlib
from bounded_qa_operator_core import Lease,Head,require,digest,UUID
from bounded_qa_provider_readback import Readback,EDGE,HOLD,LIMIT
COMMON={"status","revision","digest","historyVerified","destinationVerified","restoreAuthorized","releaseAdmission"}
class RecoveryTransport:
    def __init__(self,readback,lease,device,observation,review_scope,denial_scope):
        require(isinstance(readback,Readback) and isinstance(lease,Lease) and (readback.account,readback.subject)==(lease.account,lease.subject),"recovery scope")
        require(isinstance(device,str) and UUID.fullmatch(device) and device not in (lease.account,lease.subject) and digest(observation),"fictional destination")
        require(callable(review_scope) and callable(denial_scope),"authority checks")
        self.readback=readback;self.lease=lease;self.device=device;self.observation=observation
        self.review_scope=review_scope;self.denial_scope=denial_scope;self.attempted=False
    def _request(self,head,operation,handle=None):
        return {"operation":"restore-review","review":{"operation":operation,"revision":head.revision,"digest":head.digest,"device":self.device,"observationDigest":self.observation,"handle":handle,"explicit":operation!="preview"}}
    def _common(self,v,h,status,extra):
        require(isinstance(v,dict) and set(v)==COMMON|set(extra),"review response shape")
        require(v["status"]==status and type(v["revision"]) is int and v["revision"]==h.revision and v["digest"]==h.digest and v["historyVerified"] is True and all(v[k] is False for k in ("destinationVerified","restoreAuthorized","releaseAdmission")),"review proof")
    def verify_restore_review(self,lease,head):
        require(lease==self.lease and not self.attempted and isinstance(head,Head) and head.generation==lease.baseline.generation and head.revision>lease.baseline.revision,"review intent")
        require(self.review_scope(lease) is True and self.readback.head()==head,"review precondition")
        self.attempted=True
        code,v=self.readback._post(EDGE,self._request(head,"preview"),with_status=True)
        require(code==200,"preview denied")
        self._common(v,head,"restore-preview",{"reviewDigest","expiresInSeconds"})
        require(digest(v["reviewDigest"]) and type(v["expiresInSeconds"]) is int and v["expiresInSeconds"]==120,"review handle")
        handle=v["reviewDigest"]
        require(self.review_scope(lease) is True and self.readback.head()==head,"review scope changed")
        request=self._request(head,"confirm",handle)
        code,v=self.readback._post(EDGE,request,with_status=True)
        require(code==200,"confirmation denied")
        self._common(v,head,"restore-copy-reviewed",{"localRecordsChanged","applyAuthorized","trainingAuthorized","record"})
        require(all(v[k] is False for k in ("localRecordsChanged","applyAuthorized","trainingAuthorized")),"no apply authority")
        record=v["record"]
        require(isinstance(record,dict) and set(record)=={"revision","digest","payload"} and type(record["revision"]) is int and record["revision"]==head.revision and record["digest"]==head.digest and isinstance(record["payload"],str),"copy shape")
        raw=record["payload"].encode("utf-8")
        require(len(raw)<=LIMIT and hashlib.sha256(raw).hexdigest()==head.digest,"copy digest")
        require(self.review_scope(lease) is True and self.readback.head()==head,"history changed")
        # Explicitly test one-use handle denial, not a retry on an unknown result.
        code,v=self.readback._post(EDGE,request,with_status=True)
        require(code==409 and v==HOLD and self.readback.head()==head,"used handle denial")
        return True
    def verify_paused_write_denial(self,lease,head):
        require(lease==self.lease and isinstance(head,Head) and self.denial_scope(lease) is True and self.readback.head()==head,"retired authority")
        # Invalid command array cannot be committed, even if runtime mode drifts.
        # This is a route denial smoke, not a proof of a valid-write rejection.
        payload={"operation":"append","batchId":"fixture-provider-retired-denial","baseRevision":head.revision,"baseDigest":head.digest,"commands":[],"explicit":True}
        code,v=self.readback._post(EDGE,payload,with_status=True)
        return code==409 and v==HOLD and self.readback.head()==head
