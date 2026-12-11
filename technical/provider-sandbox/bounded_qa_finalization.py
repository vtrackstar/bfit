"""Local finalization callbacks, fixed fictional QA lease only. No CLI.
Retain history and revoked key metadata; never erase workout data or retry
an ambiguous control/logout. All calls require the exclusive operator session.
"""
import copy
from urllib.request import Request
from bounded_qa_operator_core import Lease,Head,Hold,require,SIGNING_NAMES,CONTEXT_NAMES
from bounded_qa_provider_readback import BASE,PUBLIC,Readback
from bounded_qa_activation_db import ActivationDB,STATE
from bounded_qa_operator_session import ACTIVE
from bounded_qa_runtime_retirement import RuntimeRetirement
from bounded_qa_mutation_transport import MutationTransport
from bounded_qa_journey import Consent,control_once,verify_export
LOGOUT=BASE+"/auth/v1/logout?scope=local"
SESSION_COUNT="""SELECT count(*) FROM auth.sessions s JOIN bfit_account.qa_native_subject q ON q.subject=s.user_id
 WHERE s.not_after IS NULL OR s.not_after>clock_timestamp()"""
MIXED_COUNT="""SELECT count(*) FROM bfit_training_candidate.event WHERE account_id=%s::uuid AND body->>'format'='mixed-history-v1'"""

class Finalization:
    def __init__(self,db,readback,mutation,runtime,baseline):
        require(isinstance(db,ActivationDB) and isinstance(readback,Readback) and isinstance(mutation,MutationTransport) and isinstance(runtime,RuntimeRetirement),"adapter types")
        l=db.lease
        require(readback.db is db.db and mutation.readback is readback and runtime.lease==mutation.lease==l and (readback.account,readback.subject)==(l.account,l.subject),"fixed operator scope")
        require(isinstance(baseline,dict) and set(baseline)=={"anchors","events"} and len(baseline["anchors"])==len(baseline["events"])==1,"native baseline")
        self.db=db;self.readback=readback;self.mutation=mutation;self.runtime=runtime;self.lease=l
        self.baseline=copy.deepcopy(baseline);self.retained=None;self.final_head=None;self.logout_attempted=False
    def _scope(self,lease):
        require(lease==self.lease and self.db.session.verify() is True,"exclusive lease")
    def _snapshot(self):
        l=self.lease
        def read():
            rows=self.db.db.execute(STATE,(l.account,l.subject)).fetchall()
            require(len(rows)==1 and len(rows[0])==8,"QA state")
            life,ir,enabled,cr,epoch,rev,gen,digest=rows[0]
            v={"status":"account-state","lifecycle":life,"identityRevision":ir,"consentRevision":cr,"epoch":epoch,"enabled":enabled,"uploadAuthorized":False,"releaseAdmission":False}
            state=Consent.parse(v,"account-state")
            gate,keys=self.db._rows()
            mixed=self.db.db.execute(MIXED_COUNT,(l.account,)).fetchone()[0]
            sessions=self.db.db.execute(SESSION_COUNT).fetchone()[0]
            active=self.db.db.execute(ACTIVE,(self.db.session.auth_session,l.subject)).fetchone()[0]
            return state,Head(rev,gen,digest),gate,keys,mixed,sessions,active
        return self.db._tx(False,read)
    def review_scope(self,lease):
        self._scope(lease)
        state,head,gate,keys,mixed,sessions,active=self._snapshot()
        return state.lifecycle=="active" and state.enabled and head.generation==lease.baseline.generation and head.revision>lease.baseline.revision and mixed>0 and gate==[(lease.account,lease.subject,True,False,True)] and len(keys)==2 and all(k[5] for k in keys) and sessions==active==1
    def denial_scope(self,lease):
        self._scope(lease)
        state,head,gate,keys,mixed,sessions,active=self._snapshot()
        return state.lifecycle=="paused" and not state.enabled and not any(g[3] or g[4] for g in gate) and all(k[5] for k in keys)
    def inspect(self):return self.readback.inspect()
    def control(self,operation,before):return self.mutation.control(operation,before)
    def reconcile(self,lease):
        self._scope(lease)
        require(self.db.verify_database_denial(lease) is True,"DB denial")
        state,head,gate,keys,mixed,_,active=self._snapshot()
        require(head.generation==lease.baseline.generation and head.revision>=lease.baseline.revision,"history changed outside lease")
        retained=head!=lease.baseline
        require((retained and mixed==head.revision-lease.baseline.revision and head.revision>lease.baseline.revision) or (not retained and mixed==0),"mixed history accounting")
        # Close restore review even if earlier confirmation was ambiguous.
        if gate and gate[0][4]:require(self.db.set_restore_review(lease,False) is True,"restore gate closure")
        if state.enabled:
            require(active==1 and state.lifecycle=="active","cannot reconcile consent")
            require(Consent.parse(self.inspect(),"account-state")==state,"consent changed")
            control_once(self,state,"pause")
        after,h,gate,keys,mixed2,_,_=self._snapshot()
        require(not after.enabled and h==head and mixed2==mixed and not any(g[3] or g[4] for g in gate) and all(k[5] for k in keys),"retirement state drift")
        if retained:require(after.lifecycle=="paused" and gate==[(lease.account,lease.subject,True,False,False)],"preserve recovery read gate")
        self.retained=retained;self.final_head=head
        return retained
    def logout(self,lease):
        self._scope(lease)
        require(self.final_head is not None and type(self.retained) is bool and not self.logout_attempted,"logout state")
        require(self.db.verify_database_denial(lease) is True,"DB denial")
        require(self.runtime.verify_secret_absence(SIGNING_NAMES if self.retained else self.runtime.owned) is True,"secret residue")
        if self.retained:
            verify_export(self.readback.export(),self.final_head,self.baseline)
        else:
            require(self.readback.native_prefix()==self.baseline,"native prefix changed")
        require(self.readback.head()==self.final_head,"head drift")
        # No response body/credential printing. HTTP ambiguity is a HOLD;
        # independent session absence still needed before final success.
        self.logout_attempted=True
        req=Request(LOGOUT,method="POST",headers={"apikey":PUBLIC,"Authorization":"Bearer "+self.readback._token,"Accept":"application/json"})
        try:
            with self.readback.opener.open(req,timeout=12) as r:
                require(r.geturl()==LOGOUT and r.status in (200,204),"logout response")
        except Exception:raise Hold("logout outcome unconfirmed; do not retry") from None
        self.readback._token=None
        return True
    def final_audit(self,lease,retained):
        self._scope(lease)
        require(self.logout_attempted and self.readback._token is None and retained is self.retained,"logout not confirmed")
        state,head,gate,keys,mixed,sessions,active=self._snapshot()
        require(not state.enabled and head==self.final_head and not any(g[3] or g[4] for g in gate) and all(k[5] for k in keys) and sessions==active==0,"final database state")
        if retained:require(state.lifecycle=="paused" and gate==[(lease.account,lease.subject,True,False,False)] and mixed==head.revision-lease.baseline.revision,"recovery state")
        else:require(head==lease.baseline and mixed==0,"native state")
        require(self.runtime.verify_secret_absence(SIGNING_NAMES if retained else self.runtime.owned) is True,"final credential residue")
        return True
