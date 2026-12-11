"""Disposable PG17 only, provider-shaped administrator, no hosted credentials."""
import re,hashlib
from .advanced_shared_deployment_gate_fixture import local
from .build_mixed_sql_package import package as core
from .mixed_legacy_guard_package import package as lifecycle
from .qualify_mixed_legacy_guard_fixture import legacy_catalog
ROLES=("bfit_training_reader","bfit_training_writer","bfit_training_controller","bfit_training_eraser")
NEW=("bfit_fixture_mixed_gate_owner","bfit_fixture_mixed_key_owner","bfit_fixture_erasure_operator","bfit_fixture_erasure_review_owner")
def temporary_grants():
    return "\n".join("GRANT "+r+" TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;" for r in ROLES)
def restore_grants():
    return "\n".join(["GRANT "+r+" TO CURRENT_USER WITH SET FALSE GRANTED BY CURRENT_USER;" for r in ROLES[:-1]]+["REVOKE "+ROLES[-1]+" FROM CURRENT_USER GRANTED BY CURRENT_USER RESTRICT;"])
def hosted_package():
    f,r=core();g,h=lifecycle()
    forward=f+"\n"+g
    # Creator membership in PG17 has ADMIN but not SET/INHERIT by default.
    for role in NEW:
        pattern=r"(CREATE ROLE "+role+r" [^;]+;)"
        forward,n=re.subn(pattern,r"\1\nGRANT "+role+" TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;",forward)
        if n!=1:raise ValueError("role creation pin")
    return temporary_grants()+"\n"+forward+"\n"+restore_grants(),temporary_grants()+"\n"+h+"\n"+r+"\n"+restore_grants()
def qualify_hosted_package(db):
    local(db)
    with db.transaction(force_rollback=True):
        db.execute("CREATE ROLE fixture_package_provider NOLOGIN; CREATE ROLE fixture_package_admin NOLOGIN CREATEROLE CREATEDB INHERIT NOSUPERUSER BYPASSRLS")
        admin="fixture_package_admin"
        db.execute("GRANT CREATE ON DATABASE bfit_synthetic TO "+admin)
        # Provider-owned auth remains separate. Model ownership only of the
        # three application schemas and public, and existing crypto grantor.
        for s in ("bfit_account","bfit_training_candidate","extensions","public"):
            db.execute("ALTER SCHEMA "+s+" OWNER TO "+admin)
        db.execute("ALTER FUNCTION extensions.hmac(bytea,bytea,text) OWNER TO "+admin)
        for t in ("head","anchor","event","initial_receipt","consent","restore_review","erasure_receipt"):
            db.execute("ALTER TABLE bfit_training_candidate."+t+" OWNER TO "+admin)
        for r in ROLES:
            db.execute("GRANT "+r+" TO fixture_package_provider WITH ADMIN TRUE")
        db.execute("SET LOCAL ROLE fixture_package_provider")
        for r in ROLES:
            db.execute("GRANT "+r+" TO "+admin+" WITH ADMIN TRUE, INHERIT FALSE, SET FALSE")
        db.execute("RESET ROLE; SET LOCAL ROLE "+admin)
        for r in ROLES[:-1]:
            db.execute("GRANT "+r+" TO "+admin+" WITH INHERIT TRUE, SET FALSE GRANTED BY "+admin)
        db.execute("RESET ROLE")
        def rows():
            return {t:db.execute("SELECT to_jsonb(v) FROM bfit_training_candidate."+t+" v ORDER BY to_jsonb(v)::text").fetchall() for t in ("head","anchor","event","initial_receipt","consent","restore_review","erasure_receipt")}
        def members():
            return db.execute("SELECT r.rolname,m.member,m.grantor,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid WHERE r.rolname IN ('bfit_training_reader','bfit_training_writer','bfit_training_controller','bfit_training_eraser') ORDER BY 1,2,3").fetchall()
        def existing_acl():
            return db.execute("SELECT nspname,x.grantor,x.grantee,x.privilege_type,x.is_grantable FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) x WHERE nspname IN ('bfit_account','bfit_training_candidate','auth','extensions','public') AND x.grantee NOT IN (SELECT oid FROM pg_roles WHERE rolname IN ('bfit_fixture_mixed_key_owner','bfit_fixture_mixed_gate_owner','bfit_fixture_erasure_operator','bfit_fixture_erasure_review_owner')) ORDER BY 1,2,3,4,5").fetchall()
        before=rows();baseline=legacy_catalog(db);membership=members();acl=existing_acl()
        f,r=hosted_package()
        # The entire migration, not just role changes, runs as the modeled
        # non-superuser. Keep failure visible instead of escalating.
        db.execute("SET SESSION AUTHORIZATION "+admin)
        assert db.execute("SELECT current_user=session_user AND NOT rolsuper AND rolcreaterole FROM pg_roles WHERE rolname=current_user").fetchone()[0]
        db.execute(f)
        db.execute("RESET SESSION AUTHORIZATION")
        assert rows()==before and members()==membership and existing_acl()==acl
        assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
        assert db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring").fetchone()[0]==0
        db.execute("SET SESSION AUTHORIZATION "+admin)
        db.execute(r)
        db.execute("RESET SESSION AUTHORIZATION")
        assert rows()==before and members()==membership and existing_acl()==acl and legacy_catalog(db)==baseline
        assert db.execute("SELECT count(*) FROM pg_roles WHERE rolname IN ('bfit_fixture_mixed_key_owner','bfit_fixture_mixed_gate_owner','bfit_fixture_erasure_operator','bfit_fixture_erasure_review_owner')").fetchone()[0]==0
    print("HOSTED_EQUIVALENT_FULL_PACKAGE_PASS; non_superuser=true; forward="+hashlib.sha256(f.encode()).hexdigest()+"; reverse="+hashlib.sha256(r.encode()).hexdigest()+"; memberships_restored=true; synthetic_only=true")
