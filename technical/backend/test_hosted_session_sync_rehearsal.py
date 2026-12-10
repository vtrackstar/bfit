"""Combined fictional session and sync transaction regression, disposable CI only."""
import hashlib,unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from .test_hosted_session_projection_candidate import connect,A,B,S,R,NOW
from .hosted_session_sync_rehearsal import attempt

T="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
PAYLOAD=b'{"fictionalWorkout":true,"revision":10}'
class CombinedSessionSyncTest(unittest.TestCase):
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
        with connect() as db:
            db.execute("TRUNCATE auth.sessions,auth.users,bfit_sync_fixture.receipt,bfit_sync_fixture.session,bfit_sync_fixture.account")
            db.execute("INSERT INTO auth.users VALUES (%s,false,to_timestamp(%s),NULL,NULL),(%s,false,to_timestamp(%s),NULL,NULL)",(A,NOW-100,B,NOW-100))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,to_timestamp(%s))",(S,A,NOW+120))
            db.execute("INSERT INTO bfit_sync_fixture.account VALUES (%s,3,9,true,'active',false)",(A,))
            db.execute("INSERT INTO bfit_sync_fixture.session VALUES (%s,%s,true,%s)",(S,A,NOW+120))
        self.proof=dict(verified=True,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",sub=A,session_id=S,iat=NOW-1,exp=NOW+300,alg="ES256")
        self.intent=dict(subject=A,sessionId=S,epoch=3,consent=True,operation="sync",expectedRevision=9,expires=NOW+60,requestId=R,payloadDigest=hashlib.sha256(PAYLOAD).hexdigest())
    def call(self,*,proof=None,intent=None,payload=PAYLOAD,**kw):
        with connect() as db:
            return attempt(db,self.proof if proof is None else proof,self.intent if intent is None else intent,payload,NOW,fictional=True,**kw)
    def state(self,rev,count):
        with connect() as db:
            self.assertEqual(db.execute("SELECT revision FROM bfit_sync_fixture.account").fetchone()["revision"],rev)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_sync_fixture.receipt").fetchone()["n"],count)
    def race(self,intents):
        gate=Barrier(2,timeout=5)
        def worker(i):
            gate.wait()
            return self.call(intent=i)
        with ThreadPoolExecutor(max_workers=2) as pool:return list(pool.map(worker,intents))
    def test_commit_and_replay(self):
        self.assertEqual(self.call(),"fixture-committed")
        self.assertEqual(self.call(),"fixture-replay-noop")
        self.state(10,1)
    def test_duplicate_race(self):
        self.assertCountEqual(self.race([self.intent,self.intent]),["fixture-committed","fixture-replay-noop"])
        self.state(10,1)
    def test_competing_race(self):
        self.assertCountEqual(self.race([self.intent,dict(self.intent,requestId=T)]),["fixture-committed","review-required"])
        self.state(10,1)
    def test_payload_and_intent_rejection(self):
        for payload in (PAYLOAD+b"x",b"",b"x"*262145):
            self.assertEqual(self.call(payload=payload),"review-required")
        for changes in (dict(consent=False),dict(expectedRevision=8),dict(epoch=4),dict(expires=NOW),dict(subject=B)):
            self.assertEqual(self.call(intent=dict(self.intent,**changes)),"review-required")
        self.state(9,0)
    def test_changed_payload_replay(self):
        self.assertEqual(self.call(),"fixture-committed")
        other=PAYLOAD+b"x"
        self.assertEqual(self.call(payload=other,intent=dict(self.intent,payloadDigest=hashlib.sha256(other).hexdigest())),"review-required")
        self.state(10,1)
    def test_interruption(self):
        self.assertEqual(self.call(interrupt=True),"review-required")
        self.state(9,0)
        self.assertEqual(self.call(),"fixture-committed")
        self.state(10,1)
    def test_provider_revocation(self):
        self.assertEqual(self.call(),"fixture-committed")
        with connect() as db:db.execute("DELETE FROM auth.sessions")
        self.assertEqual(self.call(),"review-required")
        self.state(10,1)
    def test_fixture_revocation(self):
        with connect() as db:db.execute("UPDATE bfit_sync_fixture.session SET active=false")
        self.assertEqual(self.call(),"review-required")
        self.state(9,0)
    def test_account_holds(self):
        for mutation in ("enabled=false","lifecycle='paused'","safety_hold=true"):
            with self.subTest(mutation=mutation):
                self.setUp()
                with connect() as db:db.execute("UPDATE bfit_sync_fixture.account SET "+mutation)
                self.assertEqual(self.call(),"review-required")
                self.state(9,0)
    def test_live_gate(self):
        with connect() as db:self.assertEqual(attempt(db,self.proof,self.intent,PAYLOAD,NOW),"review-required")
        self.state(9,0)

if __name__=="__main__":unittest.main()
