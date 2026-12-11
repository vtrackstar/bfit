"""Rollback-only integration of restricted enrollment with synthetic session rows."""
import os,unittest
from pathlib import Path
import psycopg
from .store import connect
from .provider_enrollment_session_candidate import enroll_current_session,inspect_current_session
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"/"supabase"/"migrations"
A="11111111-1111-4111-8111-111111111111"
B="22222222-2222-4222-8222-222222222222"
S="44444444-4444-4444-8444-444444444444"
CONFIG=dict(issuer="https://fixture.supabase.co/auth/v1",audience="authenticated",algorithm="ES256",maxAgeSeconds=300,environment="provider-sandbox")
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class CurrentSessionEnrollmentTests(unittest.TestCase):
    def test_session_bound_enrollment(self):
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
            db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
            db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
            db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
            db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
            db.execute((ROOT/"20261208000100_account_identity.sql").read_text())
            db.execute((ROOT/"20261208000200_account_enrollment.sql").read_text())
            # Local mock only: the fixture owner can inspect mock auth tables.
            # Explicit revoke and fixed path; no API grant or live DDL.
            db.execute("""CREATE FUNCTION bfit_account.fixture_session_fence(subject uuid,sid uuid)
            RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
            BEGIN
              IF current_setting('role',true)<>'bfit_account_enroller' THEN RETURN false; END IF;
              PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
              WHERE s.id=sid AND s.user_id=subject
              AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
              AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE
              AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
              FOR SHARE OF s,u;
              RETURN FOUND;
            END $$""")
            db.execute("REVOKE ALL ON FUNCTION bfit_account.fixture_session_fence(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role")
            db.execute("GRANT EXECUTE ON FUNCTION bfit_account.fixture_session_fence(uuid,uuid) TO bfit_account_enroller")
            db.execute("INSERT INTO auth.users VALUES (%s,now(),false,NULL,NULL),(%s,now(),false,NULL,NULL)",(A,B))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
            def run(subject=A,session=S,explicit=True,fictional=True,inspect=False):
                p=dict(verified=True,iss=CONFIG["issuer"],aud="authenticated",sub=subject,iat=900,exp=1100,session_id=session,alg="ES256")
                args=(db,"fixture.synthetic.proof",CONFIG,lambda *a,**k:p,1000)
                return inspect_current_session(*args,fictional=fictional) if inspect else enroll_current_session(*args,explicit=explicit,fictional=fictional)
            def role(name):
                db.execute("RESET ROLE")
                db.execute("SET LOCAL ROLE "+name)
            self.assertEqual(run()["status"],"unavailable")
            role("bfit_account_enroller")
            self.assertEqual(run(B)["status"],"unavailable")
            self.assertEqual(run(session=B)["status"],"unavailable")
            self.assertEqual(run(explicit=False)["status"],"unavailable")
            self.assertEqual(run(fictional=False)["status"],"unavailable")
            self.assertEqual(run(inspect=True)["status"],"unavailable","sign-in cannot create an account")
            db.execute("RESET ROLE")
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],0)
            role("bfit_account_enroller")
            first=run()
            self.assertEqual(first["status"],"fictional-account-ready")
            self.assertEqual(first,run())
            self.assertEqual(first,run(inspect=True))
            self.assertEqual(run(B,inspect=True)["status"],"unavailable")
            self.assertFalse(first["uploadAuthorized"])
            self.assertFalse(first["productionEnabled"])
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],0)
            db.execute("RESET ROLE")
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],1)
            with db.transaction(force_rollback=True):
                db.execute("UPDATE bfit_account.identity SET lifecycle='paused',revision=2 WHERE auth_subject=%s",(A,))
                role("bfit_account_enroller")
                self.assertEqual(run(inspect=True)["status"],"unavailable")
                self.assertEqual(run()["status"],"unavailable")
            for changed in ("email_confirmed_at=NULL","is_anonymous=true","deleted_at=now()","banned_until=now()+interval '1 hour'"):
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE auth.users SET "+changed+" WHERE id=%s",(A,))
                    role("bfit_account_enroller")
                    self.assertEqual(run()["status"],"unavailable")
            with db.transaction(force_rollback=True):
                db.execute("UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE id=%s",(S,))
                role("bfit_account_enroller")
                self.assertEqual(run()["status"],"unavailable")
            # Force the second fence to fail in this local test. A new
            # mapping must not survive a failed final proof.
            with db.transaction(force_rollback=True):
                db.execute("DELETE FROM bfit_account.identity WHERE auth_subject=%s",(A,))
                db.execute("CREATE SEQUENCE bfit_account.fixture_fence_calls")
                db.execute("""CREATE OR REPLACE FUNCTION bfit_account.fixture_session_fence(subject uuid,sid uuid)
                  RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $fixture$
                    SELECT nextval('bfit_account.fixture_fence_calls'::regclass)=1 $fixture$""")
                role("bfit_account_enroller")
                self.assertEqual(run()["status"],"unavailable")
                db.execute("RESET ROLE")
                self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],0)
                self.assertEqual(db.execute("SELECT last_value FROM bfit_account.fixture_fence_calls").fetchone()["last_value"],2,"both fences actually ran")
            db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
            role("bfit_account_enroller")
            self.assertEqual(run()["status"],"unavailable")
            db.execute("RESET ROLE")
            for api in ("anon","authenticated","service_role"):
                self.assertFalse(db.execute("SELECT has_function_privilege(%s,'bfit_account.fixture_session_fence(uuid,uuid)','EXECUTE') allowed",(api,)).fetchone()["allowed"])
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],1)
