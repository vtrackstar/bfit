"""Actual disposable PG17 forward/reverse of staged core migration bytes.
Not provider deployment; excludes operator lifecycle package until qualified.
"""
from .advanced_shared_deployment_gate_fixture import local
from .build_mixed_sql_package import package,seal,SIGS
from .test_provider_sandbox_schema import A,X
import json
def qualify_package(db):
    local(db)
    def data():
        return {t:db.execute("SELECT to_jsonb(v) FROM bfit_training_candidate."+t+" v ORDER BY to_jsonb(v)::text").fetchall() for t in ("head","anchor","event","initial_receipt","consent","restore_review","erasure_receipt")}
    def acl():
        return (
            db.execute("SELECT n.nspname,x.grantor,x.grantee,x.privilege_type,x.is_grantable FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) x WHERE n.nspname IN ('auth','bfit_account','bfit_training_candidate','extensions','public') AND x.grantee NOT IN (SELECT oid FROM pg_roles WHERE rolname='bfit_fixture_mixed_key_owner') ORDER BY 1,2,3,4,5").fetchall(),
            db.execute("SELECT n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),pg_get_userbyid(p.proowner),p.prosecdef,x.grantor,x.grantee,x.privilege_type,x.is_grantable FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x WHERE n.nspname IN ('auth','bfit_account','public','extensions') AND p.proname NOT LIKE '%fixture_mixed%' AND p.proname NOT LIKE '%fixture_portable%' AND x.grantee NOT IN (SELECT oid FROM pg_roles WHERE rolname='bfit_fixture_mixed_key_owner') ORDER BY 1,2,3,4,5,6,7,8,9").fetchall(),
            db.execute("SELECT rolname,rolcanlogin,rolinherit,rolbypassrls FROM pg_roles WHERE rolname LIKE 'bfit_training_%' ORDER BY 1").fetchall(),
            db.execute("SELECT roleid,member,grantor,admin_option,inherit_option,set_option FROM pg_auth_members WHERE roleid IN (SELECT oid FROM pg_roles WHERE rolname LIKE 'bfit_training_%') ORDER BY 1,2,3").fetchall(),
        )
    assert not db.execute("SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1')").fetchone()[0]
    before=data();privileges=acl();forward,reverse=package()
    with db.transaction(force_rollback=True):
        db.execute(forward)
        assert data()==before
        assert acl()==privileges,"existing ACL mismatch"
        # Allow only two deliberate grants to the new key-verifier owner
        # on pre-existing objects, not any new grant to existing roles.
        extra=db.execute("SELECT n.nspname,x.privilege_type,x.is_grantable FROM pg_namespace n CROSS JOIN LATERAL aclexplode(n.nspacl) x WHERE n.nspname IN ('auth','bfit_account','bfit_training_candidate','extensions','public') AND x.grantee=(SELECT oid FROM pg_roles WHERE rolname='bfit_fixture_mixed_key_owner')").fetchall()
        assert extra==[("extensions","USAGE",False)]
        extra=db.execute("SELECT n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),x.privilege_type,x.is_grantable FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN LATERAL aclexplode(p.proacl) x WHERE n.nspname IN ('auth','bfit_account','public','extensions') AND x.grantee=(SELECT oid FROM pg_roles WHERE rolname='bfit_fixture_mixed_key_owner')").fetchall()
        assert extra==[("extensions","hmac","bytea, bytea, text","EXECUTE",False)]
        assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
        assert db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring").fetchone()[0]==0
        assert db.execute("SELECT count(*) FROM pg_roles WHERE rolname IN ('bfit_fixture_mixed_key_owner','bfit_fixture_mixed_gate_owner') AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper").fetchone()[0]==2
        for name,sig in SIGS.items():
            private="bfit_account."+name+"("+sig+")";public="public.bfit_"+name+"("+sig+")"
            for fn in (private,public):
                assert db.execute("SELECT has_function_privilege('authenticated',%s,'EXECUTE') AND NOT has_function_privilege('anon',%s,'EXECUTE') AND NOT has_function_privilege('service_role',%s,'EXECUTE')",(fn,fn,fn)).fetchone()[0]
        db.execute(reverse)
        assert data()==before and acl()==privileges
        for schema in ("bfit_mixed_key_fixture","bfit_mixed_gate_fixture"):
            assert db.execute("SELECT to_regnamespace(%s) IS NULL",(schema,)).fetchone()[0]
        for name,sig in SIGS.items():
            assert db.execute("SELECT to_regprocedure(%s) IS NULL",("public.bfit_"+name+"("+sig+")",)).fetchone()[0]
    assert data()==before and acl()==privileges
    print("MIXED_CORE_PACKAGE_FORWARD_REVERSE_PASS; "+json.dumps(seal(),sort_keys=True))
