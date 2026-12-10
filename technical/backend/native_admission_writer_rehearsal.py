"""Rollback-only native-origin signed admission to existing restricted writer.
The fixed browser-to-provider identity mapping is synthetic, not live authentication.
No hosted connection, key provisioning, migration or new storage authority.
"""
import secrets,os
from psycopg.types.json import Jsonb
from .contracts import Hold,require
from .store import connect
from .test_provider_sandbox_schema import MIGRATION,ENROLLMENT,A,B,X,Y
from .history_shadow_rehearsal import ci_only,fingerprint
from .history_delta_rehearsal import event,checkpoint
from .hosted_increment_admission_ticket import issue,verify as verify_ticket
from .provider_history_transaction_candidate import append,bind,recover,require_unbound
from .nine_history_export import export_nine_history
from .nine_family_server_preflight import raw_digest
from .hosted_native_admission_bridge_fixture import SEAL

SESSION="44444444-4444-4444-8444-444444444444"

def rehearse_reviewed_writer(native_key,native_ticket,observed,base,packet,now):
    ci_only()
    rev=base["revision"];intent="fixture-native-increment-"+str(rev)
    require(1<=rev<=10 and base["subject"]=="fixture-release-two","fixed native owner")
    old,new=base["rows"],packet["rows"]
    delta=event(old,new,rev+1)
    expected=dict(subject="fixture-release-two",session="fixture-bridge-session",account="fixture-bridge-account",intent=intent,expectedRevision=rev,
        baseDigest=raw_digest(old),candidateDigest=raw_digest(new),scope=delta["scope"],identityRevision=1,consentRevision=1,epoch=2,validatorSeal=SEAL,issuedAt=now,expiresAt=now+120000)
    require(observed==expected and verify_ticket(native_key,native_ticket,expected,now),"verified native admission required")
    # Explicit harness-only identity translation. Neither UUID nor scope is
    # accepted from a client. The reviewed raw-row digests remain identical.
    key=secrets.token_bytes(32)
    mapped=dict(expected,subject=A,session=SESSION,account=X)
    ticket=issue(key,mapped,now,review=lambda e:e==mapped and verify_ticket(native_key,native_ticket,expected,now))
    guard=lambda db:dict(subject="fixture-release-two",tenant="fixture-aggregate-tenant",epoch=2,verified=True,fresh=True,sessionActive=True)
    history=[]
    inventory=None
    for n in range(1,rev+1):
        result=export_nine_history("fixture-aggregate-tenant","fixture-release-two",session_guard=guard,revision=n,fictional=True)
        require(result["latestRevision"]==rev and result["record"]["revision"]==n,"native parent inventory changed")
        if inventory is None:inventory=result["inventory"]
        require(result["inventory"]==inventory,"native parent inventory changed")
        history.append(result["record"]["payload"])
    require(history[-1]==old,"native parent rows changed")
    config=dict(issuer="https://fixture.supabase.co/auth/v1",audience="authenticated",algorithm="ES256",maxAgeSeconds=300,environment="provider-sandbox")
    proof=dict(verified=True,iss=config["issuer"],aud="authenticated",sub=A,iat=900,exp=1100,session_id=SESSION,alg="ES256")
    active=dict(subject=A,sessionId=SESSION,issuer=config["issuer"],active=True,emailVerified=True,anonymous=False)
    request=dict(account=X,identityRevision=1,consentRevision=1,epoch=2,generation=0,intent=intent,expectedRevision=rev,delta=delta,explicit=True)
    root=MIGRATION.parents[2]/"candidates"
    with connect() as db:
        # Never replace existing schema or roles. This is a disposable local
        # rehearsal with an outer rollback even on successful verification.
        with db.transaction(force_rollback=True):
            db.execute("SET LOCAL lock_timeout = '5s'")
            db.execute("SET LOCAL statement_timeout = '10s'")
            for role in ("anon","authenticated","service_role"):
                db.execute("CREATE ROLE "+role+" NOLOGIN"+(" BYPASSRLS" if role=="service_role" else ""))
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
            db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
            for schema in (MIGRATION,ENROLLMENT,root/"history_storage_candidate.sql",root/"history_writer_role_candidate.sql"):
                db.execute(schema.read_text())
            use_sql=os.environ.get("BFIT_SQL_NATIVE_ADMISSION_WRITER")=="1"
            if use_sql:
                from .sql_admission_writer_fixture import install,compare
                install(db)
            db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(X,A,Y,B))
            for account in (X,Y):
                db.execute("INSERT INTO bfit_training_candidate.consent VALUES (%s,true,1,2)",(account,))
            first=checkpoint(history[0],1)
            for account,n,d in ((X,rev,raw_digest(old)),(Y,1,first["digest"])):
                db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES (%s,%s,%s)",(account,n,d))
                db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,1,%s,%s)",(account,first["digest"],Jsonb(first)))
            for n in range(2,rev+1):
                e=event(history[n-2],history[n-1],n)
                db.execute("INSERT INTO bfit_training_candidate.event VALUES (%s,%s,%s,%s,%s,%s,%s)",(X,n,"fixture-native-increment-"+str(n-1),e["baseDigest"],e["nextDigest"],fingerprint(e),Jsonb(e)))
            for role in ("anon","authenticated","service_role","bfit_account_enroller"):
                require(not db.execute("SELECT pg_has_role(%s,'bfit_training_writer','MEMBER') member",(role,)).fetchone()["member"],"public writer membership")
            db.execute("SET LOCAL ROLE bfit_training_writer")
            def call(req=request,admission=ticket,tick=lambda:now,session=lambda _:active,interrupt=False):
                def review(r,a,z,p):
                    envelope=dict(subject=p["sub"],session=p["session_id"],account=r["account"],intent=r["intent"],expectedRevision=r["expectedRevision"],baseDigest=raw_digest(a),candidateDigest=raw_digest(z),scope=r["delta"]["scope"],identityRevision=r["identityRevision"],consentRevision=r["consentRevision"],epoch=r["epoch"],validatorSeal=SEAL,issuedAt=now,expiresAt=now+120000)
                    moment=tick()
                    if use_sql:return compare(db,key,admission,envelope,moment)
                    return verify_ticket(key,admission,envelope,moment)
                return append(db,req,"fictional.provider.proof",config,lambda *a,**k:proof,session,lambda:1000,review,fictional=True,interrupt=interrupt)
            def denied(fn,reason):
                try:fn()
                except Hold as exc:require(str(exc)==reason,"unexpected writer denial")
                else:raise Hold("expected writer denial")
            denied(lambda:call(admission=None),"native review required")
            denied(lambda:call(admission=dict(ticket,tag="0"*64)),"native review required")
            denied(lambda:call(tick=lambda:now+120000),"native review required")
            ticks=iter((now,now+120000))
            denied(lambda:call(tick=lambda:next(ticks)),"native review expired or changed")
            denied(lambda:call(interrupt=True),"intentional append interruption")
            states=iter((active,dict(active,active=False)))
            denied(lambda:call(session=lambda _:next(states)),"current verified session required")
            denied(lambda:call(req=dict(request,account=Y)),"account mapping or lifecycle changed")
            require_unbound(db)
            require(call()["status"]=="committed","signed write not committed")
            require(call(admission=None)["status"]=="replay-noop","exact committed retry must not duplicate")
            denied(lambda:call(req=dict(request,intent="fixture-competing-intent")),"stale history")
            require_unbound(db)
            bind(db,A,X)
            require(recover(db,X,rev+1)==new,"candidate readback changed")
            for n,p in enumerate(history,1):
                require(recover(db,X,n)==p,"older history changed")
            require(not db.execute("SELECT revision FROM bfit_training_candidate.head WHERE account_id=%s",(Y,)).fetchone(),"rival visible")
            bind(db,"","")
            db.execute("RESET ROLE")
            require(db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"]==rev,"unexpected extra event")
            require(db.execute("SELECT revision,digest FROM bfit_training_candidate.head WHERE account_id=%s",(Y,)).fetchone()==dict(revision=1,digest=first["digest"]),"rival changed")
        require(db.execute("SELECT to_regnamespace('bfit_training_candidate') IS NULL ok").fetchone()["ok"],"rollback schema leaked")
        require(not db.execute("SELECT 1 FROM pg_roles WHERE rolname='bfit_training_writer'").fetchone(),"rollback role leaked")
        if use_sql:require(db.execute("SELECT to_regnamespace('bfit_admission_fixture') IS NULL ok").fetchone()["ok"],"SQL verifier schema leaked")
    result=dict(writerDenials=8,exactRetryNoop=True,olderHistoryPreserved=True,rivalPreserved=True,rolledBack=True,hostedWriteEnabled=False)
    if use_sql:result["sqlSignatureCompared"]=True
    if os.environ.get("BFIT_PRIVATE_NATIVE_SIGNED_WRITER")=="1":
        from .private_native_signed_writer_fixture import rehearse
        result.update(rehearse(key,ticket,mapped,history,new,now))
    if os.environ.get("BFIT_ROTATED_NATIVE_TRUSTED_SYNC")=="1":
        from .rotated_native_trusted_sync_fixture import rehearse
        result.update(rehearse(key,ticket,mapped,history,new,now))
    return result
