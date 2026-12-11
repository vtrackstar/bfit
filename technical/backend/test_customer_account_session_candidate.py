"""Rollback-only test of candidate SQL, actual PostgreSQL, simulated JWT claims."""
import json,os,unittest
from pathlib import Path
from .store import connect
from .test_provider_enrollment_session_candidate import A,B,S,ROOT

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class CustomerSessionCandidateTests(unittest.TestCase):
    def test_customer_admission_is_private_and_disabled(self):
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
            db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("""CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
              AS $test$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),''),'{}')::jsonb $test$""")
            db.execute("""CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
              AS $test$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $test$""")
            db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,role text,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
            db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
            db.execute((ROOT/"20261208000100_account_identity.sql").read_text())
            db.execute("CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY)")
            db.execute((ROOT.parents[1]/"customer-account-session-candidate.sql").read_text())
            db.execute("INSERT INTO auth.users VALUES (%s,'fixture-customer@example.invalid','authenticated',now(),false,NULL,NULL),(%s,'bfit-qa-test@example.com','authenticated',now(),false,NULL,NULL)",(A,B))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
            t=db.execute("SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS n").fetchone()["n"]
            claims=dict(sub=A,role="authenticated",aud="authenticated",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",is_anonymous=False,session_id=S,iat=t-1,exp=t+240)
            def check(value=None,uid=A,**patch):
                db.execute("SELECT set_config('fixture.jwt',%s,true)",(json.dumps(dict(claims,**patch)),))
                db.execute("SELECT set_config('fixture.uid',%s,true)",(uid,))
                got=db.execute("SELECT bfit_account.customer_session_subject()::text AS subject").fetchone()["subject"]
                self.assertEqual(got,value)
            for role in ("anon","authenticated","service_role"):
                self.assertFalse(db.execute("SELECT has_function_privilege(%s,'bfit_account.customer_session_subject()','EXECUTE') AS allowed",(role,)).fetchone()["allowed"])
                self.assertFalse(db.execute("SELECT has_table_privilege(%s,'bfit_account.customer_release_gate','SELECT,INSERT,UPDATE,DELETE') AS allowed",(role,)).fetchone()["allowed"])
            self.assertEqual(db.execute("SELECT enabled FROM bfit_account.customer_release_gate").fetchone()["enabled"],False)
            check()
            # Explicit activation only inside this outer rollback-only test.
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
            check(A)
            for patch in (dict(sub=B),dict(iss="https://foreign.example/auth/v1"),dict(role="service_role"),dict(aud="anon"),dict(is_anonymous="false"),dict(is_anonymous=True),dict(iat=t-301),dict(iat=t+60),dict(exp=t-1),dict(exp=t+4000),dict(exp=str(t+100)),dict(session_id=B),dict(session_id="invalid")):
                check(**patch)
            check(uid=B)
            for query in (
                "UPDATE auth.users SET email_confirmed_at=NULL WHERE id=%s",
                "UPDATE auth.users SET is_anonymous=true WHERE id=%s",
                "UPDATE auth.users SET deleted_at=now() WHERE id=%s",
                "UPDATE auth.users SET banned_until=now()+interval '1 hour' WHERE id=%s",
                "UPDATE auth.users SET role='service_role' WHERE id=%s",
                "UPDATE auth.users SET email='bfit-qa-test@example.com' WHERE id=%s",
                "UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE user_id=%s",
                "DELETE FROM auth.sessions WHERE user_id=%s",
                "INSERT INTO bfit_account.qa_native_subject VALUES (%s)",
            ):
                with db.transaction(force_rollback=True):
                    db.execute(query,(A,))
                    check()
            check(A)
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
            check()
            print("BFIT_CUSTOMER_SESSION_SQL_PASS; real_postgres=true; rollback_only=true; hosted=false")
