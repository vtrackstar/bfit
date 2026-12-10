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
    @patch.dict(os.environ,{"CI":"true","BFIT_TICKET_INTEROP":"1"})
    def test_webcrypto_python_interop(self):
        # No live keys, provider calls or data. Exercise both directions using
        # actual Node WebCrypto and Python HMAC; never log input/output.
        import json,subprocess
        from pathlib import Path
        script=Path(__file__).resolve().parents[1]/"provider-sandbox"/"admission-ticket-interop.fixture.mjs"
        e=envelope();key=secrets.token_bytes(32)
        def node(operation,*,envelope_value=None,observed=e,now=1001,ticket=None,secret=key):
            q=dict(operation=operation,key=secret.hex(),envelope=envelope_value,observed=observed,now=now,ticket=ticket)
            p=subprocess.run(["node",str(script)],input=json.dumps(q),text=True,capture_output=True,timeout=15)
            self.assertEqual(p.returncode,0,"isolated WebCrypto process failed")
            return json.loads(p.stdout)
        python=issue(key,e,1001,review=lambda _:True)
        js=node("issue",envelope_value=e)
        self.assertEqual(js,python)
        self.assertTrue(verify(key,js,e,1001))
        self.assertEqual(node("verify",ticket=python),{"verified":True})
        for field in e:
            value=e[field]
            bad=dict(e,**{field:value+1 if type(value) is int else value+"x"})
            self.assertEqual(node("verify",ticket=python,observed=bad),{"verified":False},field)
            self.assertEqual(node("verify",ticket=dict(python,envelope=bad),observed=bad),{"verified":False},field)
        for now in (999,2000,2001):
            self.assertEqual(node("verify",ticket=python,now=now),{"verified":False})
        for tag in ("0"*64,python["tag"].upper(),"not-a-digest",None):
            self.assertEqual(node("verify",ticket=dict(python,tag=tag)),{"verified":False})
        self.assertEqual(node("verify",ticket=python,secret=secrets.token_bytes(32)),{"verified":False})
        for invalid in (None,{},dict(python,extra=True),dict(python,envelope=dict(e,subject="fixture-\u00e9"))):
            self.assertEqual(node("verify",ticket=invalid),{"verified":False})

    @unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PG required")
    @patch.dict(os.environ,{"CI":"true"})
    def test_atomic_consumption(self):
        import psycopg
        key=secrets.token_bytes(32);e=envelope();t=issue(key,e,1001,review=lambda _:True)
        from concurrent.futures import ThreadPoolExecutor
        dsn=os.environ["BFIT_SYNTHETIC_DSN"]
        with psycopg.connect(dsn,autocommit=True) as db:
            if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):
                raise ValueError("isolated database required")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            try:
                db.execute("CREATE TABLE bfit_admission_fixture.consumed(account text,intent text,tag text,PRIMARY KEY(account,intent))")
                db.execute("CREATE TABLE bfit_admission_fixture.effect(value int)")
                def resolve(conn):
                    conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(e["account"],))
                    return e.copy()
                def append(conn):
                    conn.execute("INSERT INTO bfit_admission_fixture.effect VALUES (1)")
                    return "fixture-committed"
                def fail(conn):
                    append(conn);raise RuntimeError("fixture interruption")
                def call(conn,fn=append,clock=lambda:1001):
                    return consume_and_append(conn,key,t,resolve_locked=resolve,clock=clock,append=fn)
                with self.assertRaises(RuntimeError):call(db,fail)
                for name in ("consumed","effect"):
                    self.assertEqual(db.execute("SELECT count(*) FROM bfit_admission_fixture."+name).fetchone()[0],0)
                moments=iter((1001,2000))
                with self.assertRaises(ValueError):call(db,clock=lambda:next(moments))
                self.assertEqual(db.execute("SELECT count(*) FROM bfit_admission_fixture.effect").fetchone()[0],0)
                def compete():
                    with psycopg.connect(dsn,autocommit=True) as conn:
                        try:return call(conn)
                        except ValueError as exc:
                            if str(exc)!="admission consumed":raise
                            return "consumed"
                with ThreadPoolExecutor(max_workers=2) as pool:
                    results=list(pool.map(lambda _:compete(),range(2)))
                self.assertCountEqual(results,["fixture-committed","consumed"])
                with psycopg.connect(dsn,autocommit=True) as other:
                    with self.assertRaisesRegex(ValueError,"admission consumed"):call(other)
                self.assertEqual(db.execute("SELECT count(*) FROM bfit_admission_fixture.effect").fetchone()[0],1)
                self.assertEqual(db.execute("SELECT count(*) FROM bfit_admission_fixture.consumed").fetchone()[0],1)
            finally:
                db.execute("DROP SCHEMA bfit_admission_fixture CASCADE")
