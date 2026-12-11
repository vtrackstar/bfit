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
        operator,verified=assemble(session,readback,api,plans,seals,device,observation,custody_check,journal)
        result=run_journey(operator,session.lease,operator.owned_names,verified["transition"],verified["append"])
        require(result in (("JOURNEY_VERIFIED","RETIRED_READ_ONLY"),("JOURNEY_VERIFIED","RETIRED_DISABLED")),"journey result")
    finally:
        session.close()
    require(session.closed and journal.started,"final session and journal proof")
    journal.finish(result[1])
    return result

# Read-only bootstrap. Token claims are untrusted lookup hints until the fixed
# provider user endpoint and independent PostgreSQL session agree.
LOCAL_SESSION_SQL="""SELECT i.account_id::text,i.auth_subject::text,h.revision,h.generation,h.digest,
 floor(extract(epoch FROM clock_timestamp())*1000)::bigint,
 floor(extract(epoch FROM s.created_at)*1000)::bigint
 FROM bfit_account.identity i JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject
 JOIN auth.users u ON u.id=q.subject JOIN auth.sessions s ON s.user_id=q.subject
 JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE s.id=%s::uuid AND u.id=%s::uuid AND u.email=%s AND u.email_confirmed_at IS NOT NULL
 AND i.lifecycle='active' AND NOT c.enabled
 AND (s.not_after IS NULL OR s.not_after>clock_timestamp())"""
LOCAL_DORMANT_SQL="""SELECT
 (SELECT count(*) FROM bfit_mixed_gate_fixture.admission),
 (SELECT count(*) FROM bfit_mixed_key_fixture.keyring),
 (SELECT count(*) FROM bfit_mixed_erasure_fixture.review),
 (SELECT count(*) FROM bfit_training_candidate.consent WHERE enabled),
 (SELECT count(*) FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1'),
 (SELECT count(*) FROM auth.sessions s JOIN bfit_account.qa_native_subject q ON q.subject=s.user_id
 WHERE s.not_after IS NULL OR s.not_after>clock_timestamp())"""

def qualify_local_session(db,opener,token,api,*,duration_ms=180000):
    """No login, secret creation or write authority. Caller owns verified local TLS.
    Returns a scoped but not acquired operator session and readback adapter.
    No token, decoded claim, provider body or raw SQL result is printed.
    """
    import base64,secrets
    from urllib.request import Request
    from bounded_qa_operator_core import UUID,integer
    from bounded_qa_provider_readback import BASE,PUBLIC,EMAIL,JWT,strict_json
    from bounded_qa_operator_session import PINS,EXPECTED
    try:
        require(isinstance(token,str) and len(token)<=8192 and JWT.fullmatch(token),"local token shape")
        part=token.split(".")[1]
        claims=strict_json(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))
        require(isinstance(claims,dict),"token claims")
        subject=claims.get("sub");sid=claims.get("session_id");iat=claims.get("iat");exp=claims.get("exp")
        require(all(isinstance(x,str) and UUID.fullmatch(x) for x in (subject,sid)),"session claims")
        require(claims.get("role")=="authenticated" and claims.get("aud")=="authenticated" and claims.get("iss")==BASE+"/auth/v1","issuer scope")
        require(integer(iat) and integer(exp) and exp>iat,"token times")
        target=BASE+"/auth/v1/user"
        req=Request(target,headers={"apikey":PUBLIC,"Authorization":"Bearer "+token,"Accept":"application/json"})
        with opener.open(req,timeout=12) as response:
            require(response.geturl()==target and response.status==200 and "application/json" in response.headers.get("Content-Type","").lower(),"verified user endpoint")
            raw=response.read(65537)
            require(len(raw)<=65536,"user response bound")
            user=strict_json(raw)
        require(isinstance(user,dict) and user.get("id")==subject and user.get("email")==EMAIL,"disposable provider user")
        names=api.names()
        require(isinstance(names,set) and all(isinstance(n,str) and not n.startswith(("BFIT_MIXED_QA_","BFIT_MIXED_TRANSPORT_TEST_")) for n in names),"empty runtime namespace")
        db.rollback()
        try:
            db.execute("SET TRANSACTION READ ONLY")
            require(db.execute("SHOW transaction_read_only").fetchone()==("on",),"read only")
            require(db.execute(PINS).fetchone()==EXPECTED,"hosted source drift")
            require(db.execute(LOCAL_DORMANT_SQL).fetchone()==(0,0,0,0,0,1),"dormant baseline or session count")
            rows=db.execute(LOCAL_SESSION_SQL,(sid,subject,EMAIL)).fetchall()
            require(len(rows)==1 and len(rows[0])==7,"unique confirmed session")
            account,actual,revision,generation,head_digest,now,created=rows[0]
            require(actual==subject and (revision,generation)==(2,0),"fictional native baseline")
            require(integer(now) and integer(created) and 0<=now-created<=300000 and 0<=now-iat*1000<=300000,"fresh session")
            require(integer(duration_ms) and 60000<=duration_ms<=240000 and exp*1000-now>=duration_ms+30000,"session expiry reserve")
            lease=Lease.plan(account,subject,Head(revision,generation,head_digest),now,duration_ms,secrets.token_hex(12))
        finally:db.rollback()
        return OperatorSession(db,lease,sid),Readback(db,opener,account,subject,token)
    except Exception:
        from bounded_qa_operator_core import Hold
        raise Hold("local session qualification failed; no activation") from None
