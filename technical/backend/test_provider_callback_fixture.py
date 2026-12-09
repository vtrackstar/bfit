import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from .provider_callback_fixture import CallbackFixture,challenge
A="11111111-1111-4111-8111-111111111111";S="22222222-2222-4222-8222-222222222222"
CONFIG=dict(issuer="https://fixture.supabase.co/auth/v1",audience="authenticated",algorithm="ES256",maxAgeSeconds=300,environment="provider-sandbox")
B="a"*64;OTHER="b"*64;CODE="fictional-code-1234";TOKEN="fixture.synthetic.proof"
class ProviderCallbackTests(unittest.TestCase):
    def setUp(self):
        self.now=1000;self.calls=[];self.active=True
        def exchange(code,v):self.calls.append((code,challenge(v)));return TOKEN
        self.exchange=exchange
    def create(self,exchange=None,capacity=3):
        return CallbackFixture(clock=lambda:self.now,config=CONFIG,exchange=exchange or self.exchange,
            verify=lambda *a,**k:dict(verified=True,iss=CONFIG["issuer"],aud="authenticated",sub=A,iat=self.now,exp=self.now+60,session_id=S,alg="ES256"),
            current_session=lambda t:dict(subject=A,sessionId=S,issuer=CONFIG["issuer"],active=self.active,emailVerified=True,anonymous=False),fictional=True,capacity=capacity)
    def test_single_use_and_browser(self):
        f=self.create();self.assertIsNone(f.start(B,"create"));p=f.start(B,"create",explicit=True)
        self.assertEqual(p["method"],"S256");self.assertEqual(len(p["challenge"]),43);self.assertNotIn("verifier",p)
        self.assertIsNone(f.start(B,"recover",explicit=True))
        self.assertEqual(f.complete(OTHER,p["state"],CODE)["status"],"unavailable")
        self.assertEqual(f.complete(B,"c"*64,CODE)["status"],"unavailable")
        self.assertEqual(len(self.calls),0)
        out=f.complete(B,p["state"],CODE);self.assertEqual(out["status"],"identity-review-ready")
        self.assertFalse(out["uploadAuthorized"]);self.assertEqual(self.calls,[(CODE,p["challenge"])])
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable");self.assertEqual(len(self.calls),1)
    def test_expiry_cancel_and_recovery(self):
        f=self.create();p=f.start(B,"create",explicit=True);self.now+=300
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable");self.assertFalse(self.calls)
        p=f.start(B,"recover",explicit=True);self.assertTrue(f.cancel(B))
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable")
        p=f.start(B,"recover",explicit=True)
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"recovery-review-required")
        p=f.start(B,"sign-in",explicit=True);self.active=False
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable")
    def test_capacity_and_uncertain_exchange(self):
        def fail(*a):raise TimeoutError()
        f=self.create(fail,capacity=1);p=f.start(B,"sign-in",explicit=True)
        self.assertIsNone(f.start(OTHER,"create",explicit=True))
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable")
        self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable")
        self.assertIsNotNone(f.start(OTHER,"create",explicit=True))
    def test_concurrent_replay_and_cancel(self):
        started=Event();release=Event()
        def slow(code,v):started.set();release.wait(5);return self.exchange(code,v)
        f=self.create(slow);p=f.start(B,"sign-in",explicit=True)
        with ThreadPoolExecutor(max_workers=2) as pool:
            a=pool.submit(f.complete,B,p["state"],CODE)
            try:
                self.assertTrue(started.wait(5));self.assertEqual(f.complete(B,p["state"],CODE)["status"],"unavailable")
                self.assertTrue(f.cancel(B));new=f.start(B,"create",explicit=True);self.assertIsNotNone(new)
            finally:release.set()
            self.assertEqual(a.result(5)["status"],"unavailable")
        self.assertEqual(len(self.calls),1)
        self.assertEqual(f.complete(B,new["state"],CODE)["status"],"identity-review-ready")
