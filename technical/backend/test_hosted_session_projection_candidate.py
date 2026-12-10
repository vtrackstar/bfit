"""Disposable CI only: provider-shaped auth rows and existing sync admission."""
import os,unittest
from datetime import datetime,timezone
import psycopg
from psycopg.rows import dict_row
from .hosted_session_projection_candidate import project
from .hosted_sync_admission_candidate import evaluate

A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
B="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
S="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
R="dddddddd-dddd-4ddd-8ddd-dddddddddddd"
NOW=1700000000
DSN="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_sync_test"
def connect():
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_DISPOSABLE_SYNC_DB")!="1":
        raise RuntimeError("Disposable CI only")
    return psycopg.connect(DSN,row_factory=dict_row,autocommit=True)

class SessionProjectionTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with connect() as db:
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz)")
            db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users,not_after timestamptz)")
    @classmethod
    def tearDownClass(cls):
        with connect() as db:
            db.execute("DROP TABLE auth.sessions,auth.users")
            db.execute("DROP SCHEMA auth")
    def setUp(self):
        self.db=connect()
        self.addCleanup(self.db.close)
        self.db.execute("TRUNCATE auth.sessions,auth.users")
        self.db.execute("INSERT INTO auth.users VALUES (%s,false,to_timestamp(%s),NULL,NULL),(%s,false,to_timestamp(%s),NULL,NULL)",(A,NOW-100,B,NOW-100))
        self.db.execute("INSERT INTO auth.sessions VALUES (%s,%s,to_timestamp(%s))",(S,A,NOW+120))
        self.proof=dict(verified=True,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",sub=A,session_id=S,iat=NOW-1,exp=NOW+300,alg="ES256")
    def projection(self,proof=None):
        with self.db.transaction():
            return project(self.db,self.proof if proof is None else proof,NOW,fictional=True)
    def test_admission(self):
        with self.db.transaction():
            session=project(self.db,self.proof,NOW,fictional=True)
            self.assertEqual(session,dict(subject=A,sessionId=S,active=True,checkedAt=NOW,expires=NOW+120))
            account=dict(subject=A,epoch=3,enabled=True,role="client",lifecycle="active")
            intent=dict(subject=A,sessionId=S,epoch=3,consent=True,operation="sync",expectedRevision=9,expires=NOW+60,requestId=R,payloadDigest="a"*64)
            head=dict(subject=A,epoch=3,revision=9,safetyHold=False)
            result=evaluate(self.proof,session,account,intent,head,NOW,fictional=True)
            self.assertEqual(result["status"],"fictional-admission-reviewed")
            self.assertFalse(result["writeAuthorized"] or result["releaseAdmission"])
    def test_session_expiry_and_null_cap(self):
        self.db.execute("UPDATE auth.sessions SET not_after=NULL")
        self.assertEqual(self.projection()["expires"],NOW+300)
        self.db.execute("UPDATE auth.sessions SET not_after=to_timestamp(%s)",(NOW,))
        self.assertIsNone(self.projection())
    def test_account_restrictions(self):
        for mutation in ("is_anonymous=true","is_anonymous=NULL","email_confirmed_at=NULL","banned_until=to_timestamp(1700000100)","deleted_at=to_timestamp(1699999999)"):
            with self.subTest(mutation=mutation):
                with self.db.transaction(force_rollback=True):
                    self.db.execute("UPDATE auth.users SET "+mutation+" WHERE id=%s",(A,))
                    self.assertIsNone(project(self.db,self.proof,NOW,fictional=True))
    def test_wrong_owner_and_revocation(self):
        self.assertIsNone(self.projection(dict(self.proof,sub=B)))
        self.db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
        self.assertIsNone(self.projection())
    def test_invalid_proof(self):
        for changes in (dict(verified=False),dict(alg="HS256"),dict(iss="https://example.invalid"),dict(iat=NOW-301),dict(exp=NOW),dict(session_id="invalid")):
            self.assertIsNone(self.projection(dict(self.proof,**changes)))
        self.assertIsNone(project(self.db,self.proof,NOW))
    def test_row_lock(self):
        with self.db.transaction():
            self.assertIsNotNone(project(self.db,self.proof,NOW,fictional=True))
            with connect() as rival:
                rival.execute("SET lock_timeout='200ms'")
                with self.assertRaises(psycopg.errors.LockNotAvailable):
                    rival.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
                with self.assertRaises(psycopg.errors.LockNotAvailable):
                    rival.execute("UPDATE auth.users SET deleted_at=now() WHERE id=%s",(A,))
        self.db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
        self.assertIsNone(self.projection())

if __name__=="__main__":unittest.main()
