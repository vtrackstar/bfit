"""CI-only owner request and independently approved operator deletion.
No live operator access or account deletion."""
import os,json
from pathlib import Path
from psycopg.errors import InsufficientPrivilege
from .test_provider_sandbox_schema import A,B,X,Y
from .test_private_session_fence_fixture import S
P="bfit_training_candidate"
def qualify_operator_erasure(db):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    root=Path(__file__).resolve().parents[1]/"provider-sandbox"
    with db.transaction(force_rollback=True):
        db.execute("SELECT set_config('bfit.training_subject','',true),set_config('bfit.training_account','',true)")
        db.execute((root/"candidates/mixed_operator_erasure_fixture.sql").read_text())
        source=(root/"bfit_admitted_qa_deletion_request-applied-20261210082430.sql").read_text()
        body=source[source.index("CREATE OR REPLACE FUNCTION"):source.index("RESET ROLE;")]
        # Separate private receipt existence check prevents QA request
        # cancellation from resurrecting an already erased history.
        db.execute("""CREATE FUNCTION bfit_account.fixture_erasure_done(a uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        DECLARE found_receipt boolean;
        BEGIN
          IF a::text IS DISTINCT FROM current_setting('bfit.training_account',true) OR coalesce(current_setting('bfit.erasure_account',true),'')<>'' THEN RETURN true;END IF;
          PERFORM set_config('bfit.erasure_account',a::text,true);
          SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt WHERE account_id=a) INTO found_receipt;
          PERFORM set_config('bfit.erasure_account','',true);
          RETURN found_receipt;
        END;$$""")
        db.execute("REVOKE ALL ON FUNCTION bfit_account.fixture_erasure_done(uuid) FROM PUBLIC,anon,authenticated,service_role")
        db.execute("GRANT CREATE ON SCHEMA bfit_account TO bfit_training_eraser; ALTER FUNCTION bfit_account.fixture_erasure_done(uuid) OWNER TO bfit_training_eraser; REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_eraser")
        db.execute("GRANT EXECUTE ON FUNCTION bfit_account.fixture_erasure_done(uuid) TO bfit_training_controller")
        anchor="p_operation='cancel-qa-deletion' AND life='deletion-review' AND NOT enabled_now THEN"
        assert body.count(anchor)==1
        db.execute(body.replace(anchor,anchor.replace(" THEN"," AND NOT bfit_account.fixture_erasure_done(p_account) THEN")))
        db.execute("REVOKE ALL ON FUNCTION bfit_account.control_admitted(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role")
        db.execute("GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_training_controller; GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller; ALTER FUNCTION bfit_account.control_admitted(uuid,text,bigint,bigint,bigint,boolean) OWNER TO bfit_training_controller; REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller")
        db.execute("GRANT EXECUTE ON FUNCTION bfit_account.control_admitted(uuid,text,bigint,bigint,bigint,boolean) TO authenticated")
        sec=db.execute("SELECT floor(extract(epoch from clock_timestamp()))::bigint").fetchone()[0]
        claims=dict(sub=A,session_id=S,role="authenticated",aud="authenticated",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",is_anonymous=False,iat=sec,exp=sec+120)
        db.execute("SELECT set_config('request.jwt.claim.sub',%s,true),set_config('request.jwt.claims',%s,true)",(A,json.dumps(claims)))
        def control(op,rev,account=X):
            db.execute("SET LOCAL ROLE authenticated")
            try:return db.execute("SELECT bfit_account.control_admitted(%s,%s,%s,%s,%s,true)",(account,op,rev,rev,rev)).fetchone()[0]
            finally:db.execute("RESET ROLE")
        def erase(account=X,d="a"*64,explicit=True,role="bfit_fixture_erasure_operator"):
            db.execute("SET LOCAL ROLE "+role)
            try:return db.execute("SELECT bfit_mixed_erasure_fixture.erase(%s,%s,2,2,2,%s)",(account,d,explicit)).fetchone()[0]
            finally:db.execute("RESET ROLE")
        tables=("restore_review","initial_receipt","anchor","event","head")
        def data(account):
            return {t:db.execute("SELECT to_jsonb(v) FROM "+P+"."+t+" v WHERE account_id=%s ORDER BY to_jsonb(v)::text",(account,)).fetchall() for t in tables}
        hold=dict(status="review-required",releaseAdmission=False)
        baseline=data(X);rival=data(Y)
        assert erase()==hold and control("request-deletion",1,Y)==hold
        assert control("request-deletion",1)["lifecycle"]=="deletion-review"
        with db.transaction(force_rollback=True):
            assert control("cancel-qa-deletion",2)["lifecycle"]=="paused"
        assert erase()==hold and data(X)==baseline
        db.execute("INSERT INTO bfit_mixed_erasure_fixture.review VALUES (%s,%s,2,2,2,true,true,true,clock_timestamp()+interval '5 minutes')",(X,"a"*64))
        assert erase()==hold
        db.execute("UPDATE bfit_mixed_erasure_fixture.review SET retention_hold=false")
        assert erase(explicit=False)==hold and erase(d="b"*64)==hold and erase(account=Y)==hold
        for role in ("authenticated","anon","service_role"):
            try:
                with db.transaction():
                    db.execute("SET LOCAL ROLE "+role)
                    db.execute("SELECT bfit_mixed_erasure_fixture.erase(%s,%s,2,2,2,true)",(X,"a"*64))
            except InsufficientPrivilege:pass
            else:raise AssertionError("client operator authority")
        # Exception after earlier deletes must undo the entire erasure.
        with db.transaction(force_rollback=True):
            db.execute("CREATE FUNCTION bfit_account.fixture_interrupt_erase() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture interruption' USING ERRCODE='P0001'; END; $$")
            db.execute("CREATE TRIGGER fixture_interrupt_erase BEFORE DELETE ON "+P+".head FOR EACH ROW EXECUTE FUNCTION bfit_account.fixture_interrupt_erase()")
            assert erase()==hold and data(X)==baseline
        assert data(X)==baseline and data(Y)==rival
        receipt=erase()
        assert receipt["status"]=="fictional-training-erased" and receipt["completeAccountDeletion"] is False and receipt["counts"]=={t:len(baseline[t]) for t in tables}
        assert all(not v for v in data(X).values()) and data(Y)==rival
        assert erase()["status"]=="replay-noop" and control("cancel-qa-deletion",2)==hold
        assert db.execute("SELECT enabled,revision,epoch FROM "+P+".consent WHERE account_id=%s",(X,)).fetchone()==(False,2,2)
    print("MIXED_OPERATOR_ERASURE_PASS; owner_request=true; separate_operator=true; retention_hold=true; atomic_rollback=true; cancel_after_erase_denied=true; synthetic_only=true")
