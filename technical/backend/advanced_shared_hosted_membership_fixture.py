"""CI-only hosted role-membership shape rehearsal, no provider credentials.
Not a full hosted package execution. Exact grantor rows must survive.
"""
from .advanced_shared_deployment_gate_fixture import local
def qualify_hosted_memberships(db):
    local(db)
    with db.transaction(force_rollback=True):
        # Disposable stand-ins for provider administrator and postgres.
        db.execute("CREATE ROLE fixture_provider_admin NOLOGIN; CREATE ROLE fixture_migration_admin NOLOGIN CREATEROLE INHERIT NOSUPERUSER NOBYPASSRLS")
        roles=("fixture_existing_reader","fixture_existing_writer","fixture_existing_controller","fixture_existing_eraser")
        for role in roles:
            db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS")
            db.execute("GRANT "+role+" TO fixture_provider_admin WITH ADMIN TRUE")
        db.execute("SET LOCAL ROLE fixture_provider_admin")
        for role in roles:
            db.execute("GRANT "+role+" TO fixture_migration_admin WITH ADMIN TRUE")
            db.execute("GRANT "+role+" TO fixture_migration_admin WITH INHERIT FALSE")
            db.execute("GRANT "+role+" TO fixture_migration_admin WITH SET FALSE")
        db.execute("RESET ROLE; SET LOCAL ROLE fixture_migration_admin")
        for role in roles[:-1]:
            db.execute("GRANT "+role+" TO fixture_migration_admin WITH INHERIT TRUE GRANTED BY fixture_migration_admin")
            db.execute("GRANT "+role+" TO fixture_migration_admin WITH SET FALSE GRANTED BY fixture_migration_admin")
        db.execute("RESET ROLE")
        def snapshot():
            return db.execute("SELECT r.rolname,g.rolname,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor JOIN pg_roles u ON u.oid=m.member WHERE u.rolname='fixture_migration_admin' AND r.rolname LIKE 'fixture_existing_%' ORDER BY 1,2").fetchall()
        before=snapshot()
        assert len(before)==7 and not any(r[-1] for r in before)
        # SET SESSION AUTHORIZATION removes the superuser session's implicit
        # ability to SET ROLE; test with actual non-superuser identity.
        db.execute("SET SESSION AUTHORIZATION fixture_migration_admin")
        for role in roles:
            db.execute("GRANT "+role+" TO fixture_migration_admin WITH SET TRUE GRANTED BY fixture_migration_admin")
            db.execute("SET LOCAL ROLE "+role)
            assert db.execute("SELECT current_user").fetchone()[0]==role
            db.execute("RESET ROLE")
        for role in roles[:-1]:
            db.execute("GRANT "+role+" TO fixture_migration_admin WITH SET FALSE GRANTED BY fixture_migration_admin")
        # Eraser had no original self-granted row; remove only that new row.
        db.execute("REVOKE fixture_existing_eraser FROM fixture_migration_admin GRANTED BY fixture_migration_admin RESTRICT")
        db.execute("RESET SESSION AUTHORIZATION")
        assert snapshot()==before
    print("HOSTED_MEMBERSHIP_CHOREOGRAPHY_PASS; non_superuser=true; grantor_rows_preserved=true; synthetic_only=true")
