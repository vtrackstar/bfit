"""Single-lease adapter assembly. No credential prompt, live entrypoint or
automatic network access. Attended custody and deployment evidence are still
required; constructing an operator does not grant authority.
"""
import copy
from bounded_qa_operator_core import Lease,Head,require,BATCH,digest
from bounded_qa_operator_session import OperatorSession
from bounded_qa_provider_readback import Readback,EDGE,HOLD
from bounded_qa_runtime_probe import RuntimeProbe
from bounded_qa_activation_db import ActivationDB
from bounded_qa_runtime_retirement import RuntimeRetirement
from bounded_qa_mutation_transport import MutationTransport,command_seal
from bounded_qa_provisioner import Provisioner
from bounded_qa_finalization import Finalization
from bounded_qa_recovery_transport import RecoveryTransport
from bounded_qa_composed_operator import ComposedOperator

class ProbeBinding:
    def __init__(self,readback,session):
        self.readback=readback;self.session=session;self.bound=None
    def bind(self,lease,append,transition):
        require(lease==self.session.lease and self.session.verify() is True and self.bound is None,"one commitment binding")
        self.bound=RuntimeProbe(self.readback,lease,append,transition,self.session.verify)
        return True
    def __call__(self,mode):
        require(self.session.verify() is True,"exclusive session")
        if self.bound is not None:return self.bound(mode)
        require(mode=="disabled","commitments not bound")
        code,v=self.readback._post(EDGE,{"operation":"qa-runtime-status","expected":{"account":self.session.lease.account,"mode":"disabled"}},with_status=True)
        return code==503 and v==HOLD
    def write_ready(self,lease):
        require(self.bound is not None and lease==self.session.lease,"commitments not bound")
        return self.bound.write_ready(lease)

class NegativeChecks:
    def __init__(self,readback,session):
        self.readback=readback;self.session=session;self.attempted=False
    def __call__(self,lease,head):
        require(lease==self.session.lease and not self.attempted and isinstance(head,Head) and head.revision>lease.baseline.revision,"negative scope")
        require(self.session.scope_check(lease,"write-append") is True and self.readback.head()==head,"negative precondition")
        self.attempted=True
        # Invalid commands ensure these smoke requests cannot produce a workout
        # even if an unrelated validation regresses. Not valid-write denial proof.
        base={"operation":"append","batchId":"fixture-provider-negative-smoke","baseRevision":head.revision,"baseDigest":head.digest,"commands":[],"explicit":True}
        for patch in ({"explicit":False},{"operation":"transition"},{"baseRevision":lease.baseline.revision,"baseDigest":lease.baseline.digest}):
            code,v=self.readback._post(EDGE,{**base,**patch},with_status=True)
            require(code==409 and v==HOLD and self.readback.head()==head,"negative smoke")
        return True

def assemble(session,readback,api,plans,approved_seals,device,observation,custody_check,journal=None):
    require(isinstance(session,OperatorSession) and isinstance(readback,Readback),"adapter types")
    l=session.lease
    require(isinstance(l,Lease) and readback.db is session.db and (readback.account,readback.subject)==(l.account,l.subject),"shared lease")
    require(callable(custody_check) and session.verify() is True,"attended custody callback and lock required")
    require(isinstance(plans,dict) and isinstance(approved_seals,dict) and set(plans)==set(approved_seals)=={"transition","append"},"approved plans")
    plans=copy.deepcopy(plans)
    sealed={}
    for op,p in plans.items():
        require(isinstance(p,tuple) and len(p)==2 and isinstance(p[0],str) and BATCH.fullmatch(p[0]),"plan shape")
        seal=command_seal(p[1])
        require(digest(approved_seals[op]) and approved_seals[op]==seal,"approved command seal mismatch")
        sealed[op]=(p[0],seal)
    require(plans["transition"][0]!=plans["append"][0],"distinct batches")
    require(readback.head()==l.baseline,"baseline drift")
    baseline=readback.native_prefix()
    binding=ProbeBinding(readback,session)
    db=ActivationDB(session,binding.write_ready)
    runtime=RuntimeRetirement(api,l,session.verify,db.verify_database_denial,binding,journal=journal)
    mutation=MutationTransport(readback,l,sealed,session.scope_check)
    final=Finalization(db,readback,mutation,runtime,baseline)
    recovery=RecoveryTransport(readback,l,device,observation,final.review_scope,final.denial_scope)
    provision=Provisioner(db,runtime,custody_check,binding.bind)
    operator=ComposedOperator(session,db,readback,mutation,runtime,recovery,provision,final.review_scope,NegativeChecks(readback,session),final.reconcile,final.logout,final.final_audit)
    return operator,plans

def run_attended(session,readback,api,device,observation,custody_check,journal_path,*,confirmed=False):
    """Single-attempt execution boundary for an independently reviewed local caller.

    No credential acquisition or live CLI is exposed. The caller must establish
    actual custody, exact runtime qualification, a fresh disposable session and
    private local journal directory; this function does not certify those facts.
    Once acquisition starts it owns session closure. On any ambiguity leave the
    nonsecret journal unfinished; never replay, delete evidence, or infer cleanup.
    """
    import os,stat
    from pathlib import Path
    from bounded_qa_attended_plan import load_plan
    from bounded_qa_recovery_journal import RecoveryJournal
    from bounded_qa_journey import run_journey
    require(confirmed is True and callable(custody_check),"attended review required")
    require(isinstance(session,OperatorSession) and not session.closed and session.pid is None,"fresh exclusive session")
    require(isinstance(readback,Readback) and readback.db is session.db and
            (readback.account,readback.subject)==(session.lease.account,session.lease.subject),"one QA scope")
    p=Path(journal_path).absolute()
    root=p.parent
    require(root.is_dir() and root.resolve()==root and not p.exists() and not p.is_symlink(),"new journal in private directory")
    if os.name!="nt":
        require(stat.S_IMODE(root.stat().st_mode)&0o077==0,"private journal directory")
    # On Windows the attended caller must independently verify ACLs; ordinary
    # POSIX mode bits are not evidence of private NTFS permissions.
    plans,seals=load_plan()
    journal=RecoveryJournal(p,session.lease)
    result=None
    try:
        require(session.acquire() is True,"exclusive session")
        require(custody_check(session.lease) is True,"custody not qualified")
        operator,verified=assemble(session,readback,api,plans,seals,device,observation,custody_check,journal)
        result=run_journey(operator,session.lease,operator.owned_names,verified["transition"],verified["append"])
        require(result in (("JOURNEY_VERIFIED","RETIRED_READ_ONLY"),("JOURNEY_VERIFIED","RETIRED_DISABLED")),"journey result")
    finally:
        session.close()
    require(session.closed and journal.started,"final session and journal proof")
    journal.finish(result[1])
    return result
