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
def membership_guard(admin="postgres",provider="supabase_admin"):
    # Exact seven expected grantor rows, both before and after role changes.
    # No role names from external input; model names only for isolated test.
    if (admin,provider) not in (("postgres","supabase_admin"),("fixture_package_admin","fixture_package_provider")):raise ValueError("administrator")
    tuples=[]
    for r in ROLES:
        tuples.append("('"+r+"','"+provider+"',true,false,false)")
        if r!=ROLES[-1]:tuples.append("('"+r+"','"+admin+"',false,true,false)")
    expected=",".join(tuples)
    return """DO $guard$ BEGIN
 IF current_user<>session_user OR current_user<>"""+ "'"+admin+"'" +""" OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND rolcreaterole AND rolbypassrls) THEN RAISE EXCEPTION 'administrator baseline mismatch';END IF;
 IF EXISTS(WITH expected(role_name,grantor,admin_option,inherit_option,set_option) AS (VALUES """+expected+"""),
 actual AS (SELECT r.rolname::text,g.rolname::text,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=current_user AND r.rolname IN ('bfit_training_reader','bfit_training_writer','bfit_training_controller','bfit_training_eraser'))
 (SELECT * FROM actual EXCEPT SELECT * FROM expected) UNION ALL (SELECT * FROM expected EXCEPT SELECT * FROM actual)) THEN RAISE EXCEPTION 'administrator membership drift';END IF;
 END; $guard$;"""
def guarded_package(admin="postgres",provider="supabase_admin"):
    f,r=hosted_package()
    guard=membership_guard(admin,provider)
    # Only pre-stage native history with one explicitly eligible QA subject,
    # and no enabled QA sync. Gate/key tables start empty; no opt-in.
    qa="""DO $guard$ BEGIN
 IF (SELECT count(*) FROM bfit_account.qa_native_subject q JOIN bfit_account.identity i ON i.auth_subject=q.subject JOIN bfit_training_candidate.consent c USING(account_id) JOIN bfit_training_candidate.head h USING(account_id) WHERE i.lifecycle='active' AND NOT c.enabled AND h.revision BETWEEN 1 AND 16 AND h.generation=0)<>1
 OR (SELECT count(*) FROM bfit_account.qa_native_subject)<>1
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1')
 THEN RAISE EXCEPTION 'QA baseline changed';END IF;
 END; $guard$;"""
    # Require explicit transaction in consuming runner. SET LOCAL makes
    # timeout scope transaction-only. No COMMIT inside the generated body.
    prefix="SET LOCAL lock_timeout='3s';\nSET LOCAL statement_timeout='30s';\n"
    return prefix+guard+"\n"+qa+"\n"+f+"\n"+guard+"\n",prefix+guard+"\n"+r+"\n"+guard+"\n"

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
        # Match hosted QA admission baseline only in disposable savepoint.
        db.execute("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id IN (SELECT i.account_id FROM bfit_account.identity i JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject)")
        db.execute("GRANT SELECT ON bfit_account.qa_native_subject,bfit_account.identity TO "+admin)
        before=rows();baseline=legacy_catalog(db);membership=members();acl=existing_acl()
        f,r=guarded_package(admin,"fixture_package_provider")
        # The entire migration, not just role changes, runs as the modeled
        # non-superuser. Keep failure visible instead of escalating.
        db.execute("SET SESSION AUTHORIZATION "+admin)
        assert db.execute("SELECT current_user=session_user AND NOT rolsuper AND rolcreaterole FROM pg_roles WHERE rolname=current_user").fetchone()[0]
        # Prove changed baseline fails before any DDL, then restore exact state.
        from psycopg.errors import RaiseException
        with db.transaction(force_rollback=True):
            db.execute("GRANT bfit_training_reader TO CURRENT_USER WITH SET TRUE GRANTED BY CURRENT_USER")
            try:
                with db.transaction():db.execute(f)
            except RaiseException as exc:
                assert "administrator membership drift" in str(exc)
            else:raise AssertionError("drift admitted")
        # Consent drift blocks staging before any new role or function.
        with db.transaction(force_rollback=True):
            db.execute("UPDATE bfit_training_candidate.consent SET enabled=true WHERE account_id IN (SELECT i.account_id FROM bfit_account.identity i JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject)")
            try:
                with db.transaction():db.execute(f)
            except RaiseException as exc:
                assert "QA baseline changed" in str(exc)
            else:raise AssertionError("enabled QA admitted")
        db.execute(f)
        db.execute("RESET SESSION AUTHORIZATION")
        assert rows()==before and members()==membership and existing_acl()==acl
        assert db.execute("SELECT count(*) FROM bfit_mixed_gate_fixture.admission").fetchone()[0]==0
        assert db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring").fetchone()[0]==0
        from .mixed_qa_key_lifecycle_fixture import qualify_keys
        qualify_keys(db,admin)
        from .mixed_qa_secret_transport_fixture import qualify_transport
        qualify_transport(db,admin)
        from .mixed_privacy_gate_fixture import qualify_catalog
        # Qualify replacement under actual restricted owner, including temporary
        # schema CREATE grant and exact post-revoke ACL comparison.
        qualify_catalog(db,admin,temporary_grants,restore_grants)
        assert rows()==before and members()==membership and existing_acl()==acl
        assert db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring").fetchone()[0]==0
        db.execute("SET SESSION AUTHORIZATION "+admin)
        db.execute(r)
        db.execute("RESET SESSION AUTHORIZATION")
        assert rows()==before and members()==membership and existing_acl()==acl and legacy_catalog(db)==baseline
        assert db.execute("SELECT count(*) FROM pg_roles WHERE rolname IN ('bfit_fixture_mixed_key_owner','bfit_fixture_mixed_gate_owner','bfit_fixture_erasure_operator','bfit_fixture_erasure_review_owner')").fetchone()[0]==0
    print("HOSTED_EQUIVALENT_FULL_PACKAGE_PASS; non_superuser=true; forward="+hashlib.sha256(f.encode()).hexdigest()+"; reverse="+hashlib.sha256(r.encode()).hexdigest()+"; memberships_restored=true; synthetic_only=true")

def emit_review_package(destination):
    """Export exact reviewed bodies; never connect to a DB or apply SQL.
    Destination must be new, inside the CI temp directory; outputs review
    only. Forward and reverse both default to rollback, never commit.
    """
    import json,os
    from pathlib import Path
    if os.environ.get("CI")!="true":raise ValueError("CI only")
    root=Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
    dest=Path(destination).resolve()
    if root not in dest.parents:raise ValueError("CI temp only")
    dest.mkdir(mode=0o700)
    f,r=guarded_package()
    files={}
    for name,body in (("forward-review.sql",f),("reverse-review.sql",r)):
        raw=("-- REVIEW ONLY; rollback even on successful execution.\nBEGIN;\n"+body+"\nROLLBACK;\n").encode()
        (dest/name).write_bytes(raw)
        files[name]={"sha256":hashlib.sha256(raw).hexdigest(),"bytes":len(raw)}
    revision=os.environ["GITHUB_SHA"]
    if not re.fullmatch("[a-f0-9]{40}",revision):raise ValueError("source revision")
    manifest=dict(format="mixed-hosted-sql-review-v1",sourceRevision=revision,files=files,enabled=False,deploy=False,releaseAdmission=False)
    (dest/"manifest.json").write_text(json.dumps(manifest,sort_keys=True,indent=2))
    print(json.dumps(manifest,sort_keys=True))
if __name__=="__main__":
    import sys
    if len(sys.argv)!=2:raise ValueError("review output destination required")
    emit_review_package(sys.argv[1])
