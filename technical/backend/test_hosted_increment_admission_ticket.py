import os,secrets,unittest
from unittest.mock import patch
from .hosted_increment_admission_ticket import issue,verify,consume_and_append

def envelope():
    return dict(subject="fixture-subject",session="fixture-session",account="fixture-account",intent="fixture-intent",expectedRevision=2,baseDigest="a"*64,candidateDigest="b"*64,scope="restored-weekend-completed-append-v1",identityRevision=3,consentRevision=2,epoch=3,validatorSeal="c"*64,issuedAt=1000,expiresAt=2000)

class TicketTests(unittest.TestCase):
    @patch.dict(os.environ,{"CI":"true"})
    def test_authenticated_binding(self):
        e=envelope();key=secrets.token_bytes(32)
        t=issue(key,e,1001,review=lambda _:True)
        self.assertTrue(verify(key,t,e,1001))
        self.assertFalse(verify(secrets.token_bytes(32),t,e,1001))
        self.assertFalse(verify(key,dict(t,tag="0"*64),e,1001))
        self.assertFalse(verify(key,t,e,2000))
        for k in ("subject","session","account","intent","baseDigest","candidateDigest","scope","validatorSeal","epoch","identityRevision","consentRevision","expectedRevision"):
            bad=dict(e);bad[k]=bad[k]+1 if type(bad[k]) is int else bad[k]+"x"
            self.assertFalse(verify(key,t,bad,1001),k)
            self.assertFalse(verify(key,dict(t,envelope=bad),bad,1001),k)
        with self.assertRaises(ValueError):issue(key,e,1001,review=lambda _:False)
        with self.assertRaises(ValueError):issue(key,e,1001,review=None)
    @unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PG required")
    @patch.dict(os.environ,{"CI":"true"})
    def test_atomic_consumption(self):
        import psycopg
        key=secrets.token_bytes(32);e=envelope();t=issue(key,e,1001,review=lambda _:True)
        with psycopg.connect(os.environ["BFIT_SYNTHETIC_DSN"],autocommit=True) as db:
            db.execute("CREATE TEMP TABLE bfit_admission_consumed(account text,intent text,tag text,PRIMARY KEY(account,intent))")
            db.execute("CREATE TEMP TABLE bfit_admission_effect(value int)")
            def resolve(db):
                db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(e["account"],))
                return e.copy()
            def append(db):
                db.execute("INSERT INTO pg_temp.bfit_admission_effect VALUES (1)")
                return "fixture-committed"
            def fail(db):
                append(db);raise RuntimeError("fixture interruption")
            def call(fn=append,clock=lambda:1001):
                return consume_and_append(db,key,t,resolve_locked=resolve,clock=clock,append=fn)
            with self.assertRaises(RuntimeError):call(fail)
            for name in ("bfit_admission_consumed","bfit_admission_effect"):
                self.assertEqual(db.execute("SELECT count(*) FROM pg_temp."+name).fetchone()[0],0)
            moments=iter((1001,2000))
            with self.assertRaises(ValueError):call(clock=lambda:next(moments))
            self.assertEqual(db.execute("SELECT count(*) FROM pg_temp.bfit_admission_effect").fetchone()[0],0)
            self.assertEqual(call(),"fixture-committed")
            with self.assertRaises(ValueError):call()
            self.assertEqual(db.execute("SELECT count(*) FROM pg_temp.bfit_admission_effect").fetchone()[0],1)
