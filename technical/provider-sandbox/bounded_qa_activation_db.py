"""Bounded local QA database gate candidate. No CLI or key material handling.
Requires independently qualified secret custody, a same-backend exclusive
operator session and authenticated runtime readiness. Never run from CI or
through a generic SQL connector against hosted data.
"""
from bounded_qa_operator_core import Lease,Head,Hold,require,integer
from bounded_qa_retirement_db import RetirementDB
from bounded_qa_operator_session import OperatorSession,PINS,EXPECTED,ACTIVE

STATE="""SELECT i.lifecycle,i.revision,c.enabled,c.revision,c.epoch,h.revision,h.generation,h.digest
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 JOIN bfit_training_candidate.head h USING(account_id)
 WHERE i.account_id=%s::uuid AND i.auth_subject=%s::uuid"""
CLOCK="SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint"

class ActivationDB(RetirementDB):
    def __init__(self,session,runtime_ready):
        require(isinstance(session,OperatorSession) and callable(runtime_ready),"activation scope")
        super().__init__(session.db,session.lease)
        self.session=session;self.runtime_ready=runtime_ready
        self.attempted=False
    def _scope(self):
        self.session._assert_tx()
        super()._scope()
        require(self.db.execute(PINS).fetchone()==EXPECTED,"source drift")
    def _account_lock(self):
        self.db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(self.lease.account,))
    def _state(self,check_time=True):
        l=self.lease
        require(self.db.execute(ACTIVE,(self.session.auth_session,l.subject)).fetchone()==(1,),"disposable session not active")
        rows=self.db.execute(STATE,(l.account,l.subject)).fetchall()
        require(len(rows)==1 and len(rows[0])==8,"account state")
        life,ir,enabled,cr,epoch,rev,gen,digest=rows[0]
        require(life=="active" and type(enabled) is bool and all(integer(x) for x in (ir,cr,epoch)),"account lifecycle")
        require(Head(rev,gen,digest)==l.baseline,"native head changed")
        if check_time:require(l.issue_allowed(self.db.execute(CLOCK).fetchone()[0]),"activation window closed")
        return ir,enabled,cr,epoch
    def prepare_closed_gate(self,lease):
        require(lease==self.lease,"lease mismatch")
        def prepare():
            self._account_lock()
            require(self._state()[1] is False,"consent must remain off")
            gate,keys=self._rows()
            require(not gate and len(keys)==2 and all(k[5] for k in keys),"require two exact born-revoked keys and empty gate")
            r=self.db.execute("""INSERT INTO bfit_mixed_gate_fixture.admission(singleton,account_id,subject,read_enabled,write_enabled,restore_enabled)
              VALUES(true,%s::uuid,%s::uuid,true,false,false)""",(lease.account,lease.subject))
            require(r.rowcount==1,"closed gate insert")
            return True
        self._tx(True,prepare)
        def confirm():
            gate,keys=self._rows()
            return gate==[(lease.account,lease.subject,True,False,False)] and len(keys)==2 and all(k[5] for k in keys)
        return self._tx(False,confirm)
    def open_scoped_write_gate(self,lease,current):
        require(lease==self.lease and not self.attempted,"activation already attempted or wrong lease")
        require(current.lifecycle=="active" and current.enabled is True,"explicit consent required")
        expected=(current.identity_revision,True,current.revision,current.epoch)
        require(self.session.verify() is True and self.runtime_ready(lease) is True,"runtime readiness unconfirmed")
        self.attempted=True
        def activate():
            # No admitted writer exists while keys are revoked. All authority
            # changes commit atomically; no gate can be left open alone.
            self._account_lock()
            require(self._state()==expected,"consent or head changed")
            gate,keys=self._rows()
            require(gate==[(lease.account,lease.subject,True,False,False)] and len(keys)==2 and all(k[5] for k in keys),"not fully closed")
            for kid,purpose,start,issue,verify,revoked in keys:
                r=self.db.execute("""UPDATE bfit_mixed_key_fixture.keyring SET revoked=false
                  WHERE kid=%s AND purpose=%s AND issue_from=%s AND issue_until=%s AND verify_until=%s AND revoked""",(kid,purpose,start,issue,verify))
                require(r.rowcount==1,"exact key activation failed")
            r=self.db.execute("""UPDATE bfit_mixed_gate_fixture.admission SET write_enabled=true
              WHERE singleton AND account_id=%s::uuid AND subject=%s::uuid AND read_enabled AND NOT write_enabled AND NOT restore_enabled""",(lease.account,lease.subject))
            require(r.rowcount==1,"exact gate activation failed")
            require(self._state()==expected,"activation deadline or state changed")
            return True
        self._tx(True,activate)
        return self.session.scope_check(lease,"write-transition") is True
    def set_restore_review(self,lease,enabled):
        require(lease==self.lease and type(enabled) is bool,"restore scope")
        def change():
            self._account_lock()
            gate,keys=self._rows()
            require(len(gate)==1 and gate[0][2] is True and not gate[0][3] and all(k[5] for k in keys),"write retirement required")
            if gate[0][4] is not enabled:
                r=self.db.execute("""UPDATE bfit_mixed_gate_fixture.admission SET restore_enabled=%s
                  WHERE singleton AND account_id=%s::uuid AND subject=%s::uuid AND read_enabled AND NOT write_enabled""",(enabled,lease.account,lease.subject))
                require(r.rowcount==1,"restore gate conflict")
            return True
        self._tx(True,change)
        def confirm():
            gate,keys=self._rows()
            return gate==[(lease.account,lease.subject,True,False,enabled)] and all(k[5] for k in keys)
        return self._tx(False,confirm)
