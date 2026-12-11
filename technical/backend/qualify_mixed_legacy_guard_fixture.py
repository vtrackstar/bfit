"""Local synthetic qualification of staged full migration. No hosted change."""
import hashlib,json
from .advanced_shared_deployment_gate_fixture import local
from .mixed_legacy_guard_package import SPECS,definition,replacement,package as lifecycle_package
from .build_mixed_sql_package import package as core_package
from .test_provider_sandbox_schema import A,B,X,Y
P="bfit_training_candidate"
def install_baseline(db):
    local(db)
    for name,(_,sig,owner) in SPECS.items():
        fn="bfit_account."+name+"("+sig+")"
        db.execute(definition(name)[0])
        db.execute("REVOKE ALL ON FUNCTION "+fn+" FROM PUBLIC,anon,authenticated,service_role")
        db.execute("GRANT CREATE ON SCHEMA bfit_account TO "+owner)
        db.execute("ALTER FUNCTION "+fn+" OWNER TO "+owner)
        db.execute("REVOKE CREATE ON SCHEMA bfit_account FROM "+owner)
        db.execute("GRANT EXECUTE ON FUNCTION "+fn+" TO authenticated")
    db.execute("GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_training_controller")
def legacy_catalog(db):
    return {n:db.execute("SELECT prosrc,pg_get_userbyid(proowner),proacl::text,proconfig,prosecdef FROM pg_proc WHERE oid=%s::regprocedure",("bfit_account."+n+"("+s[1]+")",)).fetchone() for n,s in SPECS.items()}
def qualify_full_package(db):
    local(db)
    def data():
        return {t:db.execute("SELECT to_jsonb(v) FROM "+P+"."+t+" v ORDER BY to_jsonb(v)::text").fetchall() for t in ("head","event","anchor","consent","initial_receipt","restore_review","erasure_receipt")}
    before=data();original=legacy_catalog(db);core,core_reverse=core_package();guards,guards_reverse=lifecycle_package()
    with db.transaction(force_rollback=True):
        db.execute(core+"\n"+guards)
        assert data()==before
        staged=legacy_catalog(db)
        for n in SPECS:
            assert staged[n][0]==replacement(n)[1] and staged[n][1:]==original[n][1:]
        assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
        assert db.execute("SELECT count(*) FROM bfit_mixed_erasure_fixture.review").fetchone()[0]==0
        assert db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring").fetchone()[0]==0
        db.execute(guards_reverse+"\n"+core_reverse)
        assert data()==before and legacy_catalog(db)==original
        assert db.execute("SELECT count(*) FROM pg_namespace WHERE nspname IN ('bfit_mixed_key_fixture','bfit_mixed_gate_fixture','bfit_mixed_erasure_fixture')").fetchone()[0]==0
    assert data()==before and legacy_catalog(db)==original
    # A semantically harmless source change still blocks package install.
    name="read_admitted_qa_history"
    with db.transaction(force_rollback=True):
        db.execute(definition(name)[0].replace("DECLARE sub uuid;","DECLARE sub uuid; /* fixture drift */"))
        try:
            with db.transaction():db.execute(guards)
        except Exception as exc:
            assert "reviewed native baseline mismatch" in str(exc)
        else:raise AssertionError("source drift admitted")
    print("MIXED_FULL_PACKAGE_REHEARSAL_PASS; forward="+hashlib.sha256((core+"\n"+guards).encode()).hexdigest()+"; reverse="+hashlib.sha256((guards_reverse+"\n"+core_reverse).encode()).hexdigest()+"; legacy_acl_preserved=true; source_drift_denied=true; synthetic_only=true")
def legacy_calls(db,revision,digest,raw):
    local(db)
    db.execute("SET LOCAL ROLE authenticated")
    try:
        return [
            db.execute("SELECT bfit_account.read_admitted_qa_history(%s)",(X,)).fetchone()[0],
            db.execute("SELECT bfit_account.export_admitted_qa_history(%s,1,1,1,true)",(X,)).fetchone()[0],
            db.execute("SELECT bfit_account.review_admitted_qa_restore(%s,'preview',1,1,1,%s,%s,%s,%s,NULL,false)",(X,revision,digest,B,"a"*64)).fetchone()[0],
            db.execute("SELECT bfit_account.append_admitted_qa_history(%s,%s,%s,%s,1,1,1,%s,true)",(X,B,revision,digest,raw)).fetchone()[0],
        ]
    finally:db.execute("RESET ROLE")
