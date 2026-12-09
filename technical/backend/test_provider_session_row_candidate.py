"""Real local PostgreSQL, synthetic auth rows and injected verification."""
import os,unittest
from .store import connect
from .provider_session_row_candidate import review_session_row
from .test_provider_callback_fixture import A,S,CONFIG,TOKEN
B="33333333-3333-4333-8333-333333333333"
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class ProviderSessionRowTests(unittest.TestCase):
    def test_session_eligibility_and_revocation(self):
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
            db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
            db.execute("INSERT INTO auth.users VALUES (%s,now(),false,NULL,NULL),(%s,now(),false,NULL,NULL)",(A,B))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
            p=dict(verified=True,iss=CONFIG["issuer"],aud="authenticated",sub=A,iat=900,exp=1100,session_id=S,alg="ES256")
            def run(patch=None,fictional=True):
                return review_session_row(db,TOKEN,CONFIG,lambda *a,**k:p|(patch or {}),1000,fictional=fictional)
            self.assertTrue(run()["rowEligible"])
            self.assertFalse(run()["uploadAuthorized"])
            self.assertIsNone(run(fictional=False))
            for patch in (dict(sub=B),dict(session_id=B),dict(verified=False),dict(iss="https://other.supabase.co/auth/v1"),dict(exp=1000),dict(iat=600)):
                self.assertIsNone(run(patch))
            for change in ("email_confirmed_at=NULL","is_anonymous=true","is_anonymous=NULL","deleted_at=now()","banned_until=now()+interval '1 hour'"):
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE auth.users SET "+change+" WHERE id=%s",(A,))
                    self.assertIsNone(run())
            with db.transaction(force_rollback=True):
                db.execute("UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE id=%s",(S,))
                self.assertIsNone(run())
            with db.transaction(force_rollback=True):
                db.execute("UPDATE auth.sessions SET not_after=now()+interval '1 minute' WHERE id=%s",(S,))
                self.assertTrue(run()["rowEligible"])
            db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
            self.assertIsNone(run(),"a valid-looking token without a session row fails closed")
