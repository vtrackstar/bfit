"""Use exact native-origin revision 1 and 2 as local provider service fixtures."""
import copy,json
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold,require
from .test_provider_sandbox_schema import MIGRATION,ENROLLMENT,A,B,X,Y
from .history_delta_rehearsal import checkpoint,event
from .history_shadow_rehearsal import ci_only
from .provider_history_transaction_candidate import append

def run(base,next_rows):
    ci_only()
    config=dict(issuer="https://fixture.supabase.co/auth/v1",audience="authenticated",algorithm="ES256",maxAgeSeconds=300,environment="provider-sandbox")
    session="44444444-4444-4444-8444-444444444444"
    proof=dict(verified=True,iss=config["issuer"],aud="authenticated",sub=A,iat=900,exp=1100,session_id=session,alg="ES256")
    active=dict(subject=A,sessionId=session,issuer=config["issuer"],active=True,emailVerified=True,anonymous=False)
    token="fictional.provider.proof"
    e=event(base,next_rows,2);a=checkpoint(base,1)
    r=dict(account=X,identityRevision=1,consentRevision=1,epoch=2,generation=0,intent="fixture-native-provider-2",expectedRevision=1,delta=e,explicit=True)
    root=MIGRATION.parents[2]/"candidates"
    with connect() as db,db.transaction(force_rollback=True):
        for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN"+(" BYPASSRLS" if role=="service_role" else ""))
        db.execute("CREATE SCHEMA auth")
        db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
        db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
        for path in (MIGRATION,ENROLLMENT,root/"history_storage_candidate.sql",root/"history_writer_role_candidate.sql"):db.execute(path.read_text())
        db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(X,A,Y,B))
        db.execute((root/"history_control_role_candidate.sql").read_text())
        from .run_provider_consent_initialization_rehearsal import run as consent_rehearsal
        consent_rehearsal(db,token,config,proof,active)
        # Keep the existing exact chain fixture stable after the independent
        # enrollment/opt-in scenario rolls back; it has separate revision history.
        for owner in (X,Y):
            db.execute("INSERT INTO bfit_training_candidate.consent VALUES (%s,true,1,2)",(owner,))
        # The rival is a preexisting fixture; the first owner must link explicitly.
        db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES (%s,1,%s)",(Y,a["digest"]))
        db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,1,%s,%s)",(Y,a["digest"],Jsonb(a)))
        from .run_provider_history_initial_rehearsal import run as initial_rehearsal
        initial_rehearsal(db,root,base,token,config,proof,active)
        for role in ("anon","authenticated","service_role","bfit_account_enroller"):
            require(not db.execute("SELECT pg_has_role(%s,'bfit_training_writer','MEMBER') AS member",(role,)).fetchone()["member"],"public writer membership")
        db.execute("SET LOCAL ROLE bfit_training_writer")
        # Bind the authenticated fixture admission to actual reconstructed
        # history inside the existing restricted writer transaction. Its
        # immutable unique event intent is the durable consumption receipt.
        # This uses synthetic reviewer/session authority, never live keys.
        import secrets
        from .hosted_increment_admission_ticket import issue,verify as verify_ticket
        from .training_sync_snapshot import digest
        key=secrets.token_bytes(32)
        def envelope(req,old,new,p):
            return dict(subject=p["sub"],session=p["session_id"],account=req["account"],intent=req["intent"],
                expectedRevision=req["expectedRevision"],baseDigest=digest(old),candidateDigest=digest(new),
                scope=req["delta"]["scope"],identityRevision=req["identityRevision"],consentRevision=req["consentRevision"],
                epoch=req["epoch"],validatorSeal="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564",
                issuedAt=900000,expiresAt=1020000)
        observed=envelope(r,base,next_rows,proof)
        # Use a real cross-runtime signed fixture ticket in the actual local writer.
        # The review evidence and clock remain synthetic, and no live key exists.
        import os,subprocess
        from pathlib import Path
        script=Path(__file__).resolve().parents[1]/"provider-sandbox"/"admission-ticket-interop.fixture.mjs"
        q=dict(operation="issue",key=key.hex(),envelope=observed,observed=observed,now=1000000,ticket=None)
        proc=subprocess.run(["node",str(script)],input=json.dumps(q),text=True,capture_output=True,timeout=15,env={**os.environ,"BFIT_TICKET_INTEROP":"1"})
        require(proc.returncode==0,"isolated WebCrypto issuance failed")
        ticket=json.loads(proc.stdout)
        require(ticket==issue(key,observed,1000000,review=lambda e:e==observed),"cross-runtime ticket mismatch")
        def call(req=r,session_check=lambda _:active,native=True,interrupt=False,admission=ticket,review_clock=1000000):
            def review(req,old,new,p):
                now=review_clock() if callable(review_clock) else review_clock
                return native and verify_ticket(key,admission,envelope(req,old,new,p),now)
            return append(db,req,token,config,lambda *a,**k:proof,session_check,lambda:1000,review,fictional=True,interrupt=interrupt)
        def denied(fn,reason):
            try:fn()
            except Hold as exc:
                require(str(exc)==reason,"unexpected denial: "+str(exc));return
            raise AssertionError("expected hold")
        denied(lambda:call(dict(r,account=Y)),"account mapping or lifecycle changed")
        denied(lambda:call(dict(r,consentRevision=0)),"consent or epoch changed")
        denied(lambda:call(dict(r,generation=1)),"generation mismatch")
        denied(lambda:call(session_check=lambda _:dict(active,active=False)),"current verified session required")
        denied(lambda:call(native=False),"native review required")
        denied(lambda:call(admission=None),"native review required")
        denied(lambda:call(admission=dict(ticket,tag="0"*64)),"native review required")
        denied(lambda:call(review_clock=1020000),"native review required")
        for field,value in (("session","fixture-other-session"),("candidateDigest","0"*64),("epoch",3),("validatorSeal","0"*64),("intent","fixture-other-intent")):
            rival_ticket=issue(key,dict(observed,**{field:value}),1000000,review=lambda _:True)
            denied(lambda:call(admission=rival_ticket),"native review required")
        denied(lambda:call(interrupt=True),"intentional append interruption")
        # Valid before mutation, expired at the final fence: rollback event/head.
        ticks=iter((1000000,1020000))
        denied(lambda:call(review_clock=lambda:next(ticks)),"native review expired or changed")
        calls=[]
        def revoked(_):
            calls.append(1);return active if len(calls)==1 else dict(active,active=False)
        denied(lambda:call(session_check=revoked),"current verified session required")
        require(call()["status"]=="committed" and call()["status"]=="replay-noop","commit/replay")
        # Exact existing event replay is readback only, even without a new
        # review ticket; it remains behind the normal current session fence.
        require(call(admission=None)["status"]=="replay-noop","exact receipt readback")
        print("FIXTURE_AUTHENTICATED_HISTORY_ADMISSION_PASS; exact_event_receipt=true; new_write_requires_ticket=true; webcrypto_issued=true; expiry_at_commit_rollback=true; rollback=true; release_admission=false")
        denied(lambda:call(dict(r,intent="fixture-rival")),"stale history")
        require(db.execute("SELECT count(*) n FROM bfit_training_candidate.head").fetchone()["n"]==0,"binding leaked")
        db.execute("RESET ROLE")
        require(db.execute("SELECT revision FROM bfit_training_candidate.head WHERE account_id=%s",(X,)).fetchone()["revision"]==2,"owner commit missing")
        require(db.execute("SELECT revision FROM bfit_training_candidate.head WHERE account_id=%s",(Y,)).fetchone()["revision"]==1,"rival changed")
        require(db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"]==1,"duplicate or interrupted event")
        from .run_provider_history_restore_rehearsal import run as restore_rehearsal
        restore_rehearsal(db,root,token,config,proof,active,next_rows)
        from .run_provider_history_export_rehearsal import run as export_rehearsal
        export_rehearsal(db,token,config,proof,active,base,next_rows)
        from .run_provider_history_control_rehearsal import run as control_rehearsal
        control_rehearsal(db,root,token,config,proof,active,call,r)
        from .run_provider_history_role_binding_rehearsal import run as role_binding_rehearsal
        role_binding_rehearsal(db)
        from .run_provider_history_erasure_rehearsal import run as erasure_rehearsal
        erasure_rehearsal(db,root)
    print(json.dumps(dict(audit="provider-history-transaction-candidate",nativeOriginRevisions=2,exactAppend=True,replayNoop=True,denials=16,sessionRechecked=True,ownerIsolation=True,transactionRollback=True,roleMembershipAbsent=True,realProviderSession=False,actualNativeReview=False,hostedWriteEnabled=False,releaseAdmission=False)))
