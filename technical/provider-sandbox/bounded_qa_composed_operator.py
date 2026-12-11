"""Composition of reviewed QA adapters. No executable CLI or live credential provider.
Provisioner, privacy reconciliation and final audit remain separately reviewed
callbacks; this module never enables an operator by itself.
"""
from bounded_qa_operator_core import Lease,require
from bounded_qa_operator_session import OperatorSession
from bounded_qa_activation_db import ActivationDB
from bounded_qa_provider_readback import Readback
from bounded_qa_mutation_transport import MutationTransport
from bounded_qa_runtime_retirement import RuntimeRetirement,ALL
from bounded_qa_recovery_transport import RecoveryTransport

class ComposedOperator:
    def __init__(self,session,db,readback,mutation,runtime,recovery,provision,review_scope,negative,reconcile,logout,final_audit):
        require(isinstance(session,OperatorSession) and isinstance(db,ActivationDB) and isinstance(readback,Readback) and isinstance(mutation,MutationTransport) and isinstance(runtime,RuntimeRetirement) and isinstance(recovery,RecoveryTransport),"qualified adapter types")
        lease=session.lease
        require(isinstance(lease,Lease) and db.session is session and db.db is session.db and readback.db is session.db and mutation.readback is readback and recovery.readback is readback,"one operator connection")
        require((readback.account,readback.subject)==(lease.account,lease.subject) and all(a.lease==lease for a in (db,mutation,runtime,recovery)),"one QA scope")
        require(all(callable(f) for f in (provision,review_scope,negative,reconcile,logout,final_audit)),"reviewed external callbacks")
        self.session=session;self.db=db;self.readback=readback;self.mutation=mutation;self.runtime=runtime;self.recovery=recovery;self.lease=lease
        self.provision=provision;self.review_scope=review_scope;self.negative=negative;self.reconcile=reconcile;self.logout=logout;self.final_audit=final_audit
        # The journey reads this mutable set at retirement, not a guessed
        # list of names that might not have been attempted.
        self.owned_names=runtime.owned
        self.prepare_attempted=False
    def _scope(self,lease):
        require(lease==self.lease and self.session.verify() is True,"exclusive lease")
    def inspect(self):return self.readback.inspect()
    def head(self):return self.readback.head()
    def now(self):return self.readback.now()
    def native_prefix(self):return self.readback.native_prefix()
    def lookup(self,request):return self.readback.lookup(request)
    def export(self):return self.readback.export()
    def prepare_disabled_lease(self,lease):
        self._scope(lease)
        require(not self.prepare_attempted,"preparation already attempted")
        self.prepare_attempted=True
        require(self.runtime.begin() is True,"empty namespace unconfirmed")
        # Provisioner must register ownership before each management API
        # attempt and prove born-revoked keys; no guessed ownership on failure.
        require(self.provision(lease,self.runtime.record_attempt) is True,"provisioning unconfirmed")
        require(self.owned_names==ALL,"complete owned runtime config")
        return self.db.prepare_closed_gate(lease)
    def control(self,operation,before):return self.mutation.control(operation,before)
    def open_scoped_write_gate(self,lease,current):self._scope(lease);return self.db.open_scoped_write_gate(lease,current)
    def write(self,request):return self.mutation.write(request)
    def confirm_transition(self,head):return self.mutation.confirm_transition(head)
    def verify_negative_cases(self,lease,head):self._scope(lease);return self.negative(lease,head)
    def close_write_gate(self,lease):self._scope(lease);return self.db.close_write_gate(lease)
    def revoke_exact_keys(self,lease):self._scope(lease);return self.db.revoke_exact_keys(lease)
    def emergency_revoke_exact_keys(self,lease):self._scope(lease);return self.db.emergency_revoke_exact_keys(lease)
    def verify_database_denial(self,lease):self._scope(lease);return self.db.verify_database_denial(lease)
    def enter_read_only_review(self,lease):
        self._scope(lease)
        require(self.db.set_restore_review(lease,True) is True,"restore metadata gate")
        return self.runtime.enter_read_only_review(lease,self.review_scope)
    def verify_restore_review(self,lease,head):self._scope(lease);return self.recovery.verify_restore_review(lease,head)
    def switch_read_only(self,lease):
        self._scope(lease)
        require(self.db.set_restore_review(lease,False) is True,"restore metadata closed")
        return self.runtime.switch_read_only(lease)
    def verify_paused_write_denial(self,lease,head):self._scope(lease);return self.recovery.verify_paused_write_denial(lease,head)
    def reconcile_history_and_privacy(self,lease):
        self._scope(lease)
        require(self.db.verify_database_denial(lease) is True,"write denial unconfirmed")
        return self.reconcile(lease)
    def disable_runtime(self,lease):self._scope(lease);return self.runtime.disable_runtime(lease)
    def remove_exact_owned_names(self,names):return self.runtime.remove_exact_owned_names(names)
    def verify_secret_absence(self,names):return self.runtime.verify_secret_absence(names)
    def logout_local(self,lease):self._scope(lease);return self.logout(lease)
    def verify_final_state(self,lease,retained):self._scope(lease);return self.final_audit(lease,retained)
