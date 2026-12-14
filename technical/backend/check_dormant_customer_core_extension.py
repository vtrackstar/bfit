"""Disposable extension rehearsal using the established baseline fixture setup.
No live migration, provider credentials or activation.
"""
import os,runpy
from .store import connect
from .test_provider_enrollment_session_candidate import A,B,S,ROOT
from .check_current_mixed_initial_sql import HOLD,one
def prepare_hosted_state(db):
    if one(db,"SELECT to_regnamespace('bfit_customer_state') IS NULL AS result"):
        raw=(ROOT.parents[1]/"customer-hosted-state-dormant-candidate.sql").read_text()
        db.execute(raw.replace("BEGIN;","",1).rsplit("COMMIT;",1)[0])
    # Existing provider relation with non-cascading head FK, reproduced only in CI.
    if one(db,"SELECT to_regclass('bfit_training_candidate.restore_review') IS NULL AS result"):
        db.execute("""CREATE TABLE bfit_training_candidate.restore_review(
            account_id uuid PRIMARY KEY REFERENCES bfit_training_candidate.head(account_id),
            review_digest text NOT NULL CHECK(review_digest ~ '^[a-f0-9]{64}$'),
            body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=8192),
            consumed boolean NOT NULL)""")
        db.execute("ALTER TABLE bfit_training_candidate.restore_review ENABLE ROW LEVEL SECURITY")
        db.execute("ALTER TABLE bfit_training_candidate.restore_review FORCE ROW LEVEL SECURITY")
        db.execute("REVOKE ALL ON bfit_training_candidate.restore_review FROM PUBLIC,anon,authenticated,service_role,authenticator")

def check_trial(db):
    from uuid import uuid4
    import json
    from psycopg.errors import CheckViolation
    gate=runpy.run_path(str(ROOT.parents[1]/"build-restricted-trial-gate-review.py"))
    db.execute(gate["build"]())
    lanes={"control":"bfit_customer_control","writer":"bfit_customer_native_write","history":"bfit_customer_history","receipt":"bfit_customer_receipt"}
    prepare_hosted_state(db)
    lifecycle=runpy.run_path(str(ROOT.parents[1]/"build-nonpartitioned-lifecycle-review.py"))
    db.execute(lifecycle["build"]())
    db.execute("CREATE ROLE bfit_restricted_deletion_login LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION")
    db.execute("GRANT bfit_deletion_job_gateway TO bfit_restricted_deletion_login WITH INHERIT FALSE, SET TRUE")
    for lane in lanes.values():
        db.execute("CREATE ROLE "+lane+"_login LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION")
        db.execute("GRANT "+lane+"_gateway TO "+lane+"_login WITH INHERIT FALSE, SET TRUE")
    aid,foreign,subject,session=map(str,(uuid4(),uuid4(),uuid4(),uuid4()))
    db.execute("INSERT INTO auth.users VALUES (%s,'other-trial-fixture@example.invalid','authenticated',now(),false,NULL,NULL)",(subject,))
    db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(session,subject))
    db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(aid,A,foreign,subject))
    db.execute("INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch) VALUES (%s,false,0,1),(%s,false,0,1)",(aid,foreign))

    # Rehearse creation of a fresh disposable mapping without opening either
    # gate or creating a provider user. An existing account cannot be reused.
    bootstrap=runpy.run_path(str(ROOT.parents[1]/"restricted-trial-initialize-review.py"))
    fresh,empty=map(str,(uuid4(),uuid4()))
    with db.transaction(force_rollback=True):
        db.execute("INSERT INTO auth.users VALUES (%s,'fresh-trial-fixture@example.invalid','authenticated',now(),false,NULL,NULL)",(fresh,))
        assert bootstrap["initialize"](db,fresh,"fresh-trial-fixture@example.invalid",empty,"a"*64)
        assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
        from psycopg.errors import RaiseException
        try:
            with db.transaction():
                db.execute("SELECT pg_temp.bfit_initialize_empty_trial(%s::uuid,%s,%s::uuid,%s)",(fresh,"fresh-trial-fixture@example.invalid",str(uuid4()),"a"*64))
            raise AssertionError("existing identity accepted")
        except RaiseException:pass
    assert one(db,"SELECT NOT EXISTS(SELECT 1 FROM bfit_account.identity WHERE account_id=%s::uuid) AS result",(empty,))
    print("BFIT_DISPOSABLE_TRIAL_INITIALIZATION_ROLLBACK_PASS; fresh mapping only, existing identity denied, all gates off, no provider access")
    def invoke(lane,statement,args=(),who=A,sid=S,approval="a"*64):
        t=one(db,"SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS result")
        claims=dict(sub=who,session_id=sid,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",role="authenticated",is_anonymous=False,iat=t-1,exp=t+240)
        db.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(claims),))
        db.execute("SELECT set_config('bfit.restricted_trial_approval',%s,true)",(approval,))
        db.execute("SET SESSION AUTHORIZATION "+lanes[lane]+"_login")
        try:
            db.execute("SET LOCAL ROLE "+lanes[lane]+"_gateway")
            return one(db,statement,args)
        finally:
            db.execute("RESET ROLE")
            db.execute("RESET SESSION AUTHORIZATION")
            db.execute("SELECT set_config('bfit.restricted_trial_approval','',true)")
    lookup="SELECT bfit_account.customer_own_account() AS result"
    base="SELECT bfit_account.customer_mixed_review_base(%s::uuid) AS result"
    enroll="SELECT bfit_account.customer_enroll(true) AS result"
    control="SELECT bfit_account.customer_consent_control(%s::uuid,%s,%s,%s,%s,%s) AS result"
    inspect=(aid,"inspect",None,None,None,False)
    enable=(aid,"enable-sync",1,0,1,True)
    assert invoke("control",lookup)==HOLD
    assert invoke("history",base,(aid,))==HOLD
    # Preserve the existing owner authentication-only behavior.
    db.execute("UPDATE bfit_account.customer_release_gate SET owner_pilot_enabled=true,owner_pilot_subject=%s",(A,))
    assert invoke("control",lookup)["accountId"]==aid
    assert invoke("control",control,enable)==HOLD
    assert invoke("history",base,(aid,))==HOLD
    db.execute("UPDATE bfit_account.customer_release_gate SET owner_pilot_enabled=false,owner_pilot_subject=NULL")
    # Only fictional CI activation, rolled back with all DDL and records.
    db.execute("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=true,restricted_trial_subject=%s,restricted_trial_account=%s,restricted_trial_expires=clock_timestamp()+interval '1 hour',restricted_trial_approval_digest=%s",(A,aid,"a"*64))
    assert invoke("control",lookup,approval="")==HOLD
    assert invoke("control",lookup,approval="b"*64)==HOLD
    assert invoke("control",control,enable,approval="b"*64)==HOLD
    assert invoke("control",lookup)["accountId"]==aid
    assert invoke("control",control,inspect)["enabled"] is False
    assert invoke("control",enroll)==HOLD
    assert invoke("control",lookup,who=subject,sid=session)==HOLD
    assert invoke("control",control,(foreign,"enable-sync",1,0,1,True))==HOLD
    assert invoke("control",lookup,who=A,sid=session)==HOLD
    assert invoke("control",control,enable)["enabled"] is True
    assert invoke("history",base,(aid,),approval="b"*64)==HOLD
    assert invoke("history",base,(aid,))["status"]=="mixed-review-empty"
    assert invoke("history",base,(foreign,))==HOLD
    assert invoke("history",base,(aid,),who=subject,sid=session)==HOLD
    assert invoke("receipt","SELECT bfit_account.customer_initial_mixed_receipt(%s::uuid,%s::uuid,%s,%s) AS result",(aid,str(uuid4()),"b"*64,"c"*64))==HOLD
    assert invoke("writer","SELECT bfit_account.customer_journal_append(%s::uuid,%s::jsonb,%s::jsonb,false) AS result",(aid,"{}","[]"))==HOLD
    for patch in ("enabled=true","owner_pilot_enabled=true,owner_pilot_subject=restricted_trial_subject"):
        try:
            with db.transaction():
                db.execute("UPDATE bfit_account.customer_release_gate SET "+patch)
            raise AssertionError("exclusive admission constraint failed")
        except CheckViolation:pass
    with db.transaction(force_rollback=True):
        # Fictional rows with the exact non-partitioned table shape.
        h="c"*64
        for acct in (aid,foreign):
            db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES (%s,1,%s)",(acct,h))
            db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,1,%s,'{}')",(acct,h))
            db.execute("INSERT INTO bfit_training_candidate.initial_receipt(account_id,intent,fingerprint,digest) VALUES (%s,'fixture',%s,%s)",(acct,h,h))
            db.execute("INSERT INTO bfit_training_candidate.customer_journal VALUES (%s,1,'fixture-delete','{}',1,%s)",(acct,h))
            db.execute("INSERT INTO bfit_training_candidate.restore_review(account_id,review_digest,body,consumed) VALUES (%s,%s,'{}',true)",(acct,h))
        cred_a,cred_b="1"*64,"2"*64
        for cref,acct,subj,ss in ((cred_a,aid,A,S),(cred_b,foreign,subject,session)):
            db.execute("INSERT INTO bfit_customer_state.credential(ref,account,subject,session,generation,issued_at,expires_at,local_until,state,nonce,ciphertext) VALUES(%s,%s,%s,%s,0,1,61,121,'ready',%s,%s)",(cref,acct,subj,ss,b"0"*12,b"1"*17))
        job=str(uuid4())
        def deletion(args,approval="a"*64,who=A,sid=S):
            t=one(db,"SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS result")
            db.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(dict(sub=who,session_id=sid,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",role="authenticated",is_anonymous=False,iat=t-1,exp=t+240)),))
            db.execute("SELECT set_config('bfit.restricted_trial_approval',%s,true)",(approval,))
            db.execute("SET SESSION AUTHORIZATION bfit_restricted_deletion_login")
            try:
                db.execute("SET LOCAL ROLE bfit_deletion_job_gateway")
                return one(db,"SELECT bfit_account.customer_complete_reviewed_deletion_job(%s::uuid,%s::uuid,%s::uuid,%s,%s,%s,%s,%s) AS result",args)
            finally:
                db.execute("RESET ROLE")
                db.execute("RESET SESSION AUTHORIZATION")
                db.execute("SELECT set_config('bfit.restricted_trial_approval','',true)")
        s=invoke("control",control,inspect)
        args=(job,aid,A,s["identityRevision"]+1,s["consentRevision"]+1,s["epoch"]+1,h,True)
        assert deletion(args)==HOLD
        fence=invoke("control",control,(aid,"request-deletion",s["identityRevision"],s["consentRevision"],s["epoch"],True))
        assert fence["lifecycle"]=="deletion-review" and fence["enabled"] is False
        assert deletion(args,approval="b"*64)==HOLD
        assert deletion((job,foreign,subject,*args[3:]),who=subject,sid=session)==HOLD
        assert deletion((*args[:-1],False))==HOLD
        assert deletion((job,aid,A,s["identityRevision"],*args[4:]))==HOLD
        committed={"status":"reviewed-deletion-job-committed","jobId":job,"databaseComplete":True,"providerErasureComplete":False,"releaseAdmission":False}
        assert deletion(args)==committed
        assert deletion(args)==committed
        assert deletion((str(uuid4()),*args[1:]))==HOLD
        for table in lifecycle["TABLES"]:
            assert one(db,"SELECT count(*) AS result FROM bfit_training_candidate."+table+" WHERE account_id=%s",(aid,))==0
        for table in ("head","anchor","initial_receipt","customer_journal","restore_review"):
            assert one(db,"SELECT count(*) AS result FROM bfit_training_candidate."+table+" WHERE account_id=%s",(foreign,))==1
        assert one(db,"SELECT state='retired' AND nonce IS NULL AND ciphertext IS NULL AS result FROM bfit_customer_state.credential WHERE ref=%s",(cred_a,))
        assert one(db,"SELECT state='ready' AS result FROM bfit_customer_state.credential WHERE ref=%s",(cred_b,))
        assert one(db,"SELECT count(*) AS result FROM bfit_deletion_job.job")==1
        assert invoke("history",base,(aid,))==HOLD
        db.execute("SET LOCAL ROLE bfit_deletion_worker_gateway")
        try:
            observed=one(db,"SELECT bfit_account.customer_read_reviewed_deletion_job(%s::uuid) AS result",(job,))
            assert observed["state"]=="database-complete"
            assert not one(db,"SELECT bfit_account.customer_record_verified_revocation(%s::uuid,%s::uuid,%s::uuid,%s,%s,%s,%s,false) AS result",args[:-1])
        finally:db.execute("RESET ROLE")
        assert one(db,"SELECT state='database-complete' AS result FROM bfit_deletion_job.job WHERE job_id=%s",(job,))
        if os.environ.get("BFIT_CURRENT_TRIAL_LEDGER_FIXTURE")=="1":
            from .current_trial_backup_ledger_fixture import inventory as ledger_inventory,sign,review,clock
            from secrets import token_bytes
            key=token_bytes(32)
            now=clock(db)
            record=dict(scope="fictional-nonpartitioned-trial-v1",generation=2,issuedAt=now,expiresAt=now+120000,**ledger_inventory(db))
            raw,tag=sign(record,key)
            def verify(r=raw,t=tag,secret=key,generation=2):
                return review(db,r,t,key=secret,expected_generation=generation)
            assert verify()=="fictional-ledger-reviewed"
            assert verify(secret=token_bytes(32))=="ledger-hold"
            assert verify(generation=3)=="ledger-hold"
            assert verify(raw+b" ")=="ledger-hold"
            stale,stale_tag=sign(dict(record,generation=1),key)
            assert verify(stale,stale_tag)=="ledger-hold"
            expired,expired_tag=sign(dict(record,issuedAt=now-120001,expiresAt=now-1),key)
            assert verify(expired,expired_tag)=="ledger-hold"
            omitted,omitted_tag=sign(dict(record,jobs=[]),key)
            assert verify(omitted,omitted_tag)=="inventory-hold"
            with db.transaction(force_rollback=True):
                db.execute("DELETE FROM bfit_deletion_job.job WHERE account_id=%s",(aid,))
                assert verify()=="inventory-hold"
            with db.transaction(force_rollback=True):
                db.execute("UPDATE bfit_account.identity SET revision=revision-1 WHERE account_id=%s",(aid,))
                assert verify()=="inventory-hold"
            with db.transaction(force_rollback=True):
                db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES (%s,1,%s)",(aid,h))
                assert verify()=="resurrection-hold"
            # The live issuance fence must reject normal attempts to revive
            # a retired credential. A logical restore can load preexisting
            # rows before post-data triggers are recreated, so independently
            # rehearse that historical image inside this disposable savepoint.
            from psycopg.errors import InsufficientPrivilege
            try:
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE bfit_customer_state.credential SET state='ready',nonce=%s,ciphertext=%s WHERE ref=%s",(b"0"*12,b"1"*17,cred_a))
                raise AssertionError("retired credential reactivation accepted")
            except InsufficientPrivilege as e:
                assert e.diag.message_primary=="credential retired"
            with db.transaction(force_rollback=True):
                assert one(db,"SELECT current_database()='bfit_synthetic' AND current_user='bfit_fixture' AS result")
                db.execute("ALTER TABLE bfit_customer_state.credential DISABLE TRIGGER credential_issuance_fence")
                db.execute("UPDATE bfit_customer_state.credential SET state='ready',nonce=%s,ciphertext=%s WHERE ref=%s",(b"0"*12,b"1"*17,cred_a))
                db.execute("ALTER TABLE bfit_customer_state.credential ENABLE TRIGGER credential_issuance_fence")
                assert one(db,"SELECT tgenabled='O' AS result FROM pg_trigger WHERE tgrelid='bfit_customer_state.credential'::regclass AND tgname='credential_issuance_fence'")
                assert verify()=="credential-hold"
            assert one(db,"SELECT tgenabled='O' AS result FROM pg_trigger WHERE tgrelid='bfit_customer_state.credential'::regclass AND tgname='credential_issuance_fence'")
            assert verify()=="fictional-ledger-reviewed"
            assert one(db,"SELECT state='ready' AS result FROM bfit_customer_state.credential WHERE ref=%s",(cred_b,))
            print("BFIT_CURRENT_TRIAL_SIGNED_LEDGER_PASS; exact six-table schema, current signed job and fence, trusted generation and freshness, omissions, stale ledger, revived training and credential denied; fictional only")
        print("BFIT_NONPARTITIONED_TRIAL_DELETION_ROLLBACK_PASS; exact six training/review tables, scoped credential retirement, durable one-job retry, foreign/wrong approval/active denial; provider revocation not claimed")
    db.execute("UPDATE bfit_account.customer_release_gate SET restricted_trial_expires=clock_timestamp()-interval '1 second'")
    assert invoke("control",lookup)==HOLD
    assert invoke("history",base,(aid,))==HOLD
    db.execute("UPDATE bfit_account.customer_release_gate SET restricted_trial_expires=clock_timestamp()+interval '25 hours'")
    assert invoke("control",lookup)==HOLD
    db.execute("UPDATE bfit_account.customer_release_gate SET restricted_trial_expires=clock_timestamp()+interval '1 hour'")
    db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
    assert invoke("control",lookup)==HOLD
    assert invoke("history",base,(aid,))==HOLD
    db.execute("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=false")
    assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
    print("BFIT_RESTRICTED_TRIAL_GATE_ROLLBACK_PASS; actual restricted login identities, existing owner path, exact trial scope, enrollment denial, expiry and revoked session, exclusive gates; disposable rollback only")

def prepare_hosted_operator(db,wrapper):
    from psycopg import sql
    assert one(db,"SELECT current_database()='bfit_synthetic' AND current_user='bfit_fixture' AS result")
    for role in ("postgres","supabase_admin"):
        assert not one(db,"SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=%s) AS result",(role,))
    db.execute("CREATE ROLE postgres LOGIN NOSUPERUSER CREATEROLE BYPASSRLS")
    db.execute("CREATE ROLE supabase_admin NOLOGIN SUPERUSER")
    # Transfer only fixture-owned baseline objects, retaining all existing
    # restricted function owners and ACLs. This models the observed host.
    prepare_hosted_state(db)
    db.execute("GRANT CREATE ON DATABASE bfit_synthetic TO postgres")
    for schema in ("bfit_account","bfit_training_candidate","bfit_customer_state"):
        db.execute(sql.SQL("ALTER SCHEMA {} OWNER TO postgres").format(sql.Identifier(schema)))
        for t in db.execute("SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=%s AND c.relkind='r' AND c.relowner='bfit_fixture'::regrole",(schema,)).fetchall():
            db.execute(sql.SQL("ALTER TABLE {}.{} OWNER TO postgres").format(sql.Identifier(schema),sql.Identifier(t["relname"])))
        for f in db.execute("SELECT p.oid::regprocedure::text AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=%s AND p.proowner='bfit_fixture'::regrole",(schema,)).fetchall():
            db.execute("ALTER FUNCTION "+f["sig"]+" OWNER TO postgres")
    db.execute("GRANT USAGE ON SCHEMA auth TO postgres")
    db.execute("GRANT SELECT,UPDATE,REFERENCES ON auth.users,auth.sessions TO postgres")
    for role in wrapper["OWNERS"]:
        db.execute("GRANT "+role+" TO supabase_admin WITH ADMIN TRUE, INHERIT FALSE, SET FALSE")
        db.execute("GRANT "+role+" TO postgres WITH ADMIN TRUE, INHERIT FALSE, SET FALSE GRANTED BY supabase_admin")
    db.execute("SET LOCAL SESSION AUTHORIZATION postgres")
    for role in wrapper["PERSIST"]:
        db.execute("GRANT "+role+" TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres")
    assert one(db,"SELECT NOT rolsuper AND rolcreaterole AND rolbypassrls AS result FROM pg_roles WHERE rolname=current_user")

def check_hosted_operator(db):
    # All role changes are contained by this disposable transaction. Model
    # the observed provider memberships, not a superuser migration operator.
    from psycopg import sql
    wrapper=runpy.run_path(str(ROOT.parents[1]/"build-hosted-core-trial-extension-review.py"))
    with db.transaction(force_rollback=True):
        prepare_hosted_operator(db,wrapper)
        candidate=wrapper["build"]()
        assert candidate.startswith("BEGIN;\n") and candidate.endswith("\nROLLBACK;\n")
        with db.transaction(force_rollback=True):
            db.execute(candidate[len("BEGIN;\n"):-len("\nROLLBACK;\n")])
            assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
            assert one(db,"SELECT to_regclass('bfit_training_candidate.customer_journal') IS NOT NULL AS result")
            for role in wrapper["OWNERS"]:
                assert not one(db,"SELECT pg_has_role('postgres',%s,'SET') OR has_schema_privilege(%s,'bfit_account','CREATE') AS result",(role,role))
            lifecycle=runpy.run_path(str(ROOT.parents[1]/"build-nonpartitioned-lifecycle-review.py"))
            review=lifecycle["build_hosted_operator"]()
            assert review.startswith("BEGIN;\n") and review.endswith("\nROLLBACK;\n")
            db.execute(review[len("BEGIN;\n"):-len("\nROLLBACK;\n")])
            assert one(db,"SELECT to_regclass('bfit_deletion_job.job') IS NOT NULL AS result")
            assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
            for role,schema in lifecycle["HOSTED_OWNERS"].items():
                assert not one(db,"SELECT pg_has_role('postgres',%s,'SET') OR pg_has_role('postgres',%s,'USAGE') OR has_schema_privilege(%s,%s,'CREATE') AS result",(role,role,role,schema))
            print("BFIT_HOSTED_LIFECYCLE_OPERATOR_ROLLBACK_PASS; non-superuser operator, exact protected state and six-table lifecycle, temporary owner privileges removed, all gates dormant")
        assert one(db,"SELECT to_regclass('bfit_training_candidate.customer_journal') IS NULL AND to_regprocedure('bfit_account.customer_trial_scope_matches(uuid,uuid)') IS NULL AS result")
        assert one(db,"SELECT to_regnamespace('bfit_deletion_job') IS NULL AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_deletion_%%' OR rolname LIKE 'bfit_reviewed_deletion_%%' OR rolname LIKE 'bfit_partition_%%' OR rolname='bfit_credential_issuer_guard') AS result")
    assert one(db,"SELECT current_user='bfit_fixture' AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('postgres','supabase_admin')) AS result")
    print("BFIT_HOSTED_OPERATOR_EXTENSION_ROLLBACK_PASS; exact hosted function fingerprints, non-superuser operator, temporary grants restored, no activation or provider access")

def prepare_baseline(db):
    assert one(db,"SELECT current_database()='bfit_synthetic' AND to_regnamespace('bfit_account') IS NULL AS result")
    db.execute("CREATE ROLE anon NOLOGIN")
    db.execute("CREATE ROLE authenticated NOLOGIN")
    # Model the existing Supabase API role in this disposable database;
    # dormant state SQL explicitly revokes it and checks its privileges.
    db.execute("CREATE ROLE authenticator NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION")
    db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
    db.execute("CREATE SCHEMA auth")
    db.execute("""CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
      AS $test$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $test$""")
    db.execute("""CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $test$ SELECT (auth.jwt()->>'sub')::uuid $test$""")
    db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,role text,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
    db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
    db.execute((ROOT/"20261208000100_account_identity.sql").read_text())
    db.execute("CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY)")
    db.execute("INSERT INTO auth.users VALUES (%s,'fixture-customer@example.invalid','authenticated',now(),false,NULL,NULL),(%s,'bfit-qa-test@example.com','authenticated',now(),false,NULL,NULL)",(A,B))
    db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
    db.execute((ROOT/"20261208000200_account_enrollment.sql").read_text())
    db.execute("CREATE ROLE bfit_training_controller NOLOGIN NOINHERIT NOBYPASSRLS")
    db.execute("CREATE SCHEMA bfit_training_candidate")
    db.execute("CREATE TABLE bfit_training_candidate.consent(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,enabled boolean NOT NULL DEFAULT false,revision bigint NOT NULL,epoch bigint NOT NULL)")
    db.execute("ALTER TABLE bfit_training_candidate.consent ENABLE ROW LEVEL SECURITY")
    db.execute("ALTER TABLE bfit_training_candidate.consent FORCE ROW LEVEL SECURITY")
    db.execute("REVOKE ALL ON bfit_training_candidate.consent FROM PUBLIC,anon,authenticated,service_role")
    db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_controller")
    db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision),UPDATE(lifecycle,revision) ON bfit_account.identity TO bfit_training_controller")
    db.execute("GRANT SELECT,INSERT(account_id,enabled,revision,epoch),UPDATE(enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_controller")
    identity_pred="auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid"
    db.execute("CREATE POLICY controller_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_controller USING ("+identity_pred+")")
    db.execute("CREATE POLICY controller_identity_update ON bfit_account.identity FOR UPDATE TO bfit_training_controller USING ("+identity_pred+") WITH CHECK ("+identity_pred+")")
    consent_pred="account_id=nullif(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid)"
    db.execute("CREATE POLICY controller_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_controller USING ("+consent_pred+")")
    db.execute("CREATE POLICY controller_consent_update ON bfit_training_candidate.consent FOR UPDATE TO bfit_training_controller USING ("+consent_pred+") WITH CHECK ("+consent_pred+")")
    db.execute("CREATE POLICY controller_consent_initialize ON bfit_training_candidate.consent FOR INSERT TO bfit_training_controller WITH CHECK ("+consent_pred+" AND enabled IS FALSE AND revision=0 AND epoch=1 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.lifecycle='active' AND i.revision=1))")
    db.execute("CREATE ROLE bfit_training_linker NOLOGIN NOINHERIT NOBYPASSRLS")
    db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_linker")
    db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_linker")
    db.execute("CREATE POLICY linker_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_linker USING ("+identity_pred+")")
    db.execute("GRANT SELECT ON bfit_training_candidate.consent TO bfit_training_linker")
    db.execute("CREATE POLICY linker_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_linker USING ("+consent_pred+")")
    db.execute("CREATE TABLE bfit_training_candidate.head(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,revision bigint NOT NULL CHECK(revision>=1),generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),digest text NOT NULL)")
    db.execute("CREATE TABLE bfit_training_candidate.anchor(account_id uuid REFERENCES bfit_training_candidate.head,revision bigint NOT NULL,digest text NOT NULL,body jsonb NOT NULL,event_revision bigint,PRIMARY KEY(account_id,revision))")
    db.execute("CREATE TABLE bfit_training_candidate.initial_receipt(account_id uuid PRIMARY KEY REFERENCES bfit_training_candidate.head,revision bigint NOT NULL DEFAULT 1 CHECK(revision=1),intent text NOT NULL,fingerprint text NOT NULL,digest text NOT NULL,FOREIGN KEY(account_id,revision) REFERENCES bfit_training_candidate.anchor)")
    for table in ("head","anchor","initial_receipt"):
        name="bfit_training_candidate."+table
        db.execute("ALTER TABLE "+name+" ENABLE ROW LEVEL SECURITY")
        db.execute("ALTER TABLE "+name+" FORCE ROW LEVEL SECURITY")
        db.execute("REVOKE ALL ON "+name+" FROM PUBLIC,anon,authenticated,service_role")
        db.execute("GRANT SELECT,INSERT ON "+name+" TO bfit_training_linker")
        pred=consent_pred.replace("consent.account_id",table+".account_id")
        db.execute("CREATE POLICY linker_read ON "+name+" FOR SELECT TO bfit_training_linker USING ("+pred+(" AND revision=1" if table=="anchor" else "")+")")
        db.execute("CREATE POLICY linker_insert ON "+name+" FOR INSERT TO bfit_training_linker WITH CHECK ("+pred+" AND revision=1"+(" AND generation=0" if table=="head" else "")+")")
    db.execute("CREATE ROLE bfit_training_writer NOLOGIN NOINHERIT NOBYPASSRLS")
    db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_writer")
    db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_writer")
    db.execute("CREATE POLICY writer_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_writer USING ("+identity_pred+")")
    db.execute("CREATE TABLE bfit_training_candidate.event(account_id uuid REFERENCES bfit_training_candidate.head,revision bigint NOT NULL CHECK(revision>=2),intent text NOT NULL,base_digest text NOT NULL,next_digest text NOT NULL,fingerprint text NOT NULL,body jsonb NOT NULL,PRIMARY KEY(account_id,revision),UNIQUE(account_id,intent))")
    db.execute("ALTER TABLE bfit_training_candidate.event ADD UNIQUE(account_id,revision,next_digest)")
    db.execute("ALTER TABLE bfit_training_candidate.anchor ADD FOREIGN KEY(account_id,event_revision,digest) REFERENCES bfit_training_candidate.event(account_id,revision,next_digest)")
    db.execute("ALTER TABLE bfit_training_candidate.event ENABLE ROW LEVEL SECURITY")
    db.execute("ALTER TABLE bfit_training_candidate.event FORCE ROW LEVEL SECURITY")
    db.execute("REVOKE ALL ON bfit_training_candidate.event FROM PUBLIC,anon,authenticated,service_role")
    db.execute("GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.event TO bfit_training_writer")
    db.execute("GRANT INSERT ON bfit_training_candidate.event,bfit_training_candidate.anchor TO bfit_training_writer")
    db.execute("GRANT UPDATE(revision,digest) ON bfit_training_candidate.head TO bfit_training_writer")
    for table in ("consent","head","anchor","event"):
        name="bfit_training_candidate."+table
        pred=consent_pred.replace("consent.account_id",table+".account_id")
        db.execute("CREATE POLICY writer_read ON "+name+" FOR SELECT TO bfit_training_writer USING ("+pred+")")
        if table in ("anchor","event"):db.execute("CREATE POLICY writer_insert ON "+name+" FOR INSERT TO bfit_training_writer WITH CHECK ("+pred+")")
        if table=="head":db.execute("CREATE POLICY writer_update ON "+name+" FOR UPDATE TO bfit_training_writer USING ("+pred+") WITH CHECK ("+pred+")")
    bundle=runpy.run_path(str(ROOT.parents[1]/"build-customer-disabled-deployment.py"))["build"]()
    db.execute(bundle)
    assert db.execute("SELECT enabled FROM bfit_account.customer_release_gate WHERE singleton").fetchone()["enabled"] is False
    print("BFIT_CUSTOMER_DISABLED_DEPLOYMENT_BUNDLE_PASS; customer_gate=false; hosted_shape_fk=true; no_api_grants=true")

    # Install the exact existing owner-only function definitions in the
    # disposable baseline; omit only the provider-specific operator/hash
    # wrapper, which is not simulated by the CI superuser.
    owner=(ROOT.parents[1]/"customer-owner-pilot-gate-review.sql").read_text()
    db.execute(owner[owner.index("ALTER TABLE bfit_account.customer_release_gate"):owner.index("DO $postflight$")])

def main():
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    ext=runpy.run_path(str(ROOT.parents[1]/"build-customer-dormant-core-extension.py"))
    with connect() as db,db.transaction(force_rollback=True):
        prepare_baseline(db)
        check_hosted_operator(db)
        before=one(db,"SELECT count(*) AS result FROM bfit_training_candidate.head")
        with db.transaction(force_rollback=True):
            db.execute(ext["build"]())
            assert one(db,"SELECT count(*) AS result FROM bfit_training_candidate.head")==before
            assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
            for gateway,sigs in ext["GRANTS"].items():
                for sig in sigs:
                    qualified="bfit_account."+sig
                    for role in ext["GRANTS"]:
                        assert one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,qualified))==(role==gateway)
                    for role in ("anon","authenticated","service_role","authenticator"):
                        assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,qualified))
            db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
            assert one(db,"SELECT bfit_account.customer_mixed_review_base(%s::uuid) AS result",(A,))==HOLD
            assert one(db,"SELECT bfit_account.customer_journal_read(%s::uuid) AS result",(A,))==HOLD
            db.execute("RESET ROLE")
            for gateway in ext["GRANTS"]:
                assert not one(db,"SELECT has_table_privilege(%s,'bfit_training_candidate.customer_journal','SELECT,INSERT,UPDATE,DELETE') AS result",(gateway,))
            check_trial(db)
        assert one(db,"SELECT to_regclass('bfit_training_candidate.customer_journal') IS NULL AND to_regprocedure('bfit_account.customer_mixed_origin(uuid)') IS NULL AS result")
        assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
    print("BFIT_DORMANT_CORE_EXTENSION_ROLLBACK_PASS; exact pinned core sources, narrow gateway grants, default-off, rollback, no provider access")

# A separate CI job exercises an actual commit and reconnect on a disposable
# loopback PG17 service. No deployment or commit-capable provider artifact.
def check_durable_install():
    from hashlib import sha256
    from psycopg import Error,sql
    from uuid import UUID
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    wrapper=runpy.run_path(str(ROOT.parents[1]/"build-hosted-core-trial-extension-review.py"))
    lifecycle=runpy.run_path(str(ROOT.parents[1]/"build-nonpartitioned-lifecycle-review.py"))
    def body(review):
        assert review.startswith("BEGIN;\n") and review.endswith("\nROLLBACK;\n")
        assert "COMMIT;" not in review
        return review[len("BEGIN;\n"):-len("\nROLLBACK;\n")]
    install=body(wrapper["build"]())+"\n"+body(lifecycle["build_hosted_operator"]())
    fixed_tables=(
        ("auth","users"),("auth","sessions"),("bfit_account","identity"),
        ("bfit_training_candidate","consent"),("bfit_training_candidate","head"),
        ("bfit_training_candidate","anchor"),("bfit_training_candidate","initial_receipt"),
        ("bfit_training_candidate","event"),("bfit_training_candidate","restore_review"),
        ("bfit_customer_state","credential"),("bfit_customer_state","confirmation"),
        ("bfit_customer_state","pkce_flow"),
    )
    def snapshot(db):
        rows={}
        for schema,table in fixed_tables:
            q=sql.SQL("SELECT count(*) AS n, md5(coalesce(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY to_jsonb(t)::text COLLATE \"C\"),'')) AS digest FROM {}.{} t").format(sql.Identifier(schema),sql.Identifier(table))
            rows[(schema,table)]=db.execute(q).fetchone()
        return rows
    def logins(db):
        return db.execute("SELECT rolname FROM pg_roles WHERE rolcanlogin ORDER BY rolname").fetchall()
    def dormant(db):
        assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AND restricted_trial_subject IS NULL AND restricted_trial_account IS NULL AND restricted_trial_approval_digest IS NULL AND restricted_trial_expires IS NULL AS result FROM bfit_account.customer_release_gate WHERE singleton")
        assert one(db,"SELECT count(*)=2 AS result FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE (n.nspname,c.relname) IN (('bfit_training_candidate','customer_journal'),('bfit_deletion_job','job')) AND c.relrowsecurity AND c.relforcerowsecurity")
        assert one(db,"SELECT NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role'),('authenticator')) r(name) WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%%' AND has_function_privilege(r.name,p.oid,'EXECUTE')) AS result")
        for role in wrapper["OWNERS"]:
            assert not one(db,"SELECT pg_has_role('postgres',%s,'SET') OR has_schema_privilege(%s,'bfit_account','CREATE') AS result",(role,role))
        for role,schema in lifecycle["HOSTED_OWNERS"].items():
            assert not one(db,"SELECT pg_has_role('postgres',%s,'SET') OR pg_has_role('postgres',%s,'USAGE') OR has_schema_privilege(%s,%s,'CREATE') AS result",(role,role,role,schema))
    acct=str(UUID("32323232-3232-4232-8232-323232323232"))
    h="a"*64
    with connect() as db,db.transaction():
        prepare_baseline(db)
        db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s)",(acct,A))
        db.execute("INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch) VALUES (%s,false,0,1)",(acct,))
        db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES (%s,1,%s)",(acct,h))
        db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,1,%s,'{}')",(acct,h))
        db.execute("INSERT INTO bfit_training_candidate.initial_receipt(account_id,intent,fingerprint,digest) VALUES (%s,'fixture',%s,%s)",(acct,h,h))
        prepare_hosted_operator(db,wrapper)
    with connect() as db:
        assert one(db,"SELECT current_user='bfit_fixture' AND to_regclass('bfit_training_candidate.customer_journal') IS NULL AND to_regnamespace('bfit_deletion_job') IS NULL AS result")
        before=snapshot(db)
        assert before[("bfit_training_candidate","head")]["n"]==1
        prior_logins=logins(db)
        with db.transaction():
            db.execute("SET LOCAL SESSION AUTHORIZATION postgres")
            db.execute(install)
            dormant(db)
    # New connection, no inherited local transaction state. Verify persistence,
    # no new login lanes, prior data byte-equivalence, and duplicate install denial.
    with connect() as db:
        assert snapshot(db)==before and logins(db)==prior_logins
        dormant(db)
        try:
            with db.transaction():
                db.execute("SET LOCAL SESSION AUTHORIZATION postgres")
                db.execute(install)
        except Error:
            pass
        else:
            raise AssertionError("repeat installation was not denied")
    with connect() as db:
        dormant(db)
        assert snapshot(db)==before and logins(db)==prior_logins
    print("BFIT_DURABLE_DORMANT_INSTALL_PASS; committed disposable PG17; new connection; original row digests and login roles preserved; repeated installation denied; no hosted access; SQL body SHA256="+sha256(install.encode()).hexdigest())

if __name__=="__main__":
    if os.environ.get("BFIT_DURABLE_INSTALL_FIXTURE")=="1":check_durable_install()
    else:main()
