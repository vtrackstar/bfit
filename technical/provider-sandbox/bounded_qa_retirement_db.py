"""Local retirement-only database adapter; no provisioning, opening or data deletion.
Requires exclusive reviewed local connection and lease; no executable CLI.
Never call from a generic connector with real credentials.
"""
from bounded_qa_operator_core import Lease, Hold, require

SCOPE="""SELECT count(*) FROM bfit_account.identity i
 JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject
 JOIN auth.users u ON u.id=q.subject
 WHERE i.account_id=%s::uuid AND q.subject=%s::uuid AND u.email='bfit-qa-test@example.com'
 AND u.email_confirmed_at IS NOT NULL"""
GATE="""SELECT account_id::text,subject::text,read_enabled,write_enabled,restore_enabled
 FROM bfit_mixed_gate_fixture.admission WHERE singleton"""
KEYS="""SELECT kid,purpose,issue_from,issue_until,verify_until,revoked
 FROM bfit_mixed_key_fixture.keyring ORDER BY kid"""

class RetirementDB:
    def __init__(self,db,lease):
        require(isinstance(lease,Lease),"lease type")
        self.db=db;self.lease=lease
    def _scope(self):
        l=self.lease
        require(self.db.execute(SCOPE,(l.account,l.subject)).fetchone()==(1,),"fixed confirmed QA scope")
    def _rows(self):
        l=self.lease
        gate=self.db.execute(GATE).fetchall()
        require(len(gate)<=1 and (not gate or tuple(gate[0][:2])==(l.account,l.subject)),"foreign gate")
        keys=self.db.execute(KEYS).fetchall()
        expected={l.append_kid:"advanced-append",l.transition_kid:"mixed-transition"}
        require(len(keys)<=2 and len({r[0] for r in keys})==len(keys),"key count")
        for kid,purpose,start,issue,verify,revoked in keys:
            require(expected.get(kid)==purpose and (start,issue,verify)==(l.start,l.issue_until,l.deadline) and type(revoked) is bool,"foreign lease key")
        return gate,keys
    def _tx(self,write,fn):
        try:
            self.db.rollback()
            self.db.execute("SET TRANSACTION READ WRITE" if write else "SET TRANSACTION READ ONLY")
            self.db.execute("SET LOCAL statement_timeout='5s'")
            self.db.execute("SET LOCAL lock_timeout='2s'")
            self._scope()
            # Dedicated operator connection must own the session advisory lease.
            # The account advisory lock is taken only for gate closure, not key
            # revocation: writer takes key FOR SHARE before account lock.
            result=fn()
            if write:self.db.commit()
            else:self.db.rollback()
            return result
        except Exception:
            self.db.rollback()
            raise Hold("retirement database outcome unconfirmed") from None
    def close_write_gate(self,lease):
        require(lease==self.lease,"lease mismatch")
        def close():
            self.db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(lease.account,))
            gate,_=self._rows()
            if gate and gate[0][3]:
                r=self.db.execute("""UPDATE bfit_mixed_gate_fixture.admission SET write_enabled=false
                 WHERE singleton AND account_id=%s::uuid AND subject=%s::uuid AND write_enabled""",(lease.account,lease.subject))
                require(r.rowcount==1,"gate close conflict")
            return True
        self._tx(True,close)
        return self._tx(False,lambda:not any(r[3] for r in self._rows()[0]))
    def _revoke(self,lease,require_closed):
        require(lease==self.lease,"lease mismatch")
        def revoke():
            gate,keys=self._rows()
            if require_closed:require(not any(r[3] for r in gate),"write gate must be closed")
            for kid,purpose,start,issue,verify,revoked in keys:
                if not revoked:
                    r=self.db.execute("""UPDATE bfit_mixed_key_fixture.keyring SET revoked=true
                     WHERE kid=%s AND purpose=%s AND issue_from=%s AND issue_until=%s AND verify_until=%s AND NOT revoked""",(kid,purpose,start,issue,verify))
                    require(r.rowcount==1,"key revoke conflict")
            return True
        self._tx(True,revoke)
        return self._tx(False,lambda:all(k[5] for k in self._rows()[1]))
    def revoke_exact_keys(self,lease):
        return self._revoke(lease,True) and self.verify_database_denial(lease)
    def emergency_revoke_exact_keys(self,lease):
        # Exact key metadata and confirmed QA scope still mandatory. No account
        # lock: writer takes key share first. Gate may remain open; key denial
        # alone is NOT full retirement, and no secret cleanup is authorized.
        return self._revoke(lease,False)
    def verify_database_denial(self,lease):
        require(lease==self.lease,"lease mismatch")
        def read():
            gate,keys=self._rows()
            return not any(r[3] for r in gate) and all(r[5] for r in keys)
        return self._tx(False,read)
