"""Local PostgreSQL permission rehearsal for provider-native candidate.
Mock provider claims are NOT JWT verification or actual Supabase qualification.
All DDL, mock roles and rows rolled back; no remote connection permitted.
"""
import os,unittest
from pathlib import Path
import psycopg
from .store import connect
from .provider_enrollment_candidate import enroll_in_fixture

MIGRATION=Path(__file__).resolve().parents[1]/"provider-sandbox"/"supabase"/"migrations"/"20261208000100_account_identity.sql"
ENROLLMENT=MIGRATION.with_name("20261208000200_account_enrollment.sql")
A="11111111-1111-4111-8111-111111111111"
B="22222222-2222-4222-8222-222222222222"
C="33333333-3333-4333-8333-333333333333"
X="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
Y="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class ProviderSandboxSchemaTests(unittest.TestCase):
    def test_private_projection_and_write_denials(self):
        with connect() as db,db.transaction(force_rollback=True):
            # Disposable database only; mimic roles and auth helpers, not provider implementation.
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
            db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("""CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
                SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$""")
            db.execute("""CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
                SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$""")
            db.execute("GRANT USAGE ON SCHEMA auth TO authenticated")
            db.execute(MIGRATION.read_text())
            db.execute(ENROLLMENT.read_text())
            db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(X,A,Y,B))
            def denied(statement):
                with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                    with db.transaction():db.execute(statement)
            def claims(subject,raw):
                db.execute("SELECT set_config('request.jwt.claim.sub',%s,true),set_config('request.jwt.claims',%s,true)",(subject,raw))
            def ids():
                return [str(v["account_id"]) for v in db.execute("SELECT account_id FROM bfit_account.identity ORDER BY account_id")]
            def role(name):
                db.execute("RESET ROLE")
                db.execute("SET LOCAL ROLE "+name)
            role("authenticated")
            claims(A,'{"is_anonymous":false}')
            self.assertEqual(ids(),[X])
            self.assertEqual(db.execute("SELECT account_id FROM bfit_account.identity WHERE account_id=%s",(Y,)).fetchall(),[])
            denied("SELECT auth_subject FROM bfit_account.identity")
            denied("INSERT INTO bfit_account.identity(auth_subject) VALUES ('33333333-3333-4333-8333-333333333333')")
            denied("UPDATE bfit_account.identity SET lifecycle='active'")
            denied("DELETE FROM bfit_account.identity")
            denied("TRUNCATE bfit_account.identity")
            claims(B,'{"is_anonymous":false}')
            self.assertEqual(ids(),[Y])
            claims(C,'{"is_anonymous":false}')
            self.assertEqual(ids(),[])
            claims(A,'{"is_anonymous":true}')
            self.assertEqual(ids(),[])
            claims(A,'{}')
            self.assertEqual(ids(),[])
            claims("",'{"is_anonymous":false}')
            self.assertEqual(ids(),[])
            role("anon")
            claims(A,'{"is_anonymous":false}')
            denied("SELECT account_id FROM bfit_account.identity")
            role("service_role")
            denied("SELECT account_id FROM bfit_account.identity")
            denied("DELETE FROM bfit_account.identity")
            db.execute("RESET ROLE")
            with self.assertRaises(psycopg.errors.UniqueViolation):
                with db.transaction():db.execute("INSERT INTO bfit_account.identity(auth_subject) VALUES (%s)",(A,))
            db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=2 WHERE account_id=%s",(X,))
            role("authenticated")
            claims(A,'{"is_anonymous":false}')
            row=db.execute("SELECT lifecycle,revision FROM bfit_account.identity").fetchone()
            self.assertEqual(row,{"lifecycle":"deletion-review","revision":2})
            denied("UPDATE bfit_account.identity SET lifecycle='active',revision=3")
            db.execute("RESET ROLE")
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],2)
            config=dict(issuer="https://fixture.supabase.co/auth/v1",audience="authenticated",algorithm="ES256",maxAgeSeconds=300,environment="provider-sandbox")
            session="44444444-4444-4444-8444-444444444444"
            def run(subject=C,patch=None,explicit=True,fictional=True):
                proof=dict(verified=True,iss=config["issuer"],aud="authenticated",sub=subject,iat=900,exp=1100,session_id=session,alg="ES256")
                current=dict(subject=subject,sessionId=session,issuer=config["issuer"],active=True,emailVerified=True,anonymous=False)
                return enroll_in_fixture(db,"fixture.synthetic.proof",config,lambda *a,**k:proof,lambda _:current|(patch or {}),1000,explicit=explicit,fictional=fictional)
            self.assertEqual(run()["status"],"unavailable","admin path is not enrollment role")
            role("authenticated")
            self.assertEqual(run()["status"],"unavailable")
            # SET ROLE is authorized against the session user (fixture superuser), not current_user.
            # Inspect membership instead of falsely treating the test session as an API login.
            for api_role in ("anon","authenticated","service_role"):
                self.assertFalse(db.execute("SELECT pg_has_role(%s,'bfit_account_enroller','MEMBER') AS member",(api_role,)).fetchone()["member"])
            role("bfit_account_enroller")
            self.assertEqual(ids(),[],"no subject without transaction binding")
            for patch in (dict(active=False),dict(emailVerified=False),dict(anonymous=True),dict(subject=A),dict(sessionId=A),dict(issuer="https://foreign.supabase.co/auth/v1")):
                self.assertEqual(run(patch=patch)["status"],"unavailable")
            self.assertEqual(run(explicit=False)["status"],"unavailable")
            self.assertEqual(run(fictional=False)["status"],"unavailable")
            first=run()
            self.assertEqual(first["status"],"fictional-account-ready")
            self.assertEqual(run(),first,"idempotent repeat returns same account")
            self.assertEqual(first["uploadAuthorized"],False)
            self.assertEqual(ids(),[],"binding cleared")
            self.assertEqual(run(A)["status"],"unavailable","deletion review never reactivates")
            self.assertEqual(run(B)["accountId"],Y)
            db.execute("SELECT set_config('bfit.enrollment_subject',%s,true)",(C,))
            self.assertEqual(ids(),[first["accountId"]])
            denied("UPDATE bfit_account.identity SET lifecycle='active'")
            denied("DELETE FROM bfit_account.identity")
            denied("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111')")
            db.execute("RESET ROLE")
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],3)

    def test_enrollment_policy_initplan_preserves_permissions(self):
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
            db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
            db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
            db.execute(MIGRATION.read_text())
            db.execute(ENROLLMENT.read_text())
            db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(X,A,Y,B))
            candidate=MIGRATION.parents[2]/"candidates"/"enrollment_policy_initplan.sql"
            def set_subject(s):
                db.execute("SELECT set_config('bfit.enrollment_subject',%s,true)",(s,))
            def ids():
                return [str(v["account_id"]) for v in db.execute("SELECT account_id FROM bfit_account.identity ORDER BY account_id")]
            def permissions():
                db.execute("SET LOCAL ROLE bfit_account_enroller")
                set_subject("")
                self.assertEqual(ids(),[])
                set_subject(A);self.assertEqual(ids(),[X])
                set_subject(B);self.assertEqual(ids(),[Y])
                with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                    with db.transaction():
                        db.execute("INSERT INTO bfit_account.identity(auth_subject) VALUES (%s)",(C,))
                with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                    with db.transaction():
                        db.execute("UPDATE bfit_account.identity SET lifecycle='paused'")
                set_subject(C)
                self.assertEqual(ids(),[])
                with db.transaction(force_rollback=True):
                    row=db.execute("INSERT INTO bfit_account.identity(auth_subject) VALUES (%s) RETURNING account_id,revision,lifecycle",(C,)).fetchone()
                    self.assertEqual(row["revision"],1)
                    self.assertEqual(row["lifecycle"],"active")
                    self.assertEqual(ids(),[str(row["account_id"])])
                set_subject("")
                db.execute("RESET ROLE")
            permissions()
            db.execute(candidate.read_text())
            permissions()
            db.execute("SET LOCAL ROLE bfit_account_enroller")
            set_subject(A)
            db.execute("SET LOCAL enable_seqscan=off")
            plan=db.execute("EXPLAIN (COSTS OFF) SELECT account_id FROM bfit_account.identity").fetchall()
            text=" ".join(str(row) for row in plan)
            self.assertIn("identity_auth_subject_key",text)
            self.assertIn("InitPlan",text)
            db.execute("RESET ROLE")
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],2)
