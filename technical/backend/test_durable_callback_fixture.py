"""Disposable database, real transactions, fictional provider exchanges."""
import os,unittest,time,statistics
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from .store import connect
from .durable_callback_fixture import DurableCallbackFixture
from .provider_callback_fixture import challenge
from .test_provider_callback_fixture import A,S,CONFIG,B,OTHER,CODE,TOKEN
SQL=Path(__file__).with_name("durable_callback_fixture.sql")
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class DurableCallbackTests(unittest.TestCase):
    def setUp(self):
        with connect() as db:db.execute(SQL.read_text())
        self.addCleanup(self.cleanup_schema)
        self.now=1000;self.calls=[]
    def cleanup_schema(self):
        with connect() as db:db.execute("DROP SCHEMA IF EXISTS bfit_callback_fixture CASCADE")
    def make(self,exchange=None,key=b"x"*32,capacity=100):
        def default(code,v):self.calls.append((code,challenge(v)));return TOKEN
        return DurableCallbackFixture(key=key,clock=lambda:self.now,config=CONFIG,exchange=exchange or default,
            verify=lambda *a,**k:dict(verified=True,iss=CONFIG["issuer"],aud="authenticated",sub=A,iat=self.now,exp=self.now+60,session_id=S,alg="ES256"),
            current_session=lambda t:dict(subject=A,sessionId=S,issuer=CONFIG["issuer"],active=True,emailVerified=True,anonymous=False),fictional=True,capacity=capacity)
    def test_multi_instance_rate_replay_and_generation(self):
        f=self.make();g=self.make();foreign=self.make(key=b"y"*32)
        p=f.start(B,"create",explicit=True)
        self.assertIsNotNone(p);self.assertIsNone(g.start(B,"create",explicit=True))
        self.assertEqual(foreign.complete(B,p["state"],CODE)["status"],"unavailable")
        self.assertFalse(foreign.cancel(B))
        self.assertEqual(g.complete(OTHER,p["state"],CODE)["status"],"unavailable")
        self.assertEqual(g.complete(B,p["state"],CODE)["status"],"identity-review-ready")
        self.assertEqual(self.calls,[(CODE,p["challenge"])])
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable")
        for _ in range(2):
            p=f.start(B,"recover",explicit=True);self.assertIsNotNone(p);self.assertTrue(g.cancel(B))
        self.assertIsNone(g.start(B,"create",explicit=True))
        self.now+=60;p=g.start(B,"recover",explicit=True);self.assertIsNotNone(p)
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"recovery-review-required")
        self.assertEqual(len(self.calls),2)
        with connect() as db:
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_callback_fixture.pending").fetchone()["n"],0)
    def test_concurrent_cancel_and_replay(self):
        started=Event();release=Event()
        def slow(code,v):started.set();release.wait(10);self.calls.append(code);return TOKEN
        f=self.make(slow);g=self.make();p=f.start(B,"sign-in",explicit=True)
        with ThreadPoolExecutor(max_workers=2) as pool:
            a=pool.submit(f.complete,B,p["state"],CODE)
            try:
                self.assertTrue(started.wait(5));self.assertEqual(g.complete(B,p["state"],CODE)["status"],"unavailable")
                self.assertTrue(g.cancel(B));new=g.start(B,"create",explicit=True);self.assertIsNotNone(new)
            finally:release.set()
            self.assertEqual(a.result(5)["status"],"unavailable")
        self.assertEqual(len(self.calls),1)
        self.assertEqual(g.complete(B,new["state"],CODE)["status"],"identity-review-ready")
    def test_capacity_expiry_and_failed_exchange(self):
        def fail(*a):raise TimeoutError()
        f=self.make(fail,capacity=1);g=self.make(capacity=1)
        p=f.start(B,"sign-in",explicit=True);self.assertIsNone(g.start(OTHER,"create",explicit=True))
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable")
        self.assertEqual(g.complete(B,p["state"],CODE)["status"],"unavailable")
        p=g.start(OTHER,"create",explicit=True);self.assertIsNotNone(p)
        self.now+=300
        self.assertEqual(g.complete(OTHER,p["state"],CODE)["status"],"unavailable")
        self.assertIsNotNone(f.start(B,"create",explicit=True))
    def test_small_concurrent_workload(self):
        f=self.make();g=self.make()
        def task(i):
            begin=time.perf_counter()
            b=format(i+1,"064x");p=f.start(b,"create",explicit=True)
            self.assertIsNotNone(p)
            self.assertEqual(g.complete(b,p["state"],CODE)["status"],"identity-review-ready")
            return (time.perf_counter()-begin)*1000
        with ThreadPoolExecutor(max_workers=4) as pool:times=list(pool.map(task,range(32)))
        self.assertEqual(len(self.calls),32)
        with connect() as db:
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_callback_fixture.pending").fetchone()["n"],0)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_callback_fixture.rate").fetchone()["n"],32)
        print("BFIT_CALLBACK_BENCHMARK",dict(flows=32,workers=4,median_ms=round(statistics.median(times),2),p95_ms=round(sorted(times)[30],2),scope="local fixture DB and fake exchange; not provider latency"))
