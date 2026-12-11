"""Exclusive local operator session and scope checks. No activation or write calls.
Use a dedicated verified-TLS session-pooler connection, not transaction pooling.
No CLI, credentials, secret generation, or hosted mutation.
"""
from bounded_qa_operator_core import Lease,Head,Hold,require,UUID
from bounded_qa_retirement_db import SCOPE,GATE,KEYS

LOCK=(58241029,34100)
LOCK_HELD="""SELECT pg_backend_pid(), EXISTS(
 SELECT 1 FROM pg_locks WHERE locktype='advisory' AND pid=pg_backend_pid()
 AND classid=58241029::oid AND objid=34100::oid AND objsubid=2
 AND mode='ExclusiveLock' AND granted)"""
STATE="""SELECT i.lifecycle,c.enabled,h.revision,h.generation,h.digest
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 JOIN bfit_training_candidate.head h USING(account_id)
 WHERE i.account_id=%s::uuid AND i.auth_subject=%s::uuid"""
ACTIVE="""SELECT count(*) FROM auth.sessions WHERE id=%s::uuid AND user_id=%s::uuid
 AND (not_after IS NULL OR not_after>clock_timestamp())"""
PINS="""SELECT
 encode(sha256(convert_to(pg_get_functiondef('bfit_mixed_gate_fixture.allowed(uuid,uuid,text)'::regprocedure),'UTF8')),'hex'),
 encode(sha256(convert_to(pg_get_functiondef('bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)'::regprocedure),'UTF8')),'hex'),
 encode(sha256(convert_to(pg_get_functiondef('bfit_mixed_key_fixture.verify_append(text,text)'::regprocedure),'UTF8')),'hex')"""
EXPECTED=("68086121e67cf4363fee943da860e78f4ad085d29766f377b12531a7424fac1f",
 "fed6ad84c39c58c5a6c074fccc2d2ec1abd377a6382c52fc392f30a43fd46268",
 "5e65ae4a06f50bae4119e1da8e1c3032a7b952726b22355687006dbe5b970c34")

class OperatorSession:
    def __init__(self,db,lease,auth_session):
        require(isinstance(lease,Lease) and isinstance(auth_session,str) and UUID.fullmatch(auth_session),"session scope")
        self.db=db;self.lease=lease;self.auth_session=auth_session
        self.pid=None;self.closed=False
    def acquire(self):
        require(not self.closed and self.pid is None,"single lease acquisition")
        try:
            self.db.rollback()
            self.db.execute("SET TRANSACTION READ ONLY")
            row=self.db.execute("SELECT pg_backend_pid(),pg_try_advisory_lock(%s,%s)",LOCK).fetchone()
            require(isinstance(row,tuple) and len(row)==2 and type(row[0]) is int and row[1] is True,"operator lease occupied or unavailable")
            self.pid=row[0]
            self.db.rollback()
            self.verify()
            return True
        except Exception:
            self.close()
            raise Hold("exclusive session unavailable") from None
    def _assert_tx(self):
        require(not self.closed and self.pid is not None,"session not acquired")
        require(self.db.execute(LOCK_HELD).fetchone()==(self.pid,True),"operator lease lost")
    def _read(self,fn):
        require(not self.closed and self.pid is not None,"session not acquired")
        try:
            self.db.rollback()
            self.db.execute("SET TRANSACTION READ ONLY")
            require(self.db.execute("SHOW transaction_read_only").fetchone()==("on",),"read-only fence")
            self._assert_tx()
            return fn()
        except Hold:raise
        except Exception:raise Hold("session check failed") from None
        finally:self.db.rollback()
    def verify(self):
        return self._read(lambda:True)
    def scope_check(self,lease,operation):
        require(lease==self.lease and operation in ("consent-enable-sync","consent-pause","write-transition","write-append"),"operation scope")
        l=self.lease
        def check():
            require(self.db.execute(PINS).fetchone()==EXPECTED,"hosted source drift")
            require(self.db.execute(SCOPE,(l.account,l.subject)).fetchone()==(1,),"QA account drift")
            require(self.db.execute(ACTIVE,(self.auth_session,l.subject)).fetchone()==(1,),"QA session expired")
            state=self.db.execute(STATE,(l.account,l.subject)).fetchall()
            require(len(state)==1 and len(state[0])==5,"QA state")
            life,enabled,rev,gen,digest=state[0]
            head=Head(rev,gen,digest)
            require(life=="active" and type(enabled) is bool and head.generation==l.baseline.generation,"account lifecycle")
            gate=self.db.execute(GATE).fetchall()
            require(len(gate)<=1 and (not gate or tuple(gate[0][:2])==(l.account,l.subject)),"foreign gate")
            keys=self.db.execute(KEYS).fetchall()
            expected={l.append_kid:"advanced-append",l.transition_kid:"mixed-transition"}
            require(len(keys)<=2 and len({k[0] for k in keys})==len(keys),"key count")
            for kid,purpose,start,issue,verify,revoked in keys:
                require(expected.get(kid)==purpose and (start,issue,verify)==(l.start,l.issue_until,l.deadline) and type(revoked) is bool,"foreign key")
            if operation=="consent-pause":
                # Permit shutdown after expiry or partial preparation only.
                return not any(g[3] for g in gate) and all(k[5] for k in keys)
            now=self.db.execute("SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint").fetchone()[0]
            require(l.issue_allowed(now),"window closed")
            require(len(keys)==2,"missing purpose keys")
            if operation=="consent-enable-sync":
                return not enabled and head==l.baseline and not any(g[3] for g in gate) and all(k[5] for k in keys)
            return enabled and len(gate)==1 and gate[0][2] is True and gate[0][3] is True and all(k[5] is False for k in keys) and (head==l.baseline if operation=="write-transition" else head.revision>l.baseline.revision)
        return self._read(check)
    def close(self):
        # Explicit unlock on the same backend; never assume a pooler resets
        # session state after disconnect. Unknown acquisition is HOLD.
        if self.closed:return
        pid=self.pid;self.closed=True;self.pid=None
        problem=False
        try:
            if pid is not None:
                self.db.rollback()
                self.db.execute("SET TRANSACTION READ ONLY")
                require(self.db.execute(LOCK_HELD).fetchone()==(pid,True),"lease release backend drift")
                require(self.db.execute("SELECT pg_advisory_unlock(%s,%s)",LOCK).fetchone()==(True,),"lease unlock")
                require(self.db.execute(LOCK_HELD).fetchone()==(pid,False),"lease residue")
                self.db.rollback()
        except Exception:problem=True
        finally:
            try:self.db.close()
            except Exception:problem=True
        require(not problem,"operator lock or connection close unconfirmed")
