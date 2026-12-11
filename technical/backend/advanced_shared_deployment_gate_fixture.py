"""Disposable PG17-only migration rehearsal. No hosted deployment.
Apply only to existing qualified local fixture functions; compare exact bodies
before replacing and reverse without CASCADE. Never remove mixed privacy paths
while mixed history exists."""
import os
from pathlib import Path
from psycopg.errors import InsufficientPrivilege
from .test_provider_sandbox_schema import A,B,X,Y
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox/candidates"
SIGS={
"fixture_mixed_inventory":"uuid,bigint,bigint,bigint",
"fixture_mixed_export":"uuid,bigint,bigint,bigint,boolean",
"fixture_mixed_restore":"uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean",
"fixture_portable_append":"text,text,text",
}
def local(db):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
def install(db):
    local(db)
    db.execute((ROOT/"mixed_activation_gate_fixture.sql").read_text())
    for name,sig in SIGS.items():
        old=db.execute("SELECT pg_get_functiondef(%s::regprocedure)",("bfit_account."+name+"("+sig+")",)).fetchone()[0]
        aid="aid" if name=="fixture_portable_append" else "p_account"
        mode="write" if name in ("fixture_portable_append","fixture_mixed_restore") else "read"
        anchor=" PERFORM pg_advisory_xact_lock(hashtextextended("+aid+"::text,58241029));"
        if old.count(anchor)!=1:raise ValueError("migration source mismatch")
        new=old.replace(anchor,anchor+"\n IF NOT bfit_mixed_gate_fixture.allowed("+aid+",sub,'"+mode+"') THEN RETURN hold;END IF;")
        db.execute(new)
    # No rows: all four RPCs default deny, even if client consent is enabled.
def reverse(db):
    local(db)
    # Never drop readers, keys or functions while mixed history remains.
    # Caller is the isolated migration administrator, not API role.
    if db.execute("SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1')").fetchone()[0]:raise ValueError("retain mixed privacy paths")
    for name,sig in SIGS.items():
        db.execute("DROP FUNCTION public.bfit_"+name+"("+sig+")")
        db.execute("DROP FUNCTION bfit_account."+name+"("+sig+")")
    db.execute("DROP FUNCTION bfit_mixed_key_fixture.verify_append(text,text)")
    db.execute("DROP TABLE bfit_mixed_key_fixture.keyring")
    db.execute("DROP SCHEMA bfit_mixed_key_fixture")
    db.execute("REVOKE USAGE ON SCHEMA extensions FROM bfit_fixture_mixed_key_owner")
    db.execute("REVOKE EXECUTE ON FUNCTION extensions.hmac(bytea,bytea,text) FROM bfit_fixture_mixed_key_owner")
    db.execute("DROP ROLE bfit_fixture_mixed_key_owner")
    db.execute("DROP FUNCTION bfit_mixed_gate_fixture.allowed(uuid,uuid,text)")
    db.execute("DROP TABLE bfit_mixed_gate_fixture.admission")
    db.execute("DROP SCHEMA bfit_mixed_gate_fixture")
    db.execute("DROP ROLE bfit_fixture_mixed_gate_owner")
def qualify_gate(db,signed,submit):
    local(db)
    with db.transaction(force_rollback=True):
        install(db)
        hold=dict(status="review-required",releaseAdmission=False)
        def rpc(name,*params):
            db.execute("SET LOCAL ROLE authenticated")
            try:return db.execute("SELECT public.bfit_fixture_"+name+"("+",".join(["%s"]*len(params))+")",params).fetchone()[0]
            finally:db.execute("RESET ROLE")
        def read():return rpc("mixed_inventory",X,1,1,1)
        def export():return rpc("mixed_export",X,1,1,1,True)
        assert read()==hold and export()==hold and submit()==hold
        db.execute("INSERT INTO bfit_mixed_gate_fixture.admission(account_id,subject) VALUES (%s,%s)",(X,A))
        assert read()==hold and submit()==hold
        db.execute("UPDATE bfit_mixed_gate_fixture.admission SET read_enabled=true")
        baseline=read();assert baseline["status"]=="qa-inventory"
        assert export()["status"]=="qa-training-export" and submit()==hold
        assert rpc("mixed_inventory",Y,1,1,1)==hold
        try:
            with db.transaction():
                db.execute("SET LOCAL ROLE authenticated")
                db.execute("UPDATE bfit_mixed_gate_fixture.admission SET write_enabled=true")
        except InsufficientPrivilege:pass
        else:raise AssertionError("client gate mutation")
        db.execute("UPDATE bfit_mixed_gate_fixture.admission SET write_enabled=true")
        with db.transaction(force_rollback=True):
            assert submit()["status"]=="fixture-committed"
            db.execute("UPDATE bfit_mixed_gate_fixture.admission SET write_enabled=false")
            assert submit()==hold and read()["status"]=="qa-inventory" and export()["status"]=="qa-training-export"
            try:reverse(db)
            except ValueError:pass
            else:raise AssertionError("destructive reverse")
        assert read()==baseline
    print("MIXED_SQL_ACTIVATION_GATE_PASS; default_deny=true; separate_read_write=true; reverse_guard=true; synthetic_only=true")

def qualify_reverse(db):
    local(db)
    # Run only on an actually legacy-only fixture before first transition.
    def snapshot():
        return {t:db.execute("SELECT to_jsonb(v) FROM bfit_training_candidate."+t+" v ORDER BY to_jsonb(v)::text").fetchall() for t in ("head","anchor","event","initial_receipt","consent","restore_review","erasure_receipt")}
    before=snapshot()
    with db.transaction(force_rollback=True):
        install(db)
        reverse(db)
        assert snapshot()==before
        for name,sig in SIGS.items():
            assert db.execute("SELECT to_regprocedure(%s) IS NULL",("public.bfit_"+name+"("+sig+")",)).fetchone()[0]
        assert db.execute("SELECT to_regnamespace('bfit_mixed_gate_fixture') IS NULL AND to_regnamespace('bfit_mixed_key_fixture') IS NULL").fetchone()[0]
    assert snapshot()==before
    print("MIXED_SQL_REVERSE_PASS; untouched_legacy_history=true; no_cascade=true; synthetic_only=true")
